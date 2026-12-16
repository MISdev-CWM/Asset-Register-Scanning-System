import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { scannedassets } from "@/lib/collections";
import { findLiveAsset, readAssetCode, readInactive, readRemarks } from "@/lib/scanner";

// Saves a confirmed scan to scannedassets. Confirming again only updates the remarks and the inactive checkbox.
export async function POST(request) {
  const { session, error } = await requireRole("scanner");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const remarks = readRemarks(body);
  if (remarks === null) {
    return jsonError("Remarks must be 500 characters or less.", 400);
  }

  const inactive = readInactive(body);
  if (inactive === null) return jsonError("Invalid request.", 400);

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
        $set: { remarks, inactive },
      },
      { upsert: true }
    );
  } catch (err) {
    if (err?.code !== 11000) throw err;
    // Someone else confirmed this asset at the same moment, so only the remarks and the checkbox are left to save.
    const filled = { ...(remarks && { remarks }), ...(inactive && { inactive }) };
    if (Object.keys(filled).length > 0) {
      await col.updateOne({ assetCode: asset.assetCode }, { $set: filled });
    }
  }

  return Response.json({
    assetCode: asset.assetCode,
    department: asset.department,
  });
}
