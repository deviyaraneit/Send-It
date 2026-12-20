import { normalizePhone } from "./phone";

/**
 * Validates a voter name / phone typed in the admin panel. Phone is returned as
 * 91XXXXXXXXXX, or null when left blank ("Number needed").
 */
export function validateVoterInput(raw: {
  name?: unknown;
  phone?: unknown;
}): { ok: true; name: string; phone: string | null } | { ok: false; error: string } {
  const name = String(raw.name ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 100) {
    return { ok: false, error: "Please enter the voter's name." };
  }
  if (!String(raw.phone ?? "").trim()) return { ok: true, name, phone: null };
  const phone = normalizePhone(raw.phone);
  if (!phone.valid || !/^91[6-9]\d{9}$/.test(phone.phone)) {
    return { ok: false, error: "Please enter a valid 10-digit mobile number." };
  }
  return { ok: true, name, phone: phone.phone };
}
