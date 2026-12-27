// Adds only the NEW people from a voter sheet. People are matched by voter ID (EPIC),
// never by phone number. Pure planning logic: the API route reads and writes the database.

/** [booth, serial no. of the committee member, name, 10-digit mobile or ""] */
export type FileMember = [number, number, string, string];
/** [booth, voter ID, name, 10-digit mobile or "", constituency] */
export type FileVoter = [number, string, string, string, string];
/** Earlier sheet: [voter ID, name (only when the number is shared), 10-digit mobile] */
export type OldVoter = [string, string, string];

export interface DbMember { id: string; booth: number; name: string; phone: string; active: boolean } // phone "" = not known yet
export interface DbVoter {
  id: string;
  member_id: string;
  name: string;
  phone: string | null;
  epic: string | null;
  opted_out: boolean;
}

export interface NewVoter {
  id: string;
  member_id: string;
  name: string;
  phone: string | null;
  epic: string;
  constituency: string;
}

export interface VoterAddPlan {
  newMembers: Array<{ id: string; booth: number; name: string; phone: string }>;
  epicTags: Array<{ id: string; epic: string }>;
  newVoters: NewVoter[];
  /** App voters who had no number and now get the one in the sheet. */
  numberFills: Array<{ id: string; phone: string }>;
  /** Same person, different number in the sheet: the app's number is kept. */
  phoneDiffs: Array<{ booth: number; name: string; appPhone: string; sheetPhone: string }>;
  /** New people added without a number because the number is already used. */
  blankAdded: Array<{ booth: number; name: string; sheetPhone: string; constituency: string }>;
  summary: {
    appVoters: number;
    appVotersTagged: number;
    appVotersUnidentified: number;
    sheetVoters: number;
    alreadyInApp: number;
    newPeople: number;
    newWithNumber: number;
    newWithoutNumber: number;
    newPoriem: number;
    newOtherConstituency: number;
    changedNumbers: number;
    membersInSheet: number;
    membersMatched: number;
    membersToAdd: string[];
    membersAddedNoNumber: string[];
    numbersFilled: number;
    listed: { min: number; median: number; max: number };
    membersMatchedByName: string[];
    membersNotInSheet: number;
    membersGettingNewVoters: number;
    noMemberForBooth: number;
    distribution: {
      members: number;
      min: number;
      p10: number;
      median: number;
      p90: number;
      max: number;
      buckets: Array<{ label: string; count: number }>;
    };
  };
}

const nameKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

export function toPhone10(raw: unknown): string {
  const d = String(raw ?? "").replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}

function pct(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}

