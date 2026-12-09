import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { clearDepartment } from "@/lib/scanner";

// CLEAR saves this department's scans to scanhistory and removes them from scannedassets.

export async function POST() {
  const { session, error } = await requireRole("scanner");
  if (error) return error;
  if (!session.department) {
    return jsonError("Choose a department first.", 400);
  }

  const saved = await clearDepartment(session.department); //the number of scans saved.
  return Response.json({ saved });
}
