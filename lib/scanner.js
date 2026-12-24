import { getClient, getDb } from "./mongodb.js";
import {
  assetclass,
  assetlocation,
  COLLECTIONS,
  liveregister,
  scannedassets,
} from "./collections.js";
import { areaLabel, readArea } from "./area.js";



const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

// Keep only the assetlocation rows whose asset is in the live register.
const IN_LIVE = [
  {
    $lookup: {
      from: COLLECTIONS.liveregister,
      localField: "assetCode",
      foreignField: "assetCode",
      as: "live",
    },
  },
  { $match: { live: { $ne: [] } } },
];

// Every distinct division and location pair in assetlocation that has at least one active asset.
export async function getAreas() {
  const groups = await (await assetlocation())
    .aggregate([
      ...IN_LIVE,
      {
        $group: {
          _id: {
            division: { $ifNull: ["$division", ""] },
            location: { $ifNull: ["$location", ""] },
          },
        },
      },
    ])
    .toArray();
  const areas = [];
  for (const { _id } of groups) {
    const area = readArea(_id);
    if (area) areas.push({ ...area, label: areaLabel(area) });
  }
  return areas.sort((a, b) => byName.compare(a.label, b.label));
}

// True if an asset with exactly this division and location is an active asset.
export async function areaExists({ division, location }) {
  const found = await (await assetlocation())
    .aggregate([{ $match: { division, location } }, ...IN_LIVE, { $limit: 1 }])
    .toArray();
  return found.length > 0;
}

// The area a confirmed scan belongs to: the asset's own location record, or the scanner's area if the asset has none
export async function scanArea(assetCode, scannerArea) {
  const place = await (await assetlocation()).findOne(
    { assetCode },
    { projection: { _id: 0, division: 1, location: 1 } }
  );
  return readArea({ division: place?.division ?? "", location: place?.location ?? "" }) ?? scannerArea;
}

// The scan page's rows
export async function getAreaAssets({ division, location }) {
  return (await assetlocation())
    .aggregate([
      { $match: { division, location } },
      { $sort: { _id: 1 } },
      {
        $lookup: {
          from: COLLECTIONS.scannedassets,
          localField: "assetCode",
          foreignField: "assetCode",
          as: "scans",
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.liveregister,
          localField: "assetCode",
          foreignField: "assetCode",
          as: "live",
        },
      },
      { $match: { live: { $ne: [] } } }, // only assets in the live register
      {
        $project: {
          _id: 0,
          id: { $toString: "$_id" },
          assetCode: 1,
          assetDescription: { $ifNull: [{ $first: "$live.assetDescription" }, ""] },
          scanned: { $gt: [{ $size: "$scans" }, 0] },
          // For the Asset Details pop-up.
          user: { $ifNull: ["$user", ""] },
          division: { $ifNull: ["$division", ""] },
          location: { $ifNull: ["$location", ""] },
        },
      },
    ])
    .toArray();
}


// The area's last CLEAR, or null if it has never been cleared.
export async function getLastSubmitted({ division, location }) {
  const [result] = await (await assetlocation())
    .aggregate([
      { $match: { division, location } },
      { $project: { _id: 0, assetCode: 1 } },
      {
        $lookup: {
          from: COLLECTIONS.scanhistory,
          localField: "assetCode",
          foreignField: "assetCode",
          as: "history",
        },
      },
      { $unwind: "$history" },
      { $group: { _id: null, last: { $max: { $max: "$history.scanDates" } } } },
    ])
    .toArray();
  return result?.last ? result.last.toISOString() : null;
}


const MAX_CODE_LENGTH = 200; // Longest asset code accepted from a QR code. 

// The trimmed asset code from a request body, or "" if it isn't a usable code.
export function readAssetCode(body) {
  const code = typeof body?.assetCode === "string" ? body.assetCode.trim() : "";
  return code.length <= MAX_CODE_LENGTH ? code : "";
}

