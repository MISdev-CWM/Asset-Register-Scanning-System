import { requireRole } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { getAssetRecords } from "@/lib/assetRecords";

// GET /api/assets/records?page=N[&include=history]
// One page (1,000 rows) of the Asset Records table, docs/SPEC.md 6.3.
// Response: { rows, page, totalPages, totalRows, stats }. Each row has status
// and lastScan, plus scanDates (oldest first) with include=history.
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

  const data = await getAssetRecords(Number(pageText), {
    includeHistory: include === "history",
  });
  return Response.json(data);
}
