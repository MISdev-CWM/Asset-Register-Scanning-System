// Area: a division and location pair from the Asset Location Records.

const MAX_LENGTH = 200;

export function readArea(value) {
  if (!value || typeof value !== "object") return null;
  const { division, location } = value;
  if (typeof division !== "string" || typeof location !== "string") return null;
  const area = { division: division.trim(), location: location.trim() };
  if (!area.division && !area.location) return null;
  if (area.division.length > MAX_LENGTH || area.location.length > MAX_LENGTH) return null;
  return area;
}

// "DIVISION - LOCATION", as shown in the drop-down and on the scan page.
export function areaLabel({ division, location }) {
  return `${division} - ${location}`;
}
