import { cookies } from "next/headers";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { areaExists } from "@/lib/scanner";
import { readArea } from "@/lib/area";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "@/lib/session";



export async function POST(request) {
  const { session, error } = await requireRole("scanner");
  if (error) return error;

  if (session.area) {
    return jsonError("Log out to choose another division.", 409);
  }

  // body: { division, location }, one of which may be blank.
  const area = readArea(await readJson(request));
  if (!area) return jsonError("Select a division.", 400);
  if (!(await areaExists(area))) {
    return jsonError("That division doesn't exist.", 400);
  }

  const token = await signSession({
    userId: session.userId,
    username: session.username,
    role: session.role,
    area, // Saves the scanner's division and location in the session cookie so it survives a page refresh.
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  return Response.json({ redirect: "/scanner/scan" });
}

// Removes the division and location from the session so the scanner can choose again.
export async function DELETE() {
  const { session, error } = await requireRole("scanner");
  if (error) return error;

  const token = await signSession({
    userId: session.userId,
    username: session.username,
    role: session.role,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  return Response.json({ redirect: "/scanner/division" });
}
