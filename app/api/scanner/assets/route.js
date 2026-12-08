import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { getDepartmentAssets } from "@/lib/scanner";

// GET /api/scanner/assets
// The scanner's department's liveregister assets, each marked scanned if its
// code is in scannedassets (docs/SPEC.md 7.2).
// Response: { department, assets: [{ id, assetCode, assetName, scanned }], total, scanned }.
// The department always comes from the session, never from the request.
export async function GET() {
  const { session, error } = await requireRole("scanner");
  if (error) return error;
  if (!session.department) return jsonError("No department selected.", 400);

  const data = await getDepartmentAssets(session.department);
  return Response.json({ department: session.department, ...data });
}
