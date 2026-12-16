import { ObjectId } from "mongodb";
import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { unverifiedassets } from "@/lib/collections";

const NOT_FOUND = "Record not found.";

// Deletes one unverified asset.
export async function DELETE(request, { params }) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const { id } = await params;
  if (!ObjectId.isValid(id)) return jsonError(NOT_FOUND, 404);

  const { deletedCount } = await (await unverifiedassets()).deleteOne({
    _id: new ObjectId(id),
  });
  if (deletedCount === 0) return jsonError(NOT_FOUND, 404);
  return Response.json({ ok: true });
}
