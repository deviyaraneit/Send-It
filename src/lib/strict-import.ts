// Full voter list import ("Voters" + "Workers" sheets). Pure planning logic:
// it decides what to change; the API route writes it.

/** [booth, route, worker name, worker mobile] */
export type WorkerRow = [number, number, string, string];
/** [booth, route, serial, voter ID, name, mobile] */
export type VoterRow = [number, number, number, string, string, string];

export interface DbMember { id: string; booth: number; name: string; phone: string }
export interface DbVoter {
  id: string;
  member_id: string;
  name: string;
  phone: string | null;
  shares_with: string | null;
  epic: string | null;
}
export type VoterWrite = DbVoter;

export interface ImportPlan {
  newMembers: Array<{ id: string; booth: number; name: string; phone: string }>;
  /** Voters with their own number; written first because others point at them. */
  keepers: VoterWrite[];
  others: VoterWrite[];
  summary: {
    membersInFile: number;
    membersMatched: number;
    membersAdded: string[];
    membersBlankNumber: string[];
    membersNumberKept: string[];
    membersOnlyInApp: string[];
    votersInFile: number;
    votersUpdated: number;
    votersMoved: number;
    votersAdded: number;
    votersWithNumber: number;
    votersNumberNeeded: number;
    votersOnlyInApp: number;
  };
}

const nameKey = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

export function toPhone(raw: string): string | null {
  const d = String(raw ?? "").replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(d) ? `91${d}` : null;
}