const MAX_REMARKS_LENGTH = 500; // Same limit as the Remarks box on the scan page.


export function readRemarks(body) {
  const value = body?.remarks ?? "";
  if (typeof value !== "string") return null;
  const remarks = value.trim();
  return remarks.length <= MAX_REMARKS_LENGTH ? remarks : null;
}

// The "now inactive" checkbox: true or false 
export function readInactive(body) {
  const value = body?.inactive ?? false;
  return typeof value === "boolean" ? value : null;
}

const MAX_TEXT_LENGTH = 200; // Same limit as the Report Unverified Asset pop-up.

// The fields of an unverified asset report
export function readUnverifiedAsset(body) {
  const asset = {};
  for (const [field, label] of [
    ["assetDescription", "Asset Description"],
    ["user", "User"],
    ["location", "Location"],
    ["division", "Division"],
  ]) {
    const value = typeof body?.[field] === "string" ? body[field].trim() : "";
    if (!value) return { error: `${label} is required.` };
    if (value.length > MAX_TEXT_LENGTH) {
      return { error: `${label} must be ${MAX_TEXT_LENGTH} characters or less.` };
    }
    asset[field] = value;
  }
  // Optional fields
  const assetCode =
    typeof body?.assetCode === "string" ? body.assetCode.trim() : "";
  if (assetCode.length > MAX_CODE_LENGTH) {
    return { error: `Asset Code must be ${MAX_CODE_LENGTH} characters or less.` };
  }
  const remarks = readRemarks(body);
  if (remarks === null) {
    return { error: `Remarks must be ${MAX_REMARKS_LENGTH} characters or less.` };
  }
  return { asset: { assetCode, ...asset, remarks } };
}

// What the scanner already saved for the asset this round: remarks and inactive.
export async function getSavedScan(assetCode) {
  const scan = await (await scannedassets()).findOne(
    { assetCode },
    { projection: { _id: 0, remarks: 1, inactive: 1 } }
  );
  return { remarks: scan?.remarks ?? "", inactive: scan?.inactive ?? false };
}


export async function findAsset(assetCode) {
  if (!assetCode) return null;
  const projection = { _id: 0, assetCode: 1, assetDescription: 1, assetClass: 1 };
  const [live, place] = await Promise.all([
    (await liveregister()).findOne({ assetCode }, { projection }),
    (await assetlocation()).findOne(
      { assetCode },
      { projection: { ...projection, user: 1, location: 1, division: 1 } }
    ),
  ]);
  return live ? { assetCode, live, place } : null; // only assets in the live register
}

// The Asset Found pop-up's details for an asset
export async function getAssetDetails({ assetCode, live, place }) {
  const classCode = live.assetClass ?? "";
  const classInfo = classCode
    ? await (await assetclass()).findOne(
        { assetClass: classCode },
        { projection: { _id: 0, className: 1 } }
      )
    : null;
  return {
    assetCode,
    assetDescription: live.assetDescription ?? "",
    assetClass: classCode,
    className: classInfo?.className ?? "",
    user: place?.user ?? "",
    location: place?.location ?? "",
    division: place?.division ?? "",
  };
}

// CLEAR moves this area's scans from scannedassets to scanhistory.
export async function clearArea({ division, location }) {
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
          .find({ division, location }, { projection: { _id: 1, assetCode: 1, remarks: 1, inactive: 1 }, session })
          .toArray();
        if (scans.length === 0) return;

        await history.bulkWrite(
          scans.map((scan) => ({
            updateOne: {
              filter: { assetCode: scan.assetCode },
              update: {
                $push: { scanDates: clearedAt },
                $set: { remarks: scan.remarks ?? "", inactive: scan.inactive ?? false },
              },
              upsert: true,
            },
          })),
          { session }
        );
       
        await scanned.deleteMany(
          { _id: { $in: scans.map((scan) => scan._id) }, division, location },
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
