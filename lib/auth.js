import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { users } from "./collections.js";
import { SESSION_COOKIE, verifySession } from "./session.js";

// For server components and route handlers.


// Verifies the JWT and checks the user still exists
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
    area: token.area, // the scanner's { division, location }
  };
}

// For API routes. 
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