export function planStrictImport(
  workers: WorkerRow[],
  voters: VoterRow[],
  dbMembers: DbMember[],
  dbVoters: DbVoter[],
  makeId: () => string
): ImportPlan {
  // ---- members ----
  const people = workers.map(([booth, route, name, mobile]) => ({
    booth, route, name: name.replace(/\s+/g, " ").trim(), phone: toPhone(mobile), id: "",
  }));
  const used = new Set<string>();
  const numberKept: string[] = [];
  for (const p of people) {
    const hit = p.phone && dbMembers.find((m) => m.booth === p.booth && m.phone === p.phone);
    if (hit) { p.id = hit.id; used.add(hit.id); }
  }
  for (const p of people) {
    if (p.id) continue;
    const hit = dbMembers.find(
      (m) => !used.has(m.id) && m.booth === p.booth && nameKey(m.name) === nameKey(p.name)
    );
    if (hit) {
      p.id = hit.id;
      used.add(hit.id);
      numberKept.push(`Booth ${p.booth}: ${p.name}`);
    }
  }
  const newMembers: ImportPlan["newMembers"] = [];
  const createdByKey = new Map<string, string>();
  for (const p of people) {
    if (p.id) continue;
    // The same person can walk two routes; create them once.
    const key = `${p.booth}|${p.phone ?? nameKey(p.name)}`;
    let id = createdByKey.get(key);
    if (!id) {
      id = makeId();
      createdByKey.set(key, id);
      newMembers.push({ id, booth: p.booth, name: p.name, phone: p.phone ?? "" });
    }
    p.id = id;
  }
  const memberByRoute = new Map(people.map((p) => [`${p.booth}|${p.route}`, p.id]));

  // ---- voters ----
  const file = voters
    .map(([booth, route, serial, epic, name, mobile]) => {
      const memberId = memberByRoute.get(`${booth}|${route}`);
      if (!memberId) throw new Error(`No worker for booth ${booth}, route ${route} (serial ${serial}).`);
      return {
        booth, serial, memberId,
        epic: epic.trim(),
        name: name.replace(/\s+/g, " ").trim(),
        phone: toPhone(mobile),
        existing: null as DbVoter | null,
      };
    })
    .sort((a, b) => a.booth - b.booth || a.serial - b.serial);

  const claimed = new Set<string>();
  const byEpic = new Map(dbVoters.filter((v) => v.epic).map((v) => [v.epic as string, v]));
  for (const f of file) {
    const hit = f.epic ? byEpic.get(f.epic) : undefined;
    if (hit) { f.existing = hit; claimed.add(hit.id); }
  }

  const families = new Map<string, typeof file>();
  for (const f of file) {
    if (!f.phone) continue;
    const list = families.get(f.phone);
    if (list) list.push(f);
    else families.set(f.phone, [f]);
  }
  const dbByPhone = new Map<string, DbVoter[]>();
  for (const v of dbVoters) {
    if (!v.phone || claimed.has(v.id)) continue;
    const list = dbByPhone.get(v.phone);
    if (list) list.push(v);
    else dbByPhone.set(v.phone, [v]);
  }
  // Attach each app voter (matched by number) to the same-named person, else the first by serial.
  for (const [phone, family] of families) {
    const rows = dbByPhone.get(phone);
    if (!rows || rows.length !== 1) continue; // duplicates in the app are left untouched
    const free = family.filter((f) => !f.existing);
    const target = free.find((f) => nameKey(f.name) === nameKey(rows[0].name)) ?? free[0];
    if (target) { target.existing = rows[0]; claimed.add(rows[0].id); }
  }

  const appNumbers = new Set(dbVoters.map((v) => v.phone).filter(Boolean));
  const keepers: VoterWrite[] = [];
  const others: VoterWrite[] = [];
  let updated = 0, moved = 0, added = 0, withNumber = 0, needed = 0;
  const epicSeen = new Set<string>();

  const push = (
    f: (typeof file)[number],
    memberId: string,
    phone: string | null,
    sharesWith: string | null
  ): VoterWrite => {
    const epic = f.epic && !epicSeen.has(f.epic) ? f.epic : null;
    if (epic) epicSeen.add(epic);
    const old = f.existing;
    const row: VoterWrite = {
      id: old?.id ?? makeId(),
      member_id: memberId,
      name: f.name || old?.name || "",
      phone: old?.phone ?? phone, // never replace a number already in the app
      shares_with: old?.phone ? old.shares_with : sharesWith,
      epic,
    };
    if (row.phone) { withNumber++; row.shares_with = null; } else needed++;
    const changed =
      !old ||
      old.member_id !== row.member_id || old.name !== row.name || old.phone !== row.phone ||
      old.shares_with !== row.shares_with || old.epic !== row.epic;
    if (!old) added++;
    else if (old.member_id !== row.member_id) moved++;
    else if (changed) updated++;
    if (changed) (row.phone ? keepers : others).push(row);
    return row;
  };

  for (const [phone, family] of families) {
    const keeper = family.find((f) => f.existing?.phone === phone) ?? family[0];
    // A number already used by an app voter we could not match stays with that voter.
    const taken = !keeper.existing && appNumbers.has(phone);
    const keeperRow = push(keeper, keeper.memberId, taken ? null : phone, null);
    for (const f of family) {
      if (f !== keeper) push(f, keeper.memberId, null, keeperRow.id);
    }
  }
  for (const f of file) {
    if (!f.phone) push(f, f.memberId, null, f.existing?.shares_with ?? null);
  }

  const inFile = new Set(people.map((p) => p.id));
  const label = (m: { booth: number; name: string }) => `Booth ${m.booth}: ${m.name}`;
  return {
    newMembers,
    keepers,
    others,
    summary: {
      membersInFile: inFile.size,
      membersMatched: used.size,
      membersAdded: newMembers.map(label),
      membersBlankNumber: newMembers.filter((m) => !m.phone).map(label),
      membersNumberKept: numberKept,
      membersOnlyInApp: dbMembers.filter((m) => !inFile.has(m.id)).map(label),
      votersInFile: file.length,
      votersUpdated: updated,
      votersMoved: moved,
      votersAdded: added,
      votersWithNumber: withNumber,
      votersNumberNeeded: needed,
      votersOnlyInApp: dbVoters.filter((v) => !claimed.has(v.id)).length,
    },
  };
}
