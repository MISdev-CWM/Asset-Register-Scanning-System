import { COLLECTIONS } from "./collections.js";
import { getDb } from "./mongodb.js";

// The full list is every assetmaster row in file order, then one row for each
// liveregister asset code that isn't in assetmaster (also in file order).
// Imports store each row's position in the file as its _id (see
// app/api/import/[kind]/route.js), so sorting by _id gives file order.
//
// STATUS, the last scan and the scan dates are worked out in the database
// with $lookup on the indexed assetCode fields, for the requested page only.

export const PAGE_SIZE = 1000;

// $lookup of the documents in another collection with the same asset code,
// using its assetCode index. Asset codes are unique in every collection, so
// `as` is [] or one document.
// (Plain localField/foreignField lookups only: adding a `pipeline` to them
// made the same queries about five times slower on Atlas.)
function lookupCode(from, as) {
  return {
    $lookup: { from, localField: "assetCode", foreignField: "assetCode", as },
  };
}

// Liveregister rows whose code isn't in assetmaster, in file order.
const LIVE_ONLY = [
  { $sort: { _id: 1 } },
  lookupCode(COLLECTIONS.assetmaster, "inMaster"),
  { $match: { inMaster: { $size: 0 } } },
];

// Number of rows in the full list: the distinct asset codes across both
// collections (codes are unique within each, so this is assetmaster's rows
// plus the live-register-only rows). Much faster than counting LIVE_ONLY.
const DISTINCT_CODES = [
  { $project: { _id: 0, assetCode: 1 } },
  {
    $unionWith: {
      coll: COLLECTIONS.liveregister,
      pipeline: [{ $project: { _id: 0, assetCode: 1 } }],
    },
  },
  { $group: { _id: "$assetCode" } },
  { $count: "n" },
];

// The output fields of one table row. status is a $-expression (or null).
function rowStages(status, includeHistory) {
  return [
    lookupCode(COLLECTIONS.scanhistory, "history"),
    {
      $set: {
        scanDates: { $ifNull: [{ $first: "$history.scanDates" }, []] },
      },
    },
    {
      $project: {
        _id: 0,
        assetCode: 1,
        assetName: { $ifNull: ["$assetName", ""] },
        assetType: { $ifNull: ["$assetType", ""] },
        department: { $ifNull: ["$department", ""] },
        plant: { $ifNull: ["$plant", ""] },
        division: { $ifNull: ["$division", ""] },
        status: status ?? { $literal: null },
        // scanDates are stored oldest first; $max is the latest either way.
        lastScan: { $max: "$scanDates" },
        ...(includeHistory ? { scanDates: 1 } : {}),
      },
    },
  ];
}

function toJson(row) {
  return {
    ...row,
    lastScan: row.lastScan ? row.lastScan.toISOString() : null,
    ...(row.scanDates
      ? { scanDates: row.scanDates.map((d) => d.toISOString()) }
      : {}),
  };
}

// page is a whole number from 1. Pages past the end give the last page.
// Returns { rows, page, totalPages, totalRows, stats }, with dates as ISO strings.
export async function getAssetRecords(page, { includeHistory = false } = {}) {
  const db = await getDb();
  const master = db.collection(COLLECTIONS.assetmaster);
  const live = db.collection(COLLECTIONS.liveregister);

  const [masterCount, liveCount] = await Promise.all([
    master.countDocuments(),
    live.countDocuments(),
  ]);
  const totalRows =
    liveCount === 0 || masterCount === 0
      ? masterCount + liveCount
      : ((await master.aggregate(DISTINCT_CODES).toArray())[0]?.n ?? 0);
  const liveOnlyCount = totalRows - masterCount;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  page = Math.min(Math.max(1, page), totalPages);
  const start = (page - 1) * PAGE_SIZE;

  const rows = [];

  // The page's assetmaster rows.
  if (start < masterCount) {
    const status =
      liveCount === 0
        ? null
        : {
            $cond: [{ $gt: [{ $size: "$inLive" }, 0] }, "ACTIVE", "INACTIVE"],
          };
    rows.push(
      ...(await master
        .aggregate([
          { $sort: { _id: 1 } },
          { $skip: start },
          { $limit: PAGE_SIZE },
          ...(liveCount === 0 ? [] : [lookupCode(COLLECTIONS.liveregister, "inLive")]),
          ...rowStages(status, includeHistory),
        ])
        .toArray())
    );
  }

  // Then the live-register-only rows, if the page reaches them.
  const room = PAGE_SIZE - rows.length;
  if (room > 0 && liveOnlyCount > 0) {
    rows.push(
      ...(await live
        .aggregate([
          ...(masterCount === 0 ? [{ $sort: { _id: 1 } }] : LIVE_ONLY),
          { $skip: Math.max(0, start - masterCount) },
          { $limit: room },
          ...rowStages({ $literal: "ACTIVE" }, includeHistory),
        ])
        .toArray())
    );
  }

  return {
    rows: rows.map(toJson),
    page,
    totalPages,
    totalRows,
    stats: { totalAssets: totalRows, activeAssets: liveCount },
  };
}
