// Excel column mapping to database fields for imports.

export const IMPORT_KINDS = {
  liveregister: {
    label: "Active Asset Register",
    columns: [
      { field: "assetCode", header: "Asset No" },
      { field: "assetName", header: "Name" },
      { field: "assetClass", header: "Asset Class" }, // linked to the assetclass collection
      { field: "division", header: "Division" },
    ],
  },
  assetlocation: {
    label: "Asset Location Records",
    columns: [
      { field: "assetCode", header: "Asset" },
      { field: "location", header: "Location" },
      { field: "division", header: "Division" },
      { field: "user", header: "User of asset" },
    ],
  },
};

// Headers match case-insensitively.
export function normalizeHeader(header) {
  return String(header ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
