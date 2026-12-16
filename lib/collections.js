import { getDb } from "./mongodb.js";


export const COLLECTIONS = {
  users: "users",
  assetmaster: "assetmaster",
  liveregister: "liveregister",
  scannedassets: "scannedassets",
  scanhistory: "scanhistory",
  importstaging: "importstaging",  // holds chunked imports until the last chunk arrives.
  importinfo: "importinfo",  // time of import
  assetclass: "assetclass", // asset classes 
  assetlocation: "assetlocation", // Asset Location Records import
  unverifiedassets: "unverifiedassets", // assets found with no QR code, reported by scanners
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

export async function assetclass() {
  return (await getDb()).collection(COLLECTIONS.assetclass);
}

export async function assetlocation() {
  return (await getDb()).collection(COLLECTIONS.assetlocation);
}

export async function unverifiedassets() {
  return (await getDb()).collection(COLLECTIONS.unverifiedassets);
}
