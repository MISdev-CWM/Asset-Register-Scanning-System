import { cookies } from "next/headers";
import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { getDepartments } from "@/lib/scanner";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from "@/lib/session";

// POST /api/scanner/department  { department }
// Saves the scanner's department in the session cookie (docs/SPEC.md 7.1), so
// it survives a page refresh. The department must be one listed in assetmaster.
// A scanner can't change department without logging out (docs/SPEC.md 9).
// Response: { redirect: "/scanner/scan" }.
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
    department,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  return Response.json({ redirect: "/scanner/scan" });
}
