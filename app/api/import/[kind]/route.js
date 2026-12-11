import { requireRole } from "@/lib/auth";
import { getClient, getDb } from "@/lib/mongodb";
import { COLLECTIONS, importstaging } from "@/lib/collections";
import { jsonError, readJson } from "@/lib/api";
import { CHUNK_ROWS, checkRows, isImportKind } from "@/lib/importRows";

export const maxDuration = 60;

const IMPORT_ID = /^[0-9a-f-]{36}$/i;

export async function POST(request, { params }) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const { kind } = await params;
  if (!isImportKind(kind)) return jsonError("Not found.", 404);

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  if (body.importId === undefined) {
    const checked = checkRows(kind, body.rows);
    if (checked.error) return jsonError(checked.error, 400);
    await replaceCollection(kind, checked.rows);  // An import replaces the whole collection, so a failed import leaves the old data.
    return Response.json({ imported: checked.rows.length });
  }

  return receiveChunk(kind, body);
}

// Large files (JSON over 4 MB), in order, one chunk at a time.  Chunks are kept in importstaging and swapped in when the last one arrives.
async function receiveChunk(kind, body) {
  const { importId, chunk, totalChunks, totalRows } = body;
  const valid =
    typeof importId === "string" &&
    IMPORT_ID.test(importId) &&
    Number.isInteger(totalChunks) &&
    totalChunks >= 1 &&
    Number.isInteger(chunk) &&
    chunk >= 0 &&
    chunk < totalChunks &&
    Number.isInteger(totalRows) &&
    totalRows >= 1;
  if (!valid) return jsonError("Invalid request.", 400);

  const checked = checkRows(kind, body.rows, {
    maxRows: CHUNK_ROWS,
    firstRow: chunk * CHUNK_ROWS + 1,
  });
  if (checked.error) {
    await discardStaging(importId);
    return jsonError(checked.error, 400);
  }

  const staging = await importstaging();
  const filter = { importId, kind };
  // Replace this chunk if it was sent before (a retry), so rows aren't doubled.
  await staging.deleteMany({ ...filter, chunk });
  const createdAt = new Date();
  await staging.insertMany(
    checked.rows.map((row, seq) => ({ ...filter, chunk, seq, createdAt, row }))
  );

  if (chunk < totalChunks - 1) return Response.json({ received: chunk });

  // Last chunk: every row must be here, with no asset code repeated across chunks.
  try {
    const staged = await staging.countDocuments(filter);
    if (staged !== totalRows) {
      return jsonError("The upload was incomplete. Please try again.", 400);
    }
    const [repeated] = await staging
      .aggregate([
        { $match: filter },
        { $group: { _id: "$row.assetCode", n: { $sum: 1 } } },
        { $match: { n: { $gt: 1 } } },
        { $limit: 1 },
      ])
      .toArray();
    if (repeated) {
      return jsonError(
        `Asset code ${repeated._id} appears more than once.`,
        400
      );
    }

    
    const rows = (
      await staging
        .find(filter, { projection: { _id: 0, row: 1 } })
        .sort({ chunk: 1, seq: 1 })
        .toArray()
    ).map((doc) => doc.row);
    await replaceCollection(kind, rows);
    return Response.json({ imported: totalRows });
  } finally {
    await discardStaging(importId);
  }
}

// Deletes every document in the collection and inserts the new rows

async function replaceCollection(kind, rows) {
  const client = await getClient();
  const db = await getDb();
  const target = db.collection(COLLECTIONS[kind]);
  const info = db.collection(COLLECTIONS.importinfo); // The import date is saved in importinfo 
  const importedAt = new Date();
  const session = client.startSession();
  try {
    await session.withTransaction(
      async () => {
        await target.deleteMany({}, { session });
        // Each row's _id is its position in the file 
        await target.insertMany(
          rows.map((row, i) => ({ _id: i + 1, ...row })),
          { session }
        );
        await info.updateOne(
          { _id: kind },
          { $set: { importedAt } },
          { upsert: true, session }
        );
      },
      { writeConcern: { w: "majority" } }
    );
  } finally {
    await session.endSession();
  }
}

async function discardStaging(importId) {
  await (await importstaging()).deleteMany({ importId });
}
