export const FEEDBACK_MAX = 1000;

export interface VoterAnswer {
  fromBooth: boolean | null;
  met: boolean | null;
  feedback: string;
}

export interface VoterCheckRow {
  from_my_booth: boolean;
  met: boolean | null;
  feedback: string;
}

/**
 * The meeting question only applies to voters from the member's booth, and feedback
 * only to voters who were met. Earlier answers stay saved (so a wrong tap loses
 * nothing) but are not reported when they no longer apply.
 */
export function effectiveAnswer(a: VoterAnswer): VoterAnswer {
  const met = a.fromBooth ? a.met : null;
  return { fromBooth: a.fromBooth, met, feedback: met ? a.feedback : "" };
}

export function isAnswered(a: VoterAnswer): boolean {
  return a.fromBooth === false || (a.fromBooth === true && a.met !== null);
}

/** Embedded `voter_checks` row (object or array, depending on the query) to an answer. */
export function toAnswer(row: VoterCheckRow | VoterCheckRow[] | null | undefined): VoterAnswer {
  const r = Array.isArray(row) ? row[0] : row;
  return r
    ? { fromBooth: r.from_my_booth, met: r.met, feedback: r.feedback ?? "" }
    : { fromBooth: null, met: null, feedback: "" };
}

export function parseVoterCheck(
  body: unknown
): { ok: true; recipientId: string; answer: VoterAnswer } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.recipientId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.recipientId)) {
    return { ok: false, error: "Voter not found." };
  }
  if (typeof b.fromBooth !== "boolean") {
    return { ok: false, error: "Please choose whether the voter is from your booth." };
  }
  if (b.met !== null && typeof b.met !== "boolean") {
    return { ok: false, error: "Invalid answer." };
  }
  const feedback = typeof b.feedback === "string" ? b.feedback.trim() : "";
  if (feedback.length > FEEDBACK_MAX) {
    return { ok: false, error: `Please keep the feedback under ${FEEDBACK_MAX} characters.` };
  }
  return { ok: true, recipientId: b.recipientId, answer: { fromBooth: b.fromBooth, met: b.met, feedback } };
}

/** Members' "My voters form" buttons. Set to true to show them again. */
export const SHOW_VOTER_FORM_BUTTON: boolean = false;
