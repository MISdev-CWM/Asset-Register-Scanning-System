import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import {
  FILTER_FIELDS,
  FILTER_MAX_LENGTH,
  getAssetRecords,
  SEARCH_MAX_LENGTH,
  STATUS_FILTERS,
} from "@/lib/assetRecords";

// One page has 1,000 rows of the Asset Records table.
// A page past the end returns the last page.
export async function GET(request) {
  const { error } = await requireRole("admin");
  if (error) return error;

  const params = request.nextUrl.searchParams;
  const pageText = params.get("page") ?? "1";
  if (!/^[1-9]\d{0,6}$/.test(pageText)) return jsonError("Invalid page.", 400);

  const include = params.get("include");
  if (include !== null && include !== "history") {
    return jsonError("Invalid include.", 400);
  }

 
  const code = (params.get("code") ?? "").trim();
  const name = (params.get("name") ?? "").trim();
  const q = (params.get("q") ?? "").trim(); // asset code or description
  if (
    code.length > SEARCH_MAX_LENGTH ||
    name.length > SEARCH_MAX_LENGTH ||
    q.length > SEARCH_MAX_LENGTH
  ) {
    return jsonError("Search text is too long.", 400);
  }
  const status = params.get("status") ?? "";
  if (status && !STATUS_FILTERS.includes(status)) {
    return jsonError("Invalid status.", 400);
  }
  // Returns only the assets that have remarks.
  const remarks = params.get("remarks");
  if (remarks !== null && remarks !== "1") {
    return jsonError("Invalid remarks.", 400);
  }
  // Returns only the assets marked as now inactive.
  const inactive = params.get("inactive");
  if (inactive !== null && inactive !== "1") {
    return jsonError("Invalid inactive.", 400);
  }

  // Drop-downs
  const fields = {};
  for (const field of FILTER_FIELDS) {
    const value = params.get(field);
    if (value !== null && value.length > FILTER_MAX_LENGTH) {
      return jsonError("Filter value is too long.", 400);
    }
    fields[field] = value;
  }

  const data = await getAssetRecords(Number(pageText), {
    includeHistory: include === "history",
    search: {
      code,
      name,
      q,
      status,
      remarks: remarks === "1",
      inactive: inactive === "1",
      ...fields,
    },
  });
  return Response.json(data);
}
