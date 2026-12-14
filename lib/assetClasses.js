// Asset class validation
// Asset Class is the unique identifier, case-sensitive 
export const MAX_LENGTH = 100;

export const ASSET_CLASS_TAKEN = "That asset class already exists.";

export function toPublicClass(doc) {
  return {
    id: doc._id.toString(),
    assetClass: doc.assetClass,
    className: doc.className,
  };
}

function validateText(value, label) {
  if (typeof value !== "string" || value.trim() === "") return `${label} is required.`;
  if (value.trim().length > MAX_LENGTH) {
    return `${label} must be ${MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

// Returns an error message
export function validateAssetClass({ assetClass, className } = {}) {
  return (
    validateText(assetClass, "Asset Class") ||
    validateText(className, "Class Name")
  );
}
