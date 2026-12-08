import { getClient, getDb } from "./mongodb.js";
import { assetmaster, COLLECTIONS, liveregister } from "./collections.js";

// Data for the scanner pages, docs/SPEC.md 7. Used by the pages in
// app/scanner/ and by the /api/scanner/* routes. Callers read the session
// (cookies) first, so these always run against live data.
//
// scannedassets documents are { assetCode, department, scannedAt, scannedBy }
// (docs/SPEC.md 4); department is the asset's own department from liveregister.
// scanhistory documents are { assetCode, scanDates }: one date per CLEAR.

const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

// Every distinct department in assetmaster: trimmed, empty values left out,
// sorted A-Z.
export async function getDepartments() {
  const values = await (await assetmaster()).distinct("department");
  const names = new Set();
  for (const value of values) {
    const name = typeof value === "string" ? value.trim() : "";
    if (name) names.add(name);
  }
  return [...names].sort(byName.compare);
}

// The department's liveregister assets in file order (imports store each
// row's position in the file as its _id), each with scanned: true if its code
// is in scannedassets. The scan may be saved under another department, so it
// is matched on the code alone.
// Returns [{ id, assetCode, assetName, scanned }]. The page works out the
// "Total Assets" and "Scanned" tiles from these rows.
export async function getDepartmentAssets(department) {
  return (await liveregister())
    .aggregate([
      { $match: { department } },
      { $sort: { _id: 1 } },
      {
        // Plain localField/foreignField lookup on the indexed assetCode
        // (a `pipeline` makes lookups much slower on Atlas).
        $lookup: {
          from: COLLECTIONS.scannedassets,
          localField: "assetCode",
          foreignField: "assetCode",
          as: "scans",
        },
      },
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          assetCode: 1,
          assetName: 1,
          scanned: { $gt: [{ $size: "$scans" }, 0] },
        },
      },
    ])
    .toArray();
}

// Longest asset code accepted from a QR code. Anything longer can't be an
// asset code, so it is "not found" without a database query.
const MAX_CODE_LENGTH = 200;

// The trimmed asset code from a request body, or "" if it isn't a usable code.
export function readAssetCode(body) {
  const code = typeof body?.assetCode === "string" ? body.assetCode.trim() : "";
  return code.length <= MAX_CODE_LENGTH ? code : "";
}

// The liveregister asset with this exact code (codes are unique there), as
// { assetCode, assetName, department }, or null.
export async function findLiveAsset(assetCode) {
  if (!assetCode) return null;
  return (await liveregister()).findOne(
    { assetCode },
    { projection: { _id: 0, assetCode: 1, assetName: 1, department: 1 } }
  );
}

// CLEAR (docs/SPEC.md 7.4): moves this department's scans from scannedassets
// to scanhistory, in one transaction. Every moved asset gets the same date,
// clearedAt, pushed onto its scanDates (the document is created if needed);
// then those scannedassets documents are deleted. Other departments' scans are
// never read or changed. Returns the number of scans saved.
//
// Two CLEARs at the same moment: both transactions write the same documents,
// so MongoDB aborts one with a write conflict and withTransaction runs it
// again. By then the scans are gone, so it saves 0 and no date is added twice.
export async function clearDepartment(department) {
  const client = await getClient();
  const db = await getDb();
  const scanned = db.collection(COLLECTIONS.scannedassets);
  const history = db.collection(COLLECTIONS.scanhistory);
  const clearedAt = new Date();
  let saved = 0;

  const session = client.startSession();
  try {
    await session.withTransaction(
      async () => {
        // Set on every run: withTransaction may run this more than once.
        saved = 0;
        const scans = await scanned
          .find({ department }, { projection: { _id: 1, assetCode: 1 }, session })
          .toArray();
        if (scans.length === 0) return;

        await history.bulkWrite(
          scans.map((scan) => ({
            updateOne: {
              filter: { assetCode: scan.assetCode },
              update: { $push: { scanDates: clearedAt } },
              upsert: true,
            },
          })),
          { session }
        );
        // Only the documents saved above: a scan confirmed during this
        // transaction stays for the next CLEAR.
        await scanned.deleteMany(
          { _id: { $in: scans.map((scan) => scan._id) }, department },
          { session }
        );
        saved = scans.length;
      },
      { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } }
    );
  } finally {
    await session.endSession();
  }
  return saved;
}
