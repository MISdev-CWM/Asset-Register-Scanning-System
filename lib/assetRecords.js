import { COLLECTIONS } from "./collections.js";
import { getDb } from "./mongodb.js";

// The full list is every assetmaster row in file order, then one row for each liveregister asset code that isn't in assetmaster (also in file order).
// Imports store each row's position in the file as its _id.


export const PAGE_SIZE = 1000;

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

// Number of rows in the full list: the distinct asset codes across both collections.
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
        // scanDates are stored oldest first.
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

export const SEARCH_MAX_LENGTH = 100;

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Search: rows whose asset code and asset name contain the typed text (case ignored). Empty text matches everything.
function searchMatch({ code, name }) {
  const match = {};
  if (code) match.assetCode = { $regex: escapeRegex(code), $options: "i" };
  if (name) match.assetName = { $regex: escapeRegex(name), $options: "i" };
  return Object.keys(match).length ? match : null;
}

export const STATUS_FILTERS = ["ACTIVE", "INACTIVE"];

// page is a whole number from 1. Pages past the end give the last page.
// search: { code, name, status }. code and name are trimmed strings ("" for none); status is "ACTIVE", "INACTIVE" or "" (all).
// The stat tiles always count every row.
export async function getAssetRecords(
  page,
  { includeHistory = false, search = { code: "", name: "", status: "" } } = {}
) {
  const db = await getDb();
  const master = db.collection(COLLECTIONS.assetmaster);
  const live = db.collection(COLLECTIONS.liveregister);

  const [masterAll, liveCount] = await Promise.all([
    master.countDocuments(),
    live.countDocuments(),
  ]);
  const totalAssets =
    liveCount === 0 || masterAll === 0
      ? masterAll + liveCount
      : ((await master.aggregate(DISTINCT_CODES).toArray())[0]?.n ?? 0);

  const match = searchMatch(search);
  const matchStage = match ? [{ $match: match }] : [];
  // Live-register-only rows. The lookup is only needed when assetmaster has rows.
  const liveOnly = masterAll === 0 ? [{ $sort: { _id: 1 } }] : LIVE_ONLY;

  // Status filter. ACTIVE = assetmaster rows found in liveregister, plus every live-register-only row.
  // INACTIVE = assetmaster rows not in liveregister. With liveregister empty every STATUS is null, so neither matches.
  const statusFilter = search.status || "";
  const inLiveLookup = lookupCode(COLLECTIONS.liveregister, "inLive");
  const masterStatusStages = !statusFilter
    ? []
    : [
        inLiveLookup,
        {
          $match:
            statusFilter === "ACTIVE"
              ? { "inLive.0": { $exists: true } }
              : { inLive: { $size: 0 } },
        },
      ];

  let masterCount = masterAll;
  let liveOnlyCount = totalAssets - masterAll;
  if (statusFilter && liveCount === 0) {
    masterCount = 0;
    liveOnlyCount = 0;
  } else if (match || statusFilter) {
    [masterCount, liveOnlyCount] = await Promise.all([
      !statusFilter
        ? master.countDocuments(match)
        : master
            .aggregate([...matchStage, ...masterStatusStages, { $count: "n" }])
            .toArray()
            .then((result) => result[0]?.n ?? 0),
      liveCount === 0 || statusFilter === "INACTIVE"
        ? 0
        : !match
          ? totalAssets - masterAll
          : live
              .aggregate([...matchStage, ...liveOnly, { $count: "n" }])
              .toArray()
              .then((result) => result[0]?.n ?? 0),
    ]);
  }
  const totalRows = masterCount + liveOnlyCount;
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
          ...matchStage,
          { $sort: { _id: 1 } },
          // With a status filter the lookup has to come before $skip; otherwise only this page's rows are looked up.
          ...masterStatusStages,
          { $skip: start },
          { $limit: PAGE_SIZE },
          ...(liveCount === 0 || statusFilter ? [] : [inLiveLookup]),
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
          ...matchStage,
          ...liveOnly,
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
    search,
    stats: { totalAssets, activeAssets: liveCount },
  };
}
