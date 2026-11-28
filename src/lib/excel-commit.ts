import type { ValidImportRow } from "./excel-import";
import { fetchAllPaged, getSupabaseAdmin } from "./supabase";
import { generateMemberToken } from "./tokens";

export interface CommitImportResult {
  boothsUpserted: number;
  membersCreated: number;
  membersUpdated: number;
  recipientsUpserted: number;
}

const CHUNK_SIZE = 500;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Additive, idempotent import:
 * - Upserts booths by name
 * - Upserts members by (booth_id, phone), NEVER regenerating existing tokens
 * - Upserts recipients by (member_id, phone), preserving opted_out and all sends
 */
export async function commitImportRows(
  validRows: ValidImportRow[]
): Promise<CommitImportResult> {
  if (validRows.length === 0) {
    return {
      boothsUpserted: 0,
      membersCreated: 0,
      membersUpdated: 0,
      recipientsUpserted: 0,
    };
  }

  const supabase = getSupabaseAdmin();

  // 1. Upsert unique booths
  const uniqueBoothNames = Array.from(
    new Set(validRows.map((r) => r.votingBooth))
  );

  for (const batch of chunkArray(uniqueBoothNames, CHUNK_SIZE)) {
    const { error } = await supabase
      .from("booths")
      .upsert(
        batch.map((name) => ({ name })),
        { onConflict: "name" }
      );
    if (error) throw new Error(`Booth upsert failed: ${error.message}`);
  }

  const allBooths = await fetchAllPaged<{ id: string; name: string }>((from, to) =>
    supabase.from("booths").select("id, name").range(from, to)
  );
  const boothIdByName = new Map(allBooths.map((b) => [b.name, b.id]));

  // 2. Deduplicate members in this file by (booth_id, phone)
  const incomingMembers = new Map<
    string,
    { booth_id: string; phone: string; name: string }
  >();
  for (const row of validRows) {
    const boothId = boothIdByName.get(row.votingBooth);
    if (!boothId) continue;
    const key = `${boothId}::${row.memberPhone}`;
    incomingMembers.set(key, {
      booth_id: boothId,
      phone: row.memberPhone,
      name: row.memberName,
    });
  }

  const existingMembers = await fetchAllPaged<{
    id: string;
    booth_id: string;
    phone: string;
    name: string;
    token: string;
  }>((from, to) =>
    supabase.from("members").select("id, booth_id, phone, name, token").range(from, to)
  );

  const existingMemberByKey = new Map(
    existingMembers.map((m) => [`${m.booth_id}::${m.phone}`, m])
  );

  const membersToInsert: Array<{
    booth_id: string;
    phone: string;
    name: string;
    token: string;
    active: boolean;
  }> = [];
  const membersToUpdate: Array<{ id: string; name: string }> = [];

  for (const [key, m] of incomingMembers.entries()) {
    const existing = existingMemberByKey.get(key);
    if (existing) {
      if (existing.name !== m.name) {
        membersToUpdate.push({ id: existing.id, name: m.name });
      }
    } else {
      membersToInsert.push({
        booth_id: m.booth_id,
        phone: m.phone,
        name: m.name,
        token: generateMemberToken(),
        active: true,
      });
    }
  }

  for (const batch of chunkArray(membersToInsert, CHUNK_SIZE)) {
    const { error } = await supabase.from("members").insert(batch);
    if (error) throw new Error(`Member insert failed: ${error.message}`);
  }

  for (const upd of membersToUpdate) {
    const { error } = await supabase
      .from("members")
      .update({ name: upd.name })
      .eq("id", upd.id);
    if (error) throw new Error(`Member update failed: ${error.message}`);
  }

  // Reload members to map all IDs cleanly
  const refreshedMembers = await fetchAllPaged<{
    id: string;
    booth_id: string;
    phone: string;
  }>((from, to) =>
    supabase.from("members").select("id, booth_id, phone").range(from, to)
  );
  const memberIdByKey = new Map(
    refreshedMembers.map((m) => [`${m.booth_id}::${m.phone}`, m.id])
  );

  // 3. Upsert recipients (omitting opted_out so existing opt-outs are preserved!)
  const recipientPayload: Array<{
    member_id: string;
    phone: string;
    name: string;
  }> = [];

  for (const row of validRows) {
    const boothId = boothIdByName.get(row.votingBooth);
    if (!boothId) continue;
    const memberId = memberIdByKey.get(`${boothId}::${row.memberPhone}`);
    if (!memberId) continue;
    recipientPayload.push({
      member_id: memberId,
      phone: row.endUserPhone,
      name: row.endUserName,
    });
  }

  for (const batch of chunkArray(recipientPayload, CHUNK_SIZE)) {
    const { error } = await supabase
      .from("recipients")
      .upsert(batch, { onConflict: "member_id,phone" });
    if (error) throw new Error(`Recipient upsert failed: ${error.message}`);
  }

  return {
    boothsUpserted: uniqueBoothNames.length,
    membersCreated: membersToInsert.length,
    membersUpdated: membersToUpdate.length,
    recipientsUpserted: recipientPayload.length,
  };
}
