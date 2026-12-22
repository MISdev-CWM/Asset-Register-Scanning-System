// Excel column mapping to database fields for imports.

export const IMPORT_KINDS = {
  liveregister: {
    label: "Active Asset Register",
    columns: [
      { field: "assetCode", header: "Asset" },
      { field: "companyCode", header: "Company Code" },
      { field: "plant", header: "Plant" },
      { field: "assetClass", header: "Asset Class" }, // linked to the assetclass collection
      { field: "assetDescription", header: "Asset Description" },
      { field: "capitalizedOn", header: "Capitalized On" }, // text, DD/MM/YYYY
    ],
  },
  assetlocation: {
    label: "Asset Location Records",
    columns: [
      { field: "assetCode", header: "Asset" },
      { field: "location", header: "Location" },
      { field: "division", header: "Division" },
      { field: "user", header: "User of asset" },
      { field: "companyCode", header: "CoCd" },
      { field: "plant", header: "Plnt" },
      { field: "assetClass", header: "Class" },
      { field: "assetDescription", header: "Asset description" },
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
