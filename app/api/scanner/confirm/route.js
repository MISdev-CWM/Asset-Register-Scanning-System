import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { scannedassets } from "@/lib/collections";
import { findLiveAsset, readAssetCode } from "@/lib/scanner";

// Saves a confirmed scan to scannedassets.
export async function POST(request) {
  const { session, error } = await requireRole("scanner");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const asset = await findLiveAsset(readAssetCode(body));
  if (!asset) return jsonError("No asset found. Please try again", 404);

  const col = await scannedassets();
  try {
    await col.updateOne(
      { assetCode: asset.assetCode },
      {
        $setOnInsert: {
          assetCode: asset.assetCode,
          department: asset.department,
          scannedAt: new Date(),
          scannedBy: session.username,
        },
      },
      { upsert: true }
    );
  } catch (err) {
    // Two confirms at the same moment: the other one inserted it first, and
    // the unique assetCode index stopped this one. The scan is saved either way.
    if (err?.code !== 11000) throw err;
  }

  return Response.json({
    assetCode: asset.assetCode,
    department: asset.department,
  });
}
