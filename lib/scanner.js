import { assetmaster, COLLECTIONS, liveregister } from "./collections.js";

// Data for the scanner pages, docs/SPEC.md 7. Used by the pages in
// app/scanner/ and by the /api/scanner/* routes. Callers read the session
// (cookies) first, so these always run against live data.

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
// Returns { assets: [{ id, assetCode, assetName, scanned }], total, scanned }.
export async function getDepartmentAssets(department) {
  const assets = await (await liveregister())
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

  return {
    assets,
    total: assets.length,
    scanned: assets.filter((asset) => asset.scanned).length,
  };
}
