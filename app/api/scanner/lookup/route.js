import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { findLiveAsset, getAssetDetails, getSavedScan, readAssetCode } from "@/lib/scanner";

// Looks a scanned QR code up in liveregister.
export async function POST(request) {
  const { error } = await requireRole("scanner");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const asset = await findLiveAsset(readAssetCode(body));
  if (!asset) return Response.json({ found: false });
  const [details, saved] = await Promise.all([
    getAssetDetails(asset.assetCode),
    getSavedScan(asset.assetCode),
  ]);
  return Response.json({ found: true, asset: { ...asset, ...details, ...saved } });
}
