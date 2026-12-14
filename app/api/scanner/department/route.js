import { cookies } from "next/headers";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { getDepartments } from "@/lib/scanner";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "@/lib/session";



export async function POST(request) {
  const { session, error } = await requireRole("scanner");
  if (error) return error;

  if (session.department) {
    return jsonError("Log out to choose another department.", 409);
  }

  const body = await readJson(request);
  const department =
    typeof body?.department === "string" ? body.department.trim() : ""; 
  if (!department) return jsonError("Select a department.", 400);

  const departments = await getDepartments();
  if (!departments.includes(department)) {
    return jsonError("That department doesn't exist.", 400);
  }

  const token = await signSession({
    userId: session.userId,
    username: session.username,
    role: session.role,
    department, // Saves the scanner's department in the session cookie so it survives a page refresh.
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  return Response.json({ redirect: "/scanner/scan" });
}

// Removes the department from the session so the scanner can choose again.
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

  return Response.json({ redirect: "/scanner/department" });
}
