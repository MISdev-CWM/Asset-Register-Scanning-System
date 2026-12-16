import { ObjectId } from "mongodb";
import { requireRole } from "@/lib/auth";
import { COLLECTIONS } from "@/lib/collections";
import { getClient, getDb } from "@/lib/mongodb";
import { jsonError, readJson } from "@/lib/api";
import { isDuplicateKeyError } from "@/lib/users";
import {
  ASSET_CLASS_TAKEN,
  toPublicClass,
  validateAssetClass,
} from "@/lib/assetClasses";

const NOT_FOUND = "Asset class not found.";

async function withTransaction(work) {
  const client = await getClient();
  const db = await getDb();
  const session = client.startSession();
  try {
    await session.withTransaction(() => work(session, db), {
      writeConcern: { w: "majority" },
    });
  } finally {
    await session.endSession();
  }
}

// Moves every asset with the class code `from` to `to`, in both registers.
// Returns the number of live register assets changed, the count shown to the admin.
async function moveAssets(db, session, from, to) {
  let moved = 0;
  for (const name of [COLLECTIONS.assetmaster, COLLECTIONS.liveregister]) {
    const { modifiedCount } = await db
      .collection(name)
      .updateMany({ assetClass: from }, { $set: { assetClass: to } }, { session });
    if (name === COLLECTIONS.liveregister) moved = modifiedCount;
  }
  return moved;
}

async function readId(params) {
  const { id } = await params;
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

// Update class and asset class.
export async function PATCH(request, { params }) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const id = await readId(params);
  if (!id) return jsonError(NOT_FOUND, 404);

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const invalid = validateAssetClass(body);
  if (invalid) return jsonError(invalid, 400);

  const update = {
    assetClass: body.assetClass.trim(),
    className: body.className.trim(),
  };
  // One transaction: if the Asset Class code changes, every asset with the old
  // code moves to the new one, so they stay linked.
  let before = null;
  let movedAssets = 0;
  try {
    await withTransaction(async (session, db) => {
      before = await db
        .collection(COLLECTIONS.assetclass)
        .findOneAndUpdate({ _id: id }, { $set: update }, { session, returnDocument: "before" });
      movedAssets = 0;
      if (before && before.assetClass !== update.assetClass) {
        movedAssets = await moveAssets(db, session, before.assetClass, update.assetClass);
      }
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) return jsonError(ASSET_CLASS_TAKEN, 409);
    throw err;
  }
  if (!before) return jsonError(NOT_FOUND, 404);
  return Response.json({
    assetClass: toPublicClass({ ...before, ...update }),
    movedAssets,
  });
}

// DELETE an asset class.
export async function DELETE(request, { params }) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const id = await readId(params);
  if (!id) return jsonError(NOT_FOUND, 404);

  // One transaction: delete the class, and leave the assets that used it with no asset class.
  let deleted = null;
  let clearedAssets = 0;
  await withTransaction(async (session, db) => {
    deleted = await db
      .collection(COLLECTIONS.assetclass)
      .findOneAndDelete({ _id: id }, { session });
    clearedAssets = 0;
    if (deleted) {
      clearedAssets = await moveAssets(db, session, deleted.assetClass, "");
    }
  });
  if (!deleted) return jsonError(NOT_FOUND, 404);
  return Response.json({ ok: true, clearedAssets });
}
