import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { findLiveAsset, getAssetDetails, getRemarks, readAssetCode } from "@/lib/scanner";

// Looks a scanned QR code up in liveregister.
export async function POST(request) {
  const { error } = await requireRole("scanner");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const asset = await findLiveAsset(readAssetCode(body));
  if (!asset) return Response.json({ found: false });
  const [details, remarks] = await Promise.all([
    getAssetDetails(asset.assetCode),
    getRemarks(asset.assetCode),
  ]);
  return Response.json({ found: true, asset: { ...asset, ...details, remarks } });
}
