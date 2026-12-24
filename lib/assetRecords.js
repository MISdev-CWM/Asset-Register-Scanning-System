import { COLLECTIONS } from "./collections.js";
import { getDb } from "./mongodb.js";

// The list is every liveregister row in file order, then one row for each assetlocation asset code that isn't in liveregister (also in file order).
// Imports store each row's position in the file as its _id.


export const PAGE_SIZE = 100;

function lookupCode(from, as) {
  return {
    $lookup: { from, localField: "assetCode", foreignField: "assetCode", as },
  };
}

// Assetlocation rows not in active asset register.
const LOCATION_ONLY = [
  { $sort: { _id: 1 } },
  lookupCode(COLLECTIONS.liveregister, "inLive"),
  { $match: { inLive: { $size: 0 } } },
];

// Number of rows in the full list: the distinct asset codes across both collections.
const DISTINCT_CODES = [
  { $project: { _id: 0, assetCode: 1 } },
  {
    $unionWith: {
      coll: COLLECTIONS.assetlocation,
      pipeline: [{ $project: { _id: 0, assetCode: 1 } }],
    },
  },
  { $group: { _id: "$assetCode" } },
  { $count: "n" },
];

// status: "ACTIVE" (in liveregister) or "INACTIVE" (only in assetlocation).
function rowStages(status, includeHistory) {
  return [
    lookupCode(COLLECTIONS.scanhistory, "history"),
    lookupCode(COLLECTIONS.assetlocation, "place"),
    {
      $set: {
        user: { $ifNull: [{ $first: "$place.user" }, ""] },
        location: { $ifNull: [{ $first: "$place.location" }, ""] },
        division: { $ifNull: [{ $first: "$place.division" }, ""] },
        scanDates: { $ifNull: [{ $first: "$history.scanDates" }, []] },
        remarks: { $ifNull: [{ $first: "$history.remarks" }, ""] },
        inactive: { $ifNull: [{ $first: "$history.inactive" }, false] },
      },
    },
    {
      $project: {
        _id: 0,
        assetCode: 1,
        companyCode: { $ifNull: ["$companyCode", ""] },
        plant: { $ifNull: ["$plant", ""] },
        assetClass: { $ifNull: ["$assetClass", ""] },
        assetDescription: { $ifNull: ["$assetDescription", ""] },
        capitalizedOn: { $ifNull: ["$capitalizedOn", ""] },
        // From the Asset Location Records.
        location: 1,
        division: 1,
        user: 1,
        status: { $literal: status },
        // scanDates are stored oldest first.
        lastScan: { $max: "$scanDates" },
        remarks: 1, // the latest scan's remarks
        inactive: 1, // the latest scan's "now inactive" checkbox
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

export const SEARCH_MAX_LENGTH = 100;

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Search for rows whose asset code and name contain the typed text
function searchMatch({ code, name, q }, historyCodes) {
  const match = {};
  if (q) {
    const text = { $regex: escapeRegex(q), $options: "i" };
    match.$or = [{ assetCode: text }, { assetDescription: text }];
  }
  if (code) match.assetCode = { $regex: escapeRegex(code), $options: "i" };
  if (historyCodes) match.assetCode = { ...match.assetCode, $in: historyCodes };
  if (name) match.assetDescription = { $regex: escapeRegex(name), $options: "i" };
  return Object.keys(match).length ? match : null;
}

// Asset codes whose latest scan matches the ticked checkboxes.
async function codesFromHistory(db, { remarks, inactive }) {
  if (!remarks && !inactive) return null;
  const filter = {
    ...(remarks && { remarks: { $gt: "" } }),
    ...(inactive && { inactive: true }),
  };
  const docs = await db
    .collection(COLLECTIONS.scanhistory)
    .find(filter, { projection: { _id: 0, assetCode: 1 } })
    .toArray();
  return docs.map((doc) => doc.assetCode);
}

export const STATUS_FILTERS = ["ACTIVE", "INACTIVE"];

// page is a whole number from 1. Pages past the end give the last page.
export async function getAssetRecords(
  page,
  {
    includeHistory = false,
    search = { code: "", name: "", q: "", status: "", remarks: false, inactive: false },
  } = {}
) {
  const db = await getDb();
  const live = db.collection(COLLECTIONS.liveregister);
  const place = db.collection(COLLECTIONS.assetlocation);

  const [liveCount, placeCount] = await Promise.all([
    live.countDocuments(),
    place.countDocuments(),
  ]);
  // The table shows nothing until the live register has been imported.
  if (liveCount === 0) {
    return { rows: [], page: 1, totalPages: 1, totalRows: 0, search, stats: { totalAssets: 0, activeAssets: 0 } };
  }
  const totalAssets =
    placeCount === 0
      ? liveCount
      : ((await live.aggregate(DISTINCT_CODES).toArray())[0]?.n ?? 0);

  const match = searchMatch(search, await codesFromHistory(db, search));
  const matchStage = match ? [{ $match: match }] : [];
  
  const statusFilter = search.status || "";
  const showLive = statusFilter !== "INACTIVE";
  const showPlace = statusFilter !== "ACTIVE";

  const [liveRows, placeRows] = await Promise.all([
    !showLive ? 0 : match ? live.countDocuments(match) : liveCount,
    !showPlace
      ? 0
      : !match
        ? totalAssets - liveCount
        : place
            .aggregate([...matchStage, ...LOCATION_ONLY, { $count: "n" }])
            .toArray()
            .then((result) => result[0]?.n ?? 0),
  ]);
  const totalRows = liveRows + placeRows;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  page = Math.min(Math.max(1, page), totalPages);
  const start = (page - 1) * PAGE_SIZE;

  const rows = [];

  // The page's liveregister rows.
  if (start < liveRows) {
    rows.push(
      ...(await live
        .aggregate([
          ...matchStage,
          { $sort: { _id: 1 } },
          { $skip: start },
          { $limit: PAGE_SIZE },
          ...rowStages("ACTIVE", includeHistory),
        ])
        .toArray())
    );
  }

  // Then the location-only rows, if the page reaches them.
  const room = PAGE_SIZE - rows.length;
  if (room > 0 && placeRows > 0) {
    rows.push(
      ...(await place
        .aggregate([
          ...matchStage,
          ...LOCATION_ONLY,
          { $skip: Math.max(0, start - liveRows) },
          { $limit: room },
          ...rowStages("INACTIVE", includeHistory),
        ])
        .toArray())
    );
  }

  return {
    rows: rows.map(toJson),
    page,
    totalPages,
    totalRows,
    search,
    stats: { totalAssets, activeAssets: liveCount },
  };
}
