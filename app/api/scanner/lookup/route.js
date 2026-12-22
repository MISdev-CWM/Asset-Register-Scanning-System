import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { findAsset, getAssetDetails, getSavedScan, readAssetCode } from "@/lib/scanner";

// Looks a scanned QR code up in liveregister, then in assetlocation if it isn't there.
export async function POST(request) {
  const { error } = await requireRole("scanner");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const found = await findAsset(readAssetCode(body));
  if (!found) return Response.json({ found: false });
  const [details, saved] = await Promise.all([
    getAssetDetails(found),
    getSavedScan(found.assetCode),
  ]);
  return Response.json({ found: true, asset: { ...details, ...saved } });
}
