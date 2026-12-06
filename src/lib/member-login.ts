/**
 * Member login helpers: username is the member's first + last name written
 * together in lower case (e.g. "Kishan Revankar" -> "kishanrevankar").
 * Names with a middle name/initial also accept the full name joined together.
 */

export function normalizeUsername(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z]/g, "");
}

export function usernameCandidates(memberName: string): string[] {
  const parts = memberName
    .toLowerCase()
    .split(/\s+/)
    .map((p) => p.replace(/[^a-z]/g, ""))
    .filter(Boolean);
  if (parts.length === 0) return [];

  const candidates = new Set<string>();
  candidates.add(parts.join(""));
  if (parts.length > 1) {
    candidates.add(parts[0] + parts[parts.length - 1]);
  }
  return [...candidates];
}

export function usernameMatches(memberName: string, enteredUsername: string): boolean {
  const entered = normalizeUsername(enteredUsername);
  if (!entered) return false;
  return usernameCandidates(memberName).includes(entered);
}
