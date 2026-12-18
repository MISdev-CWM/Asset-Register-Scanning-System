import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { clearDivision } from "@/lib/scanner";

// CLEAR saves this division's scans to scanhistory and removes them from scannedassets.

export async function POST() {
  const { session, error } = await requireRole("scanner");
  if (error) return error;
  if (!session.division) {
    return jsonError("Choose a division first.", 400);
  }

  const saved = await clearDivision(session.division); //the number of scans saved.
  return Response.json({ saved });
}
