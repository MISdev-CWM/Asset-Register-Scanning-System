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

// The drop-down filters. 
export const ROW_FIELDS = ["companyCode", "plant", "assetClass"];
export const PLACE_FIELDS = ["location", "division", "user"];
export const FILTER_FIELDS = [...ROW_FIELDS, ...PLACE_FIELDS];
export const FILTER_MAX_LENGTH = 500;

// A drop-down value is null (All), "", or the exact value.
function fieldMatch(field, value) {
  return { [field]: value === "" ? { $in: ["", null] } : value };
}

// Rows whose asset code and description contain the typed text.
function textMatch({ code, name, q }) {
  const conditions = [];
  if (q) {
    const text = { $regex: escapeRegex(q), $options: "i" };
    conditions.push({ $or: [{ assetCode: text }, { assetDescription: text }] });
  }
  if (code) conditions.push({ assetCode: { $regex: escapeRegex(code), $options: "i" } });
  if (name) {
    conditions.push({ assetDescription: { $regex: escapeRegex(name), $options: "i" } });
  }
  return conditions;
}

function toMatch(conditions) {
  if (conditions.length === 0) return null;
  return conditions.length === 1 ? conditions[0] : { $and: conditions };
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

// Apply the Location, Division and User of Asset drop-downs to rows from the live register.
async function liveCodesFromPlace(db, search) {
  const chosen = PLACE_FIELDS.filter((field) => search[field] != null);
  if (chosen.length === 0) return null;
  const place = db.collection(COLLECTIONS.assetlocation);
  const codes = await place.distinct(
    "assetCode",
    toMatch(chosen.map((field) => fieldMatch(field, search[field])))
  );
  if (chosen.some((field) => search[field] !== "")) {
    return { assetCode: { $in: codes } };
  }
  const allCodes = await place.distinct("assetCode");
  return { $or: [{ assetCode: { $in: codes } }, { assetCode: { $nin: allCodes } }] };
}

// The $match for liveregister rows, and assetlocation rows
async function searchMatches(db, search) {
  const common = textMatch(search);
  const [historyCodes, liveCodes] = await Promise.all([
    codesFromHistory(db, search),
    liveCodesFromPlace(db, search),
  ]);
  if (historyCodes) common.push({ assetCode: { $in: historyCodes } });
  for (const field of ROW_FIELDS) {
    if (search[field] != null) common.push(fieldMatch(field, search[field]));
  }
  const placeFields = PLACE_FIELDS.filter((field) => search[field] != null).map(
    (field) => fieldMatch(field, search[field])
  );
  return {
    live: toMatch(liveCodes ? [...common, liveCodes] : common),
    place: toMatch([...common, ...placeFields]),
  };
}

// Blank ("") first, then in natural order (so "2" comes before "10").
function sortValues(values) {
  return [...new Set(values.map((v) => v ?? ""))].sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true })
  );
}

// The choices for each drop-down: every value that appears in the table, with "" if some rows are blank.
export async function getFilterOptions() {
  const db = await getDb();
  const live = db.collection(COLLECTIONS.liveregister);
  const place = db.collection(COLLECTIONS.assetlocation);
  if ((await live.countDocuments()) === 0) {
    return Object.fromEntries(FILTER_FIELDS.map((field) => [field, []]));
  }

  const collect = (fields) => ({
    $group: {
      _id: null,
      ...Object.fromEntries(
        fields.map((field) => [field, { $addToSet: { $ifNull: [`$${field}`, ""] } }])
      ),
    },
  });
  const [liveValues, placeOnlyValues, placeValues, unplaced] = await Promise.all([
    live.aggregate([collect(ROW_FIELDS)]).toArray(),
    place.aggregate([...LOCATION_ONLY, collect(ROW_FIELDS)]).toArray(),
    place.aggregate([collect(PLACE_FIELDS)]).toArray(),
    live
      .aggregate([
        { $project: { _id: 0, assetCode: 1 } },
        lookupCode(COLLECTIONS.assetlocation, "place"),
        { $match: { place: { $size: 0 } } },
        { $limit: 1 },
      ])
      .toArray(),
  ]);
  const options = {};
  for (const field of ROW_FIELDS) {
    options[field] = sortValues([
      ...(liveValues[0]?.[field] ?? []),
      ...(placeOnlyValues[0]?.[field] ?? []),
    ]);
  }
  for (const field of PLACE_FIELDS) {
    options[field] = sortValues([
      ...(placeValues[0]?.[field] ?? []),
      ...(unplaced.length ? [""] : []),
    ]);
  }
  return options;
}

export const STATUS_FILTERS = ["ACTIVE", "INACTIVE"];

// page is a whole number from 1. Pages past the end give the last page.
export async function getAssetRecords(
  page,
  {
    includeHistory = false,
    // null or missing is All, "" is blank, anything else is the exact value.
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

  const match = await searchMatches(db, search);
  const liveMatch = match.live ? [{ $match: match.live }] : [];
  const placeMatch = match.place ? [{ $match: match.place }] : [];

  const statusFilter = search.status || "";
  const showLive = statusFilter !== "INACTIVE";
  const showPlace = statusFilter !== "ACTIVE";

  const [liveRows, placeRows] = await Promise.all([
    !showLive ? 0 : match.live ? live.countDocuments(match.live) : liveCount,
    !showPlace
      ? 0
      : !match.place
        ? totalAssets - liveCount
        : place
            .aggregate([...placeMatch, ...LOCATION_ONLY, { $count: "n" }])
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
          ...liveMatch,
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
          ...placeMatch,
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
