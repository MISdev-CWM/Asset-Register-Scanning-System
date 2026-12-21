import { SignJWT, jwtVerify } from "jose";
import { readArea } from "./area.js";

// Token signing and verification

export const SESSION_COOKIE = "session";
const MAX_AGE_SECONDS = 12 * 60 * 60; // 12 hours

export const HOME_BY_ROLE = {
  admin: "/admin/assets",
  scanner: "/scanner/division",
};

function secretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set.");
  return new TextEncoder().encode(secret);
}


export async function signSession({ userId, username, role, area }) {
  const claims = { userId, username, role };
  const chosen = readArea(area);
  if (chosen) claims.area = chosen; // the scanner's chosen division and location

  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secretKey());
}


export async function verifySession(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ["HS256"],
    });
    const { userId, username, role, area } = payload;  // area is { division, location }, or null if the scanner hasn't chosen one.
    if (typeof userId !== "string" || !HOME_BY_ROLE[role]) return null;
    return { userId, username, role, area: readArea(area) };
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
