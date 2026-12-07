// Export Excel for the Asset Records table, docs/SPEC.md 6.3, "Export Excel".
// Runs in the browser: fetchAllRecords reads every page of
// /api/assets/records, and buildWorkbook writes the .xlsx with exceljs
// (passed in, so the browser loads it only when needed). exceljs is used
// because the free SheetJS can't write bold text.

const TIME_ZONE = "Asia/Colombo";
const DATE_FORMAT = "dd mmm yyyy hh:mm";

export const EXPORT_KINDS = {
  latest: {
    label: "Latest scan details",
    fileName: "CWM-Asset-Register",
    includeHistory: false,
  },
  history: {
    label: "Entire scan history",
    fileName: "CWM-Asset-Register-Scan-History",
    includeHistory: true,
  },
};

// The table's columns before the date column(s), in order.
const COLUMNS = [
  { header: "STATUS", value: (row) => row.status },
  { header: "Asset Code", value: (row) => row.assetCode },
  { header: "Asset Name", value: (row) => row.assetName },
  { header: "Asset Type", value: (row) => row.assetType },
  { header: "Department", value: (row) => row.department },
  { header: "Plant", value: (row) => row.plant },
  { header: "Division", value: (row) => row.division },
];

const colomboParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function partsOf(date) {
  return Object.fromEntries(
    colomboParts.formatToParts(date).map((p) => [p.type, Number(p.value)])
  );
}

// Excel dates have no time zone, and exceljs writes a Date's UTC time. So
// this returns a Date whose UTC time is the Colombo time: a scan at 09:30 in
// Colombo shows as 09:30 in Excel.
export function toExcelDate(iso) {
  const p = partsOf(new Date(iso));
  return new Date(
    Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  );
}

// "CWM-Asset-Register-2026-12-07.xlsx", using today's date in Colombo.
export function exportFileName(kind, now = new Date()) {
  const p = partsOf(now);
  const pad = (n) => String(n).padStart(2, "0");
  return `${EXPORT_KINDS[kind].fileName}-${p.year}-${pad(p.month)}-${pad(p.day)}.xlsx`;
}

// Reads every page, one after another. fetchPage(page, includeHistory)
// returns the parsed JSON of /api/assets/records, or throws.
// onProgress(rowsSoFar, totalRows) is called after each page.
// Throws if the records change part-way (an import during the export), so a
// partial or mixed file is never made.
export async function fetchAllRecords(kind, fetchPage, onProgress) {
  const { includeHistory } = EXPORT_KINDS[kind];
  const rows = [];
  let totalRows;
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const body = await fetchPage(page, includeHistory);
    if (page === 1) ({ totalRows, totalPages } = body);
    if (
      body.page !== page ||
      body.totalRows !== totalRows ||
      body.totalPages !== totalPages
    ) {
      throw new Error(
        "The asset records changed during the export. Please try again."
      );
    }
    rows.push(...body.rows);
    onProgress?.(rows.length, totalRows);
  }
  if (rows.length !== totalRows) {
    throw new Error("The asset records changed during the export. Please try again.");
  }
  return rows;
}

// Returns an exceljs Workbook for the rows (from fetchAllRecords).
export function buildWorkbook(ExcelJS, kind, rows) {
  const { includeHistory } = EXPORT_KINDS[kind];

  // Date columns: "Date of Last Scan", or "Scan Date 1", "Scan Date 2", ...
  // up to the most scans any asset has (none if no asset has scans).
  let dateHeaders;
  let datesOf;
  if (includeHistory) {
    const maxScans = rows.reduce((n, row) => Math.max(n, row.scanDates.length), 0);
    dateHeaders = Array.from({ length: maxScans }, (_, i) => `Scan Date ${i + 1}`);
    datesOf = (row) => [...row.scanDates].sort(); // ISO strings: oldest first
  } else {
    dateHeaders = ["Date of Last Scan"];
    datesOf = (row) => [row.lastScan];
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Asset Records");
  const headers = [...COLUMNS.map((c) => c.header), ...dateHeaders];
  sheet.addRow(headers).font = { bold: true };

  // Widest text in each column, for the column widths.
  const widths = headers.map((h) => h.length);
  const dateWidth = "07 Dec 2026 09:30".length;

  for (const row of rows) {
    // Blank cells (null) for a null STATUS and missing dates. Text stays
    // text, so asset codes keep their leading zeros.
    const text = COLUMNS.map((c) => c.value(row) || null);
    const dates = datesOf(row).map((iso) => (iso ? toExcelDate(iso) : null));
    const excelRow = sheet.addRow([...text, ...dates]);

    text.forEach((value, i) => {
      if (value) widths[i] = Math.max(widths[i], value.length);
    });
    dates.forEach((date, i) => {
      if (!date) return;
      excelRow.getCell(COLUMNS.length + i + 1).numFmt = DATE_FORMAT;
      widths[COLUMNS.length + i] = Math.max(widths[COLUMNS.length + i], dateWidth);
    });
  }

  widths.forEach((width, i) => {
    sheet.getColumn(i + 1).width = Math.min(width + 2, 60);
  });
  return workbook;
}
