import { requireRole } from "@/lib/auth";
import { jsonError, readJson } from "@/lib/api";
import { unverifiedassets } from "@/lib/collections";
import { readUnverifiedAsset } from "@/lib/scanner";

// Saves a report of an asset that has no QR code on it.
export async function POST(request) {
  const { error } = await requireRole("scanner");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const { asset, error: invalid } = readUnverifiedAsset(body);
  if (invalid) return jsonError(invalid, 400);

  await (await unverifiedassets()).insertOne({
    ...asset,
    reportedAt: new Date(),
  });
  return Response.json({ ok: true }, { status: 201 });
}
