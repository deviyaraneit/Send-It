// Makes the app match the Poriem main database (Excel): same voters, same member lists.
// Voters are matched by voter ID (EPIC). Each phone number is kept on one voter only, so
// nobody gets two messages a day. Pure planning logic: the API route reads and writes.
import type { DbMember } from "./voter-add";

/** ["booth-serial" member ID, booth, name, 10-digit mobile or ""] */
export type MainMember = [string, number, string, string];
/** [member ID, voter ID, name, 10-digit mobile or ""] */
export type MainVoter = [string, string, string, string];

export interface SyncDbVoter {
  id: string;
  member_id: string;
  name: string;
  phone: string | null;
  epic: string | null;
  constituency: string | null;
  opted_out: boolean;
  shares_with: string | null;
}

export interface VoterRow {
  id: string;
  member_id: string;
  name: string;
  phone: string | null;
  epic: string;
  shares_with: string | null;
}

export type RemoveReason = "Other constituency" | "Not on the Nov 2026 roll" | "No voter ID";
export interface SyncPlan {
  newMembers: Array<{ id: string; booth: number; name: string; phone: string }>;
  memberUpdates: Array<{ id: string; booth: number; phone: string }>;
  /** secondCopy: the same person is in the app twice and the other copy stays. taps (messages sent so far) is filled in by the API route. */
  switchOff: Array<{ id: string; booth: number; name: string; phone: string; taps: number; secondCopy: boolean }>;
  /** Same member, different number in the new list. */
  memberNumberDiffs: Array<{ id: string; booth: number; name: string; appPhone: string; sheetPhone: string }>;
  /** Spelling differs slightly: treated as the same person, worth a look. */
  nearMatches: Array<{ booth: number; appName: string; sheetName: string }>;
  movedMembers: Array<{ name: string; from: number; to: number }>;
  removed: Array<{ id: string; booth: number; member: string; name: string; epic: string; phone: string; reason: RemoveReason }>;
  /** Only the app voters whose record changes. */
  changed: VoterRow[];
  added: VoterRow[];
  moved: Array<{ name: string; epic: string; fromBooth: number; from: string; toBooth: number; to: string }>;
  lists: Array<{ booth: number; name: string; total: number; withNumber: number; isNew: boolean }>;
  summary: {
    votersNow: number;
    votersAfter: number;
    removed: Record<RemoveReason, number>;
    kept: number;
    added: number;
    moved: number;
    sameMember: number;
    withNumberNow: number;
    withNumberAfter: number;
    numbersFilled: number;
    sharedNumber: number;
    noNumber: number;
    namesCorrected: number;
    voterNumberDiffs: number;
    membersNow: number;
    membersAfter: number;
    membersKept: number;
    smallest: number;
    middle: number;
    largest: number;
  };
}

const nameKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** First and last name only, double letters as one: "Digesh Dessai" = "Digesh Desai". */
const looseKey = (s: string) => {
  const parts = s.toLowerCase().split(/\s+/).map(nameKey).filter(Boolean);
  return parts.length < 2 ? "" : `${parts[0]} ${parts[parts.length - 1]}`.replace(/(.)\1+/g, "$1");
};
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const last10 = (p: string | null) => (p ? p.slice(-10) : "");
/** Voter IDs are 3 letters + 7 digits; a letter O typed among the digits is a zero. */
export const fixEpic = (e: string) => {
  const t = e.trim().toUpperCase();
  return t.slice(0, 3) + t.slice(3).replace(/O/g, "0");
};

