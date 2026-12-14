import { requireRole } from "@/lib/auth";
import { assetclass } from "@/lib/collections";
import { jsonError, readJson } from "@/lib/api";
import { isDuplicateKeyError } from "@/lib/users";
import {
  ASSET_CLASS_TAKEN,
  toPublicClass,
  validateAssetClass,
} from "@/lib/assetClasses";

// Get every asset class, sorted by Asset Class.
export async function GET() {
  const { error } = await requireRole("admin");
  if (error) return error;

  const col = await assetclass();
  const list = await col.find({}).sort({ assetClass: 1 }).toArray();
  return Response.json({ classes: list.map(toPublicClass) });
}

// Add an asset class.
export async function POST(request) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const invalid = validateAssetClass(body);
  if (invalid) return jsonError(invalid, 400);

  const doc = {
    assetClass: body.assetClass.trim(),
    className: body.className.trim(),
    createdAt: new Date(),
  };
  const col = await assetclass();
  try {
    const { insertedId } = await col.insertOne(doc);
    return Response.json(
      { assetClass: toPublicClass({ ...doc, _id: insertedId }) },
      { status: 201 }
    );
  } catch (err) {
    if (isDuplicateKeyError(err)) return jsonError(ASSET_CLASS_TAKEN, 409);
    throw err;
  }
}
