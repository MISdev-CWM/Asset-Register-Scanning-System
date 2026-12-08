import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { clearDepartment } from "@/lib/scanner";

// POST /api/scanner/clear  (no body)
// CLEAR saves this department's scans to scanhistory and removes them from scannedassets.

// Response: { saved } = the number of scans saved.
export async function POST() {
  const { session, error } = await requireRole("scanner");
  if (error) return error;
  if (!session.department) {
    return jsonError("Choose a department first.", 400);
  }

  const saved = await clearDepartment(session.department);
  return Response.json({ saved });
}