export function planVoterAdd(
  fileMembers: FileMember[],
  fileVoters: FileVoter[],
  oldVoters: OldVoter[],
  dbMembers: DbMember[],
  dbVoters: DbVoter[],
  /** 10-digit numbers held by voters outside the booths being changed (e.g. the demo booth). */
  otherPhones: Set<string>,
  makeId: () => string
): VoterAddPlan {
  // ---------- members ----------
  const byBoothPhone = new Map<string, DbMember>();
  const byBooth = new Map<number, DbMember[]>();
  for (const m of dbMembers) {
    if (m.phone) byBoothPhone.set(`${m.booth}|${m.phone.slice(-10)}`, m);
    const list = byBooth.get(m.booth);
    if (list) list.push(m);
    else byBooth.set(m.booth, [m]);
  }
  const resolved = new Map<string, string>();
  const usedDb = new Set<string>();
  const label = (b: number, n: string) => `Booth ${b}: ${n}`;
  const matchedByName: string[] = [];
  const addedNoNumber: string[] = [];
  const newMembers: VoterAddPlan["newMembers"] = [];
  const createdByPhone = new Map<string, string>();
  const key = (m: FileMember) => `${m[0]}|${m[1]}`;

  for (const fm of fileMembers) {
    const hit = fm[3] ? byBoothPhone.get(`${fm[0]}|${fm[3]}`) : undefined;
    if (hit) {
      resolved.set(key(fm), hit.id);
      usedDb.add(hit.id);
    }
  }
  for (const fm of fileMembers) {
    if (resolved.has(key(fm))) continue;
    const [booth, , name, phone] = fm;
    const byName = (byBooth.get(booth) ?? []).find(
      (m) => !usedDb.has(m.id) && nameKey(m.name) === nameKey(name)
    );
    if (byName) {
      resolved.set(key(fm), byName.id);
      usedDb.add(byName.id);
      matchedByName.push(label(booth, name));
      continue;
    }
    const ck = `${booth}|${phone || nameKey(name)}`;
    let id = createdByPhone.get(ck);
    if (!id) {
      id = makeId();
      createdByPhone.set(ck, id);
      newMembers.push({ id, booth, name: name.replace(/\s+/g, " ").trim(), phone });
      if (!phone) addedNoNumber.push(label(booth, name));
    }
    resolved.set(key(fm), id);
  }

  const activeDb = new Set(dbMembers.filter((m) => m.active).map((m) => m.id));
  const memberBooth = new Map<string, number>();
  for (const m of dbMembers) memberBooth.set(m.id, m.booth);
  for (const m of newMembers) memberBooth.set(m.id, m.booth);

  // Members who may receive new people: those named in the sheet (and active).
  const eligible = new Map<number, string[]>();
  for (const [k, id] of resolved) {
    if (!activeDb.has(id) && !newMembers.some((m) => m.id === id)) continue;
    const booth = Number(k.split("|")[0]);
    const list = eligible.get(booth) ?? [];
    if (!list.includes(id)) list.push(id);
    eligible.set(booth, list);
  }

  // ---------- tag app voters with voter IDs ----------
  const newEpics = new Set(fileVoters.map((v) => v[1]).filter(Boolean));
  const oldByPhone = new Map<string, Array<{ epic: string; name: string }>>();
  for (const [epic, name, phone] of oldVoters) {
    if (!phone || !epic) continue;
    const list = oldByPhone.get(phone);
    if (list) list.push({ epic, name });
    else oldByPhone.set(phone, [{ epic, name }]);
  }
  const claimed = new Map<string, string>(); // epic -> app voter id
  for (const v of dbVoters) if (v.epic) claimed.set(v.epic, v.id);
  const epicTags: VoterAddPlan["epicTags"] = [];
  let alreadyTagged = 0;
  let unidentified = 0;
  const sortedDb = [...dbVoters].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const v of sortedDb) {
    if (v.epic) {
      alreadyTagged++;
      continue;
    }
    const phone = v.phone ? v.phone.slice(-10) : "";
    const cands = (phone ? oldByPhone.get(phone) ?? [] : []).filter((c) => !claimed.has(c.epic));
    if (cands.length === 0) {
      unidentified++;
      continue;
    }
    // Shared number: prefer the same name, else someone who is in the new sheet (avoids a second copy).
    const pick =
      cands.find((c) => c.name && nameKey(c.name) === nameKey(v.name)) ??
      cands.find((c) => newEpics.has(c.epic)) ??
      cands[0];
    claimed.set(pick.epic, v.id);
    epicTags.push({ id: v.id, epic: pick.epic });
  }
  const appById = new Map(dbVoters.map((v) => [v.id, v]));
  // Members with no number cannot send, so they only get voters who have no number either.
  const noNumberMembers = new Set([...dbMembers, ...newMembers].filter((m) => !m.phone).map((m) => m.id));

  // ---------- compare the sheet with the app ----------
  const appPhones = new Set<string>(otherPhones);
  for (const v of dbVoters) if (v.phone) appPhones.add(v.phone.slice(-10));
  const phoneDiffs: VoterAddPlan["phoneDiffs"] = [];
  const blankAdded: VoterAddPlan["blankAdded"] = [];
  const numberFills: VoterAddPlan["numberFills"] = [];
  const fillIds = new Set<string>();
  const usedNew = new Set<string>();
  const toAdd: Array<{ booth: number; epic: string; name: string; phone: string; constituency: string }> = [];
  const seenEpic = new Set<string>();
  let alreadyInApp = 0;
  for (const [booth, epic, name, phone, constituency] of fileVoters) {
    if (!epic || seenEpic.has(epic)) continue;
    seenEpic.add(epic);
    const appId = claimed.get(epic);
    if (appId) {
      alreadyInApp++;
      const app = appById.get(appId);
      const appPhone = app?.phone ? app.phone.slice(-10) : "";
      if (app && phone && appPhone && appPhone !== phone) {
        phoneDiffs.push({ booth, name, appPhone, sheetPhone: phone });
      }
      // A number the app was missing, as long as nobody else has it.
      if (app && phone && !appPhone && !app.opted_out && !appPhones.has(phone) && !usedNew.has(phone)) {
        usedNew.add(phone);
        fillIds.add(app.id);
        numberFills.push({ id: app.id, phone: `91${phone}` });
      }
      continue;
    }
    toAdd.push({ booth, epic, name: name.replace(/\s+/g, " ").trim(), phone, constituency });
  }

  // ---------- give the new people to the shortest lists first ----------
  const load = new Map<string, number>(); // voters who can be messaged
  const listed = new Map<string, number>(); // everyone listed, with or without number
  const bump = (m: Map<string, number>, id: string) => m.set(id, (m.get(id) ?? 0) + 1);
  for (const v of dbVoters) {
    if (v.opted_out) continue;
    bump(listed, v.member_id);
    if (v.phone || fillIds.has(v.id)) bump(load, v.member_id);
  }
  const fallback = (booth: number) =>
    dbMembers.filter((m) => m.booth === booth && m.active).map((m) => m.id);
  const newVoters: NewVoter[] = [];
  let withNumber = 0;
  let without = 0;
  let poriem = 0;
  let noMember = 0;
  const receivers = new Set<string>();
  const pickMin = (ids: string[], counts: Map<string, number>) =>
    ids.reduce((best, id) => ((counts.get(id) ?? 0) < (counts.get(best) ?? 0) ? id : best), ids[0]);

  for (const p of toAdd) {
    const inBooth = eligible.get(p.booth)?.length ? eligible.get(p.booth)! : fallback(p.booth);
    const conflict = p.phone && (appPhones.has(p.phone) || usedNew.has(p.phone));
    const phone = p.phone && !conflict ? p.phone : "";
    const senders = inBooth.filter((id) => !noNumberMembers.has(id));
    const ids = phone && senders.length ? senders : inBooth;
    if (ids.length === 0) {
      noMember++;
      continue;
    }
    if (phone) usedNew.add(phone);
    else if (p.phone) {
      blankAdded.push({ booth: p.booth, name: p.name, sheetPhone: p.phone, constituency: p.constituency });
    }
    const memberId = pickMin(ids, phone ? load : listed);
    bump(listed, memberId);
    if (phone) {
      bump(load, memberId);
      withNumber++;
    } else without++;
    if (p.constituency === "Poriem") poriem++;
    receivers.add(memberId);
    newVoters.push({
      id: makeId(),
      member_id: memberId,
      name: p.name,
      phone: phone ? `91${phone}` : null,
      epic: p.epic,
      constituency: p.constituency,
    });
  }

  // ---------- how the lists look afterwards ----------
  const everyone = [...dbMembers.map((m) => m.id), ...newMembers.map((m) => m.id)];
  const counts = everyone.map((id) => load.get(id) ?? 0).sort((a, b) => a - b);
  const listedCounts = everyone.map((id) => listed.get(id) ?? 0).sort((a, b) => a - b);
  const bucket = (lo: number, hi: number) => counts.filter((n) => n >= lo && n <= hi).length;
  const buckets = [
    { label: "under 20", count: bucket(0, 19) },
    { label: "20 to 29", count: bucket(20, 29) },
    { label: "30 to 34", count: bucket(30, 34) },
    { label: "35 to 39", count: bucket(35, 39) },
    { label: "40 to 49", count: bucket(40, 49) },
    { label: "50 or more", count: bucket(50, Infinity) },
  ];

  return {
    newMembers,
    epicTags,
    newVoters,
    numberFills,
    phoneDiffs,
    blankAdded,
    summary: {
      appVoters: dbVoters.length,
      appVotersTagged: epicTags.length + alreadyTagged,
      appVotersUnidentified: unidentified,
      sheetVoters: seenEpic.size,
      alreadyInApp,
      newPeople: newVoters.length,
      newWithNumber: withNumber,
      newWithoutNumber: without,
      newPoriem: poriem,
      newOtherConstituency: newVoters.length - poriem,
      changedNumbers: phoneDiffs.length,
      membersInSheet: new Set(resolved.values()).size,
      membersMatched: usedDb.size,
      membersToAdd: newMembers.map((m) => label(m.booth, m.name)),
      membersAddedNoNumber: addedNoNumber,
      numbersFilled: numberFills.length,
      listed: {
        min: listedCounts[0] ?? 0,
        median: pct(listedCounts, 0.5),
        max: listedCounts[listedCounts.length - 1] ?? 0,
      },
      membersMatchedByName: matchedByName,
      membersNotInSheet: dbMembers.filter((m) => !usedDb.has(m.id)).length,
      membersGettingNewVoters: receivers.size,
      noMemberForBooth: noMember,
      distribution: {
        members: counts.length,
        min: counts[0] ?? 0,
        p10: pct(counts, 0.1),
        median: pct(counts, 0.5),
        p90: pct(counts, 0.9),
        max: counts[counts.length - 1] ?? 0,
        buckets,
      },
    },
  };
}
