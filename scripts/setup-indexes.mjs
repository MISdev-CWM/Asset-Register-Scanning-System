// Creates the indexes 
// Run with: npm run db:indexes  (loads .env.local)
// Safe to run more than once: createIndex does nothing if the index already exists.

import { closeClient } from "../lib/mongodb.js";
import {
  users,
  assetmaster,
  liveregister,
  scannedassets,
  scanhistory,
  importstaging,
  assetclass,
  assetlocation,
} from "../lib/collections.js";

const specs = [
  [users, { username: 1 }, { unique: true }],
  [assetmaster, { assetCode: 1 }, {}],
  [assetmaster, { department: 1 }, {}],
  [assetmaster, { assetClass: 1 }, {}],
  [liveregister, { assetCode: 1 }, {}],
  [liveregister, { department: 1 }, {}],
  [liveregister, { assetClass: 1 }, {}],
  [assetlocation, { assetCode: 1 }, {}],
  [scannedassets, { assetCode: 1 }, { unique: true }],
  [scanhistory, { assetCode: 1 }, { unique: true }],
  // Chunked imports: rows are read back in file order; abandoned uploads are removed after an hour.
  [importstaging, { importId: 1, chunk: 1, seq: 1 }, {}],
  [importstaging, { createdAt: 1 }, { expireAfterSeconds: 3600 }],
  // Asset Class is the unique identifier (case-sensitive).
  [assetclass, { assetClass: 1 }, { unique: true }],
];

let exitCode = 0;
try {
  for (const [getCollection, keys, options] of specs) {
    const collection = await getCollection();
    const name = await collection.createIndex(keys, options);
    console.log(
      `${collection.collectionName}: ${name}${options.unique ? " (unique)" : ""}`
    );
  }
  console.log("Indexes are set up.");
} catch (err) {
  console.error(`Index setup failed: ${err.message}`);
  exitCode = 1;
} finally {
  await closeClient();
}
process.exit(exitCode);
