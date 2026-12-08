import { SignJWT, jwtVerify } from "jose";

// Token signing and verification only: no database or next/headers imports,
// so proxy.js can use this too.

export const SESSION_COOKIE = "session";
const MAX_AGE_SECONDS = 12 * 60 * 60; // 12 hours

export const HOME_BY_ROLE = {
  admin: "/admin/assets",
  scanner: "/scanner/department",
};

function secretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set.");
  return new TextEncoder().encode(secret);
}

// department is the scanner's chosen department (docs/SPEC.md 7.1). It's left
// out until one is chosen; admins never have one.
export async function signSession({ userId, username, role, department }) {
  const claims = { userId, username, role };
  if (typeof department === "string" && department) {
    claims.department = department;
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secretKey());
}

// Returns { userId, username, role, department } (department is null until a
// scanner chooses one) or null if the token is missing, invalid or expired.
export async function verifySession(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ["HS256"],
    });
    const { userId, username, role, department } = payload;
    if (typeof userId !== "string" || !HOME_BY_ROLE[role]) return null;
    return {
      userId,
      username,
      role,
      department:
        typeof department === "string" && department ? department : null,
    };
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    // Always secure in production. Relaxed only under `next dev`, so the app
    // can be tested from a phone over plain http on the local network.
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  };
}
