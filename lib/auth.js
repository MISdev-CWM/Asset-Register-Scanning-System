import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { users } from "./collections.js";
import { SESSION_COOKIE, verifySession } from "./session.js";

// For server components and route handlers.
// Verifies the JWT, then checks the user still exists, so a deleted user (or
// one whose role changed) loses access immediately rather than after 12 hours.
// Returns { userId, username, role, department } or null. department is the
// scanner's chosen department from the cookie, or null.
export async function getSession() {
  const cookieStore = await cookies();
  const token = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!token || !ObjectId.isValid(token.userId)) return null;

  const col = await users();
  const user = await col.findOne(
    { _id: new ObjectId(token.userId) },
    { projection: { username: 1, role: 1 } }
  );
  if (!user || user.role !== token.role) return null;

  return {
    userId: token.userId,
    username: user.username,
    role: user.role,
    department: token.department,
  };
}

// For API routes. Every API route must call this itself; proxy.js alone is not enough.
//
//   const { session, error } = await requireRole("admin");
//   if (error) return error;
//
// Returns a 401 response when not signed in, 403 when signed in with another role.
export async function requireRole(role) {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      error: Response.json({ error: "Not signed in." }, { status: 401 }),
    };
  }
  if (session.role !== role) {
    return {
      session: null,
      error: Response.json({ error: "Not allowed." }, { status: 403 }),
    };
  }
  return { session, error: null };
}
