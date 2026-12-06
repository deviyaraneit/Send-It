import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const MEMBER_COOKIE_NAME = "sendit_member_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET must be set and at least 16 characters.");
  }
  return new TextEncoder().encode(secret);
}

/** Signed token listing the member id(s) this login unlocked. */
export async function createMemberSessionToken(memberIds: string[]): Promise<string> {
  return new SignJWT({ role: "member", mids: memberIds })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getSecretKey());
}

export async function readMemberIdsFromToken(token: string | undefined): Promise<string[]> {
  if (!token) return [];
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
    });
    if (payload.role !== "member" || !Array.isArray(payload.mids)) return [];
    return payload.mids.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export async function getSessionMemberIds(): Promise<string[]> {
  const cookieStore = await cookies();
  return readMemberIdsFromToken(cookieStore.get(MEMBER_COOKIE_NAME)?.value);
}

export function getMemberCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  };
}
