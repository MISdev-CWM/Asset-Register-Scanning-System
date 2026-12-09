import { SignJWT, jwtVerify } from "jose";

// Token signing and verification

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


export async function signSession({ userId, username, role, department }) {
  const claims = { userId, username, role };
  if (typeof department === "string" && department) {
    claims.department = department; // department is the scanner's chosen department
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secretKey());
}

// Returns { userId, username, role, department } or null if the token is missing, invalid or expired.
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
    secure: process.env.NODE_ENV !== "development",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  };
}
