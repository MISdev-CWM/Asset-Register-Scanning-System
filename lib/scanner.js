import { getClient, getDb } from "./mongodb.js";
import { assetmaster, COLLECTIONS, liveregister } from "./collections.js";


// scanhistory documents are { assetCode, scanDates }: one date for one CLEAR.

const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

// get every distinct department in assetmaster
export async function getDepartments() {
  const values = await (await assetmaster()).distinct("department");
  const names = new Set();
  for (const value of values) {
    const name = typeof value === "string" ? value.trim() : "";
    if (name) names.add(name);
  }
  return [...names].sort(byName.compare);
}

export async function getDepartmentAssets(department) {
  return (await liveregister())
    .aggregate([
      { $match: { department } },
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


// The department's last CLEAR, or null if it has never been cleared.
export async function getLastSubmitted(department) {
  const [result] = await (await liveregister())
    .aggregate([
      { $match: { department } },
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

// The liveregister asset with this exact code or null.
export async function findLiveAsset(assetCode) {
  if (!assetCode) return null;
  return (await liveregister()).findOne(
    { assetCode },
    { projection: { _id: 0, assetCode: 1, assetName: 1, department: 1 } }
  );
}

// CLEAR moves this department's scans from scannedassets to scanhistory. Every moved asset gets the same date, clearedAt.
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
