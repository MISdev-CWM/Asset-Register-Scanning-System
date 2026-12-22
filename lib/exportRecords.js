// Export Excel for the Asset Records table and the Unverified Assets page

const TIME_ZONE = "Asia/Colombo";
const DATE_FORMAT = "dd mmm yyyy hh:mm";

// Excel sheet style: coloured header and borders.
const THIN = { style: "thin", color: { argb: "FF000000" } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };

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
  { header: "Asset", value: (row) => row.assetCode },
  { header: "Company Code", value: (row) => row.companyCode },
  { header: "Plant", value: (row) => row.plant },
  { header: "Asset Class", value: (row) => row.assetClass },
  { header: "Asset Description", value: (row) => row.assetDescription },
  { header: "Capitalized On", value: (row) => row.capitalizedOn },
  { header: "Location", value: (row) => row.location },
  { header: "Division", value: (row) => row.division },
  { header: "User of Asset", value: (row) => row.user },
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

// exceljs writes the Date in the Colombo time.
export function toExcelDate(iso) {
  const p = partsOf(new Date(iso));
  return new Date(
    Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  );
}

// "CWM-Asset-Register-2026-12-07.xlsx", using today's date in Colombo.
export function exportFileName(kind, now) {
  return datedFileName(EXPORT_KINDS[kind].fileName, now);
}

function datedFileName(name, now = new Date()) {
  const p = partsOf(now);
  const pad = (n) => String(n).padStart(2, "0");
  return `${name}-${p.year}-${pad(p.month)}-${pad(p.day)}.xlsx`;
}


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
        "The asset records changed during the export. Please try again." // Throws if the records change part-way so a partial or mixed file is never made.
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

  return buildSheet(
    ExcelJS,
    "Asset Records",
    [...COLUMNS.map((c) => c.header), ...dateHeaders],
    rows.map((row) => ({ text: COLUMNS.map((c) => c.value(row)), dates: datesOf(row) }))
  );
}

// Returns an exceljs Workbook for the Unverified Assets page's reports.
export function buildUnverifiedWorkbook(ExcelJS, reports) {
  return buildSheet(
    ExcelJS,
    "Unverified Assets",
    ["Asset", "Asset Description", "Location", "Division", "User of Asset", "Date of Last Scan"],
    reports.map((report) => ({
      text: [report.assetCode, report.assetDescription, report.location, report.division, report.user],
      dates: [report.reportedAt],
    }))
  );
}

// "Unverified-Assets-2026-12-07.xlsx"
export function unverifiedFileName(now) {
  return datedFileName("Unverified-Assets", now);
}

function buildSheet(ExcelJS, sheetName, headers, rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  const headerRow = sheet.addRow(headers);
  headerRow.font = { bold: true };
  for (let col = 1; col <= headers.length; col++) {
    const cell = headerRow.getCell(col);
    cell.fill = HEADER_FILL;
    cell.border = BORDER;
  }

  // Widest text in each column, for the column widths.
  const widths = headers.map((h) => h.length);
  const dateWidth = "07 Dec 2026 09:30".length;

  for (const row of rows) {
    // Blank cells for empty text and missing dates.
    const text = row.text.map((value) => value || null);
    const dates = row.dates.map((iso) => (iso ? toExcelDate(iso) : null));
    const excelRow = sheet.addRow([...text, ...dates]);

    text.forEach((value, i) => {
      if (value) widths[i] = Math.max(widths[i], value.length);
    });
    dates.forEach((date, i) => {
      if (!date) return;
      const col = text.length + i;
      excelRow.getCell(col + 1).numFmt = DATE_FORMAT;
      widths[col] = Math.max(widths[col], dateWidth);
    });

    for (let col = 1; col <= headers.length; col++) {
      excelRow.getCell(col).border = BORDER;
    }
  }

  widths.forEach((width, i) => {
    sheet.getColumn(i + 1).width = Math.min(width + 2, 60);
  });
  return workbook;
}

// Downloads an exceljs Workbook in the browser.
export async function downloadWorkbook(workbook, fileName) {
  const blob = new Blob([await workbook.xlsx.writeBuffer()], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
