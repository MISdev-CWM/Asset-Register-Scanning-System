import { getDb } from "./mongodb.js";

// The only place collection names are written. See docs/SPEC.md, "Data model".
// importstaging is internal: it holds chunked imports until the last chunk arrives.
// importinfo is internal: one document per import kind, { _id: kind, importedAt },
// written in the same transaction as the import.
export const COLLECTIONS = {
  users: "users",
  assetmaster: "assetmaster",
  liveregister: "liveregister",
  scannedassets: "scannedassets",
  scanhistory: "scanhistory",
  importstaging: "importstaging",
  importinfo: "importinfo",
};

export async function users() {
  return (await getDb()).collection(COLLECTIONS.users);
}

export async function assetmaster() {
  return (await getDb()).collection(COLLECTIONS.assetmaster);
}

export async function liveregister() {
  return (await getDb()).collection(COLLECTIONS.liveregister);
}

export async function scannedassets() {
  return (await getDb()).collection(COLLECTIONS.scannedassets);
}

export async function scanhistory() {
  return (await getDb()).collection(COLLECTIONS.scanhistory);
}

export async function importstaging() {
  return (await getDb()).collection(COLLECTIONS.importstaging);
}

export async function importinfo() {
  return (await getDb()).collection(COLLECTIONS.importinfo);
}