export function planMainDatabase(
  fileMembers: MainMember[],
  fileVoters: MainVoter[],
  dbMembers: DbMember[],
  dbVoters: SyncDbVoter[],
  /** Numbers held outside the numbered booths (the demo booth). */
  otherPhones: Set<string>,
  useSheetMemberNumbers: boolean,
  makeId: () => string
): SyncPlan {
  // ---------- members ----------
  const match = new Map<string, DbMember>();
  const used = new Set<string>();
  const pass = (same: (f: MainMember, m: DbMember) => boolean) => {
    for (const f of fileMembers) {
      if (match.has(f[0])) continue;
      const hit = dbMembers.find((m) => !used.has(m.id) && same(f, m));
      if (!hit) continue;
      match.set(f[0], hit);
      used.add(hit.id);
    }
  };
  const samePhone = (f: MainMember, m: DbMember) => f[3] !== "" && f[3] === last10(m.phone);
  const sameName = (f: MainMember, m: DbMember) => nameKey(f[2]) === nameKey(m.name);
  const near = (f: MainMember, m: DbMember) => looseKey(f[2]) !== "" && looseKey(f[2]) === looseKey(m.name);
  pass((f, m) => f[1] === m.booth && samePhone(f, m) && sameName(f, m));
  pass((f, m) => f[1] === m.booth && sameName(f, m));
  // Members of one booth may share a phone: a number alone counts only if neither name has a better match.
  pass((f, m) => f[1] === m.booth && samePhone(f, m));
  pass((f, m) => samePhone(f, m) && sameName(f, m)); // moved to another booth
  pass((f, m) => f[1] === m.booth && near(f, m));
  // The same person stored twice, and only the other copy has a number: keep the copy that can sign in.
  for (const f of fileMembers) {
    const m = match.get(f[0]);
    if (!m || m.phone || f[3]) continue;
    const twin = dbMembers.find((d) => !used.has(d.id) && d.booth === f[1] && d.phone && near(f, d));
    if (!twin) continue;
    used.delete(m.id);
    used.add(twin.id);
    match.set(f[0], twin);
  }

  const plan: Omit<SyncPlan, "summary" | "lists"> = {
    newMembers: [], memberUpdates: [], switchOff: [], memberNumberDiffs: [], nearMatches: [],
    movedMembers: [], removed: [], changed: [], added: [], moved: [],
  };
  const memberId = new Map<string, string>();
  for (const f of fileMembers) {
    const [key, booth, name, phone] = f;
    const m = match.get(key);
    if (!m) {
      const id = makeId();
      memberId.set(key, id);
      plan.newMembers.push({ id, booth, name: clean(name), phone });
      continue;
    }
    memberId.set(key, m.id);
    const own = last10(m.phone);
    if (own && phone && own !== phone) {
      plan.memberNumberDiffs.push({ id: m.id, booth, name: m.name, appPhone: own, sheetPhone: phone });
    }
    if (!sameName(f, m)) plan.nearMatches.push({ booth, appName: m.name, sheetName: clean(name) });
    if (m.booth !== booth) plan.movedMembers.push({ name: m.name, from: m.booth, to: booth });
    const next = phone && (!own || useSheetMemberNumbers) ? phone : own;
    if (next !== own || m.booth !== booth) plan.memberUpdates.push({ id: m.id, booth, phone: next });
  }
  for (const m of dbMembers) {
    if (!used.has(m.id) && m.active) {
      const secondCopy = [...match.values()].some(
        (k) =>
          (k.booth === m.booth && looseKey(k.name) !== "" && looseKey(k.name) === looseKey(m.name)) ||
          (m.phone !== "" && last10(k.phone) === last10(m.phone) && nameKey(k.name) === nameKey(m.name))
      );
      plan.switchOff.push({ id: m.id, booth: m.booth, name: m.name, phone: last10(m.phone), taps: 0, secondCopy });
    }
  }
  const info = new Map(dbMembers.map((m) => [m.id, { booth: m.booth, name: m.name }]));
  for (const [key, booth, name] of fileMembers) {
    const id = memberId.get(key)!;
    info.set(id, { booth, name: info.get(id)?.name ?? clean(name) });
  }
  const before = new Map(dbMembers.map((m) => [m.id, { booth: m.booth, name: m.name }]));

  // ---------- voters: who stays, who goes ----------
  const fileEpics = new Set<string>();
  for (const [key, epic] of fileVoters) {
    if (!memberId.has(key)) throw new Error(`Voter ${epic} is under member ${key}, who is not in the Members sheet.`);
    if (fileEpics.has(epic)) throw new Error(`Voter ID ${epic} is in the Voters sheet twice.`);
    fileEpics.add(epic);
  }
  const byEpic = new Map<string, SyncDbVoter>();
  const taken = new Set<string>(otherPhones);
  for (const v of dbVoters) {
    const epic = v.epic ? (fileEpics.has(v.epic) ? v.epic : fixEpic(v.epic)) : "";
    if (epic && fileEpics.has(epic) && !byEpic.has(epic)) {
      byEpic.set(epic, v);
      continue;
    }
    const m = before.get(v.member_id);
    plan.removed.push({
      id: v.id, booth: m?.booth ?? 0, member: m?.name ?? "", name: v.name, epic: v.epic ?? "", phone: last10(v.phone),
      reason: v.constituency && v.constituency !== "Poriem" ? "Other constituency" : v.epic ? "Not on the Nov 2026 roll" : "No voter ID",
    });
    // Someone who asked to stop must not be messaged through a relative either.
    if (v.opted_out && v.phone) taken.add(last10(v.phone));
  }

  // ---------- one voter per number ----------
  const rows = fileVoters.map(([key, epic, name, sheetPhone]) => {
    const app = byEpic.get(epic);
    return {
      app, sheetPhone, phone: "", shares: null as string | null,
      id: app?.id ?? makeId(), epic, name: clean(name), member: memberId.get(key)!,
    };
  });
  const holder = new Map<string, string>();
  const claim = (r: (typeof rows)[number], phone: string) => {
    if (r.phone || !phone || taken.has(phone)) return;
    taken.add(phone);
    holder.set(phone, r.id);
    r.phone = phone;
  };
  for (const r of rows) if (r.app?.opted_out) claim(r, last10(r.app.phone));
  for (const r of rows) claim(r, last10(r.app?.phone ?? null)); // the app's number is kept
  for (const r of rows) claim(r, r.sheetPhone);

  const s = {
    moved: 0, sameMember: 0, numbersFilled: 0, sharedNumber: 0, noNumber: 0, namesCorrected: 0, voterNumberDiffs: 0,
  };
  const totals = new Map<string, { total: number; withNumber: number }>();
  for (const id of memberId.values()) totals.set(id, { total: 0, withNumber: 0 });
  for (const r of rows) {
    const t = totals.get(r.member)!;
    t.total++;
    if (r.phone) {
      if (!r.app?.opted_out) t.withNumber++;
    } else {
      r.shares = holder.get(last10(r.app?.phone ?? null) || r.sheetPhone) ?? null;
      if (r.sheetPhone || r.app?.phone) s.sharedNumber++;
      else s.noNumber++;
    }
    const row: VoterRow = {
      id: r.id, member_id: r.member, name: r.name, phone: r.phone ? `91${r.phone}` : null, epic: r.epic, shares_with: r.shares,
    };
    const a = r.app;
    if (!a) {
      plan.added.push(row);
      continue;
    }
    if (a.phone && r.sheetPhone && last10(a.phone) !== r.sheetPhone) s.voterNumberDiffs++;
    if (!a.phone && r.phone) s.numbersFilled++;
    if (nameKey(a.name) !== nameKey(r.name)) s.namesCorrected++;
    if (a.member_id === r.member) s.sameMember++;
    else {
      s.moved++;
      const from = before.get(a.member_id);
      const to = info.get(r.member)!;
      plan.moved.push({
        name: r.name, epic: r.epic, fromBooth: from?.booth ?? 0, from: from?.name ?? "", toBooth: to.booth, to: to.name,
      });
    }
    const samePhoneNow = last10(a.phone) === r.phone;
    if (
      a.member_id !== r.member || !samePhoneNow || a.name !== r.name || a.epic !== r.epic ||
      a.shares_with !== r.shares || a.constituency !== "Poriem"
    ) {
      plan.changed.push(samePhoneNow ? { ...row, phone: a.phone } : row);
    }
  }

  const isNew = new Set(plan.newMembers.map((m) => m.id));
  const lists = [...totals].map(([id, t]) => ({ ...info.get(id)!, ...t, isNew: isNew.has(id) }));
  lists.sort((a, b) => a.booth - b.booth || a.name.localeCompare(b.name));
  const sizes = lists.map((l) => l.withNumber).sort((a, b) => a - b);
  const count = (reason: RemoveReason) => plan.removed.filter((r) => r.reason === reason).length;

  return {
    ...plan,
    lists,
    summary: {
      ...s,
      votersNow: dbVoters.length,
      votersAfter: rows.length,
      removed: {
        "Other constituency": count("Other constituency"),
        "Not on the Nov 2026 roll": count("Not on the Nov 2026 roll"),
        "No voter ID": count("No voter ID"),
      },
      kept: byEpic.size,
      added: plan.added.length,
      withNumberNow: dbVoters.filter((v) => v.phone && !v.opted_out).length,
      withNumberAfter: sizes.reduce((a, b) => a + b, 0),
      membersNow: dbMembers.filter((m) => m.active).length,
      membersAfter: fileMembers.length,
      membersKept: match.size,
      smallest: sizes[0] ?? 0,
      middle: sizes[sizes.length >> 1] ?? 0,
      largest: sizes[sizes.length - 1] ?? 0,
    },
  };
}

