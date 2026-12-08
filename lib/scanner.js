import { assetmaster, COLLECTIONS, liveregister } from "./collections.js";

// Data for the scanner pages, docs/SPEC.md 7. Used by the pages in
// app/scanner/ and by the /api/scanner/* routes. Callers read the session
// (cookies) first, so these always run against live data.
//
// scannedassets documents are { assetCode, department, scannedAt, scannedBy }
// (docs/SPEC.md 4); department is the asset's own department from liveregister.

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
