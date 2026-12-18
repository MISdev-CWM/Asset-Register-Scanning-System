import { cookies } from "next/headers";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { getDivisions } from "@/lib/scanner";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "@/lib/session";



export async function POST(request) {
  const { session, error } = await requireRole("scanner");
  if (error) return error;

  if (session.division) {
    return jsonError("Log out to choose another division.", 409);
  }

  const body = await readJson(request);
  const division =
    typeof body?.division === "string" ? body.division.trim() : ""; 
  if (!division) return jsonError("Select a division.", 400);

  const divisions = await getDivisions();
  if (!divisions.includes(division)) {
    return jsonError("That division doesn't exist.", 400);
  }

  const token = await signSession({
    userId: session.userId,
    username: session.username,
    role: session.role,
    division, // Saves the scanner's division in the session cookie so it survives a page refresh.
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  return Response.json({ redirect: "/scanner/scan" });
}

// Removes the division from the session so the scanner can choose again.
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
