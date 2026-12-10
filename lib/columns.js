// Excel column mapping to database fields for imports.

export const IMPORT_KINDS = {
  assetmaster: {
    label: "SAP Asset Master",
    columns: [
      { field: "assetCode", header: "Asset No" },
      { field: "assetName", header: "Name" },
      { field: "assetType", header: "Type" },
      { field: "department", header: "Department" },
      { field: "plant", header: "Plant" },
      { field: "division", header: "Division" },
    ],
  },
  liveregister: {
    label: "Live Asset Register",
    columns: [
      { field: "assetCode", header: "Asset No" },
      { field: "assetName", header: "Name" },
      { field: "department", header: "Department" },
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
