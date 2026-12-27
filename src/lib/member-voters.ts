import { getAppSettings } from "./settings";
import { fetchAllPaged, getSupabaseAdmin } from "./supabase";
import { toAnswer, type VoterAnswer, type VoterCheckRow } from "./voter-check";

export interface FormVoter {
  id: string;
  name: string;
  voterId: string | null;
  constituency: string | null;
  answer: VoterAnswer;
}

/** The active member behind a personal link, with every voter on their list. */
export async function getSettingsAndMember(token: string) {
  if (!token || token.length < 24) return null;
  const supabase = getSupabaseAdmin();
  const { data: member, error } = await supabase
    .from("members")
    .select("id, name, active, booths(name)")
    .eq("token", token)
    .maybeSingle();
  if (error || !member || !member.active) return null;

  const [settings, rows] = await Promise.all([
    getAppSettings(),
    fetchAllPaged<{
      id: string;
      name: string;
      epic: string | null;
      constituency: string | null;
      voter_checks: VoterCheckRow | VoterCheckRow[] | null;
    }>((from, to) =>
      supabase
        .from("recipients")
        .select("id, name, epic, constituency, voter_checks(from_my_booth, met, feedback)")
        .eq("member_id", member.id)
        .eq("opted_out", false)
        .order("name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
  ]);

  const booth = Array.isArray(member.booths)
    ? member.booths[0]
    : (member.booths as { name: string } | null);

  return {
    appName: settings.app_name,
    member: { id: member.id as string, name: member.name as string, boothName: booth?.name ?? "" },
    voters: rows.map(
      (r): FormVoter => ({
        id: r.id,
        name: r.name,
        voterId: r.epic,
        constituency: r.constituency,
        answer: toAnswer(r.voter_checks),
      })
    ),
  };
}
