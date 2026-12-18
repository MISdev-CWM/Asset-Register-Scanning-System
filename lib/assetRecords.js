import { COLLECTIONS } from "./collections.js";
import { getDb } from "./mongodb.js";

// The list is every liveregister row in file order.
// Imports store each row's position in the file as its _id.


export const PAGE_SIZE = 100;

function lookupCode(from, as) {
  return {
    $lookup: { from, localField: "assetCode", foreignField: "assetCode", as },
  };
}

function rowStages(includeHistory) {
  return [
    lookupCode(COLLECTIONS.scanhistory, "history"),
    lookupCode(COLLECTIONS.assetlocation, "place"),
    {
      $set: {
        user: { $ifNull: [{ $first: "$place.user" }, ""] },
        location: { $ifNull: [{ $first: "$place.location" }, ""] },
        scanDates: { $ifNull: [{ $first: "$history.scanDates" }, []] },
        remarks: { $ifNull: [{ $first: "$history.remarks" }, ""] },
        inactive: { $ifNull: [{ $first: "$history.inactive" }, false] },
      },
    },
    {
      $project: {
        _id: 0,
        assetCode: 1,
        assetName: { $ifNull: ["$assetName", ""] },
        assetClass: { $ifNull: ["$assetClass", ""] },
        user: 1, // from the Asset Location Records
        location: 1,
        department: { $ifNull: ["$department", ""] },
        // Every row is in the live register, so every row is ACTIVE.
        status: { $literal: "ACTIVE" },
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

// Search for rows whose asset code and name contain the typed text (case ignored). Empty text matches everything.
function searchMatch({ code, name }, historyCodes) {
  const match = {};
  if (code) match.assetCode = { $regex: escapeRegex(code), $options: "i" };
  if (historyCodes) match.assetCode = { ...match.assetCode, $in: historyCodes };
  if (name) match.assetName = { $regex: escapeRegex(name), $options: "i" };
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
    search = { code: "", name: "", status: "", remarks: false, inactive: false },
  } = {}
) {
  const db = await getDb();
  const live = db.collection(COLLECTIONS.liveregister);

  const totalAssets = await live.countDocuments();

  const match = searchMatch(search, await codesFromHistory(db, search));
  // Every row is ACTIVE, so the INACTIVE filter matches nothing.
  const noRows = search.status === "INACTIVE";

  const totalRows = noRows
    ? 0
    : match
      ? await live.countDocuments(match)
      : totalAssets;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  page = Math.min(Math.max(1, page), totalPages);
  const start = (page - 1) * PAGE_SIZE;

  const rows =
    totalRows === 0
      ? []
      : await live
          .aggregate([
            ...(match ? [{ $match: match }] : []),
            { $sort: { _id: 1 } },
            { $skip: start },
            { $limit: PAGE_SIZE },
            ...rowStages(includeHistory),
          ])
          .toArray();

  return {
    rows: rows.map(toJson),
    page,
    totalPages,
    totalRows,
    search,
    stats: { totalAssets },
  };
}
