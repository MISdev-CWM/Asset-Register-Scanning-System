import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { users } from "@/lib/collections";
import {
  HOME_BY_ROLE,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "@/lib/session";

const INVALID = "Invalid username or password.";

// Compared against when the username doesn't exist, so a wrong username takes
// as long as a wrong password and can't be told apart by timing.
// (Cost 12 hash of a random string nobody knows.)
const DUMMY_HASH = "$2b$12$Z1R5I1rvGpj8PuwSbz6Zr.YL0UpUPcCMcWCfQ1bIBMk0B3dvoQs5y";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: INVALID }, { status: 400 });
  }

  const username =
    typeof body?.username === "string" ? body.username.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!username || !password) {
    return Response.json({ error: INVALID }, { status: 401 });
  }

  const col = await users();
  const user = await col.findOne(
    { username },
    { projection: { username: 1, passwordHash: 1, role: 1 } }
  );

  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !HOME_BY_ROLE[user.role]) {
    return Response.json({ error: INVALID }, { status: 401 });
  }

  const token = await signSession({
    userId: user._id.toString(),
    username: user.username,
    role: user.role,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  return Response.json({ home: HOME_BY_ROLE[user.role] });
}
