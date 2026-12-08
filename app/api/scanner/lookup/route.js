import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { findLiveAsset, readAssetCode } from "@/lib/scanner";

// POST /api/scanner/lookup  { assetCode }
// Looks a scanned QR code up in liveregister (docs/SPEC.md 7.3). The code is
// trimmed; an empty or over-long code is simply not found.
// Response: { found: false } or
//           { found: true, asset: { assetCode, assetName, department } }.
// The asset may belong to another department (docs/SPEC.md 9 allows that).
export async function POST(request) {
  const { error } = await requireRole("scanner");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const asset = await findLiveAsset(readAssetCode(body));
  return Response.json(asset ? { found: true, asset } : { found: false });
}
