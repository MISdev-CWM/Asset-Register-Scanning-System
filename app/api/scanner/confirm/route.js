import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { scannedassets } from "@/lib/collections";
import { findAsset, readAssetCode, readInactive, readRemarks, scanArea } from "@/lib/scanner";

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

  if (!session.area) return jsonError("Choose a division first.", 400);

  // In liveregister or assetlocation, the same check as the lookup.
  const asset = await findAsset(readAssetCode(body));
  if (!asset) return jsonError("No asset found. Please try again", 404);
  // The division-location whose CLEAR saves this scan.
  const area = await scanArea(asset.assetCode, session.area);

  const col = await scannedassets();
  try {
    await col.updateOne(
      { assetCode: asset.assetCode },
      {
        $setOnInsert: {
          assetCode: asset.assetCode,
          division: area.division,
          location: area.location,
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
    division: area.division,
  });
}
