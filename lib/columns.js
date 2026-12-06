// The one place the Excel column mapping lives. See docs/SPEC.md 6.3, "Importing files".
// Used by the browser (to read the file) and the import API (to check the rows).
// Every header listed here is required.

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

// Headers match case-insensitively, ignoring extra spaces:
// "  ASSET   no " matches "Asset No".
export function normalizeHeader(header) {
  return String(header ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
