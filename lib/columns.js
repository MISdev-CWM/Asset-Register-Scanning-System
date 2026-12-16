// Excel column mapping to database fields for imports.

export const IMPORT_KINDS = {
  assetmaster: {
    label: "SAP Asset Master",
    columns: [
      { field: "assetCode", header: "Asset No" },
      { field: "assetName", header: "Name" },
      { field: "assetClass", header: "Asset Class" }, // linked to the assetclass collection
      { field: "department", header: "Department" },
      { field: "plant", header: "Plant" },
      { field: "division", header: "Division" },
    ],
  },
  liveregister: {
    label: "Active Asset Register",
    columns: [
      { field: "assetCode", header: "Asset No" },
      { field: "assetName", header: "Name" },
      { field: "assetClass", header: "Asset Class" }, // linked to the assetclass collection
      { field: "department", header: "Department" },
    ],
  },
  assetlocation: {
    label: "Asset Location Records",
    columns: [
      { field: "assetCode", header: "Asset Code" },
      { field: "user", header: "User" },
      { field: "location", header: "Location" },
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
