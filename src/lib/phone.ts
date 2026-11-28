export type PhoneNormalizationResult =
  | { valid: true; phone: string }
  | { valid: false; reason: string };

/**
 * Normalise phone numbers per brief:
 * - Strip all non-digits
 * - Strip a single leading 0
 * - 10 digits -> prepend "91"
 * - 12 digits starting with "91" -> valid as-is
 * - Anything else -> invalid
 */
export function normalizePhone(raw: unknown): PhoneNormalizationResult {
  if (raw === null || raw === undefined) {
    return { valid: false, reason: "Missing phone number" };
  }

  const str = String(raw).trim();
  if (!str) {
    return { valid: false, reason: "Empty phone number" };
  }

  let digits = str.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (digits.length === 10) {
    return { valid: true, phone: `91${digits}` };
  }

  if (digits.length === 12 && digits.startsWith("91")) {
    return { valid: true, phone: digits };
  }

  return {
    valid: false,
    reason: `Invalid length or country prefix (${digits.length} digits after cleanup)`,
  };
}

/**
 * Masks a phone number before writing any operational log message.
 */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "****";
  return `${digits.slice(0, 2)}******${digits.slice(-4)}`;
}
