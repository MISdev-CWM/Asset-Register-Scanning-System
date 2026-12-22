// Returns rows from imported excel files

import { IMPORT_KINDS, normalizeHeader } from "./columns.js";

export const CHUNK_ROWS = 2000;
export const NO_ASSETS = "No assets found in the file.";

export function isImportKind(kind) {
  return Object.hasOwn(IMPORT_KINDS, kind);
}

function fieldsFor(kind) {
  return IMPORT_KINDS[kind].columns.map((c) => c.field);
}

function cellText(value) {
  return String(value ?? "").trim();
}

function isBlankRow(cells) {
  return !cells || cells.every((value) => cellText(value) === "");
}

// A number cell is stored as plain digits.
export function numberToText(n) {
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("en-US", {
    useGrouping: false,
    maximumFractionDigits: 20,
  });
}

// A date typed as "8/9/2020" becomes "08/09/2020".
function dateText(text) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!match) return text;
  return `${match[1].padStart(2, "0")}/${match[2].padStart(2, "0")}/${match[3]}`;
}

// numberCell gives the text for a cell that holds a number, or undefined for any other cell.
export function mapTable(kind, table, numberCell) {
  const { columns } = IMPORT_KINDS[kind];

  // The header row is the first row that isn't blank.
  const headerIndex = table.findIndex((cells) => !isBlankRow(cells));
  const headerRow = headerIndex === -1 ? [] : table[headerIndex];
  const normalized = headerRow.map(normalizeHeader);

  const position = {};
  const missing = [];  // for missing headers
  for (const { field, header } of columns) {
    const i = normalized.indexOf(normalizeHeader(header));
    if (i === -1) missing.push(header);
    else position[field] = i;
  }
  if (missing.length > 0) {
    const found = headerRow
      .map((h) => cellText(h).replace(/\s+/g, " "))
      .filter(Boolean);
    return { missing, found };
  }

  const coded = [];
  const lastIndex = new Map(); // asset code -> index in coded of its last row
  let noCode = 0;

  for (let r = headerIndex + 1; r < table.length; r++) {
    const cells = table[r];
    if (isBlankRow(cells)) continue;

    const row = {};
    for (const { field } of columns) {
      const text = cellText(cells[position[field]]);
      row[field] = cellText(numberCell?.(r, position[field], field, text) ?? text);
    }
    if (row.capitalizedOn) row.capitalizedOn = dateText(row.capitalizedOn);

    if (!row.assetCode) {
      noCode++;
    } else {
      lastIndex.set(row.assetCode, coded.length);
      coded.push(row);
    }
  }

  // Keep the last row in the case of duplicated asset codes.
  const rows = coded.filter((row, i) => lastIndex.get(row.assetCode) === i);
  return { rows, noCode, duplicates: coded.length - rows.length };
}


// Excel stores a date as a number of days. Returns it as DD/MM/YYYY.
function serialToDate(XLSX, serial, date1904) {
  const date = XLSX.SSF.parse_date_code(serial, { date1904 });
  if (!date || !date.d) return numberToText(serial); // not a date
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.d)}/${pad(date.m)}/${date.y}`;
}

// XLSX is the SheetJS module
export function readWorkbook(XLSX, data, kind) {
  const workbook = XLSX.read(data, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet?.["!ref"]) return mapTable(kind, []);

  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const table = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: true, // keeps row numbers in step with the sheet
  });
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
  return mapTable(kind, table, (r, c, field, text) => {
    const cell =
      sheet[XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + c })];
    if (cell?.t !== "n") return undefined;
    if (field === "assetCode") return numberToText(cell.v);
    if (field === "capitalizedOn") return serialToDate(XLSX, cell.v, date1904);
    if (field === "companyCode" || field === "plant") {
      // Keep displayed leading zeros ("0100"), but not separators ("1,000").
      return /^\d+$/.test(text) ? text : numberToText(cell.v);
    }
    return undefined;
  });
}

// Server-side check of rows sent by the browser. 
export function checkRows(kind, rows, { maxRows, firstRow = 1 } = {}) {
  if (!Array.isArray(rows)) return { error: "Invalid request." };
  if (rows.length === 0) return { error: NO_ASSETS };
  if (maxRows && rows.length > maxRows) {
    return { error: `Too many rows in one request (maximum ${maxRows}).` };
  }

  const fields = fieldsFor(kind);
  const clean = [];
  const seen = new Set();

  for (let i = 0; i < rows.length; i++) {
    const n = firstRow + i;
    const row = rows[i];
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      return { error: `Row ${n} is invalid.` };
    }
    const extra = Object.keys(row).find((key) => !fields.includes(key));
    if (extra) return { error: `Row ${n} has an unexpected field.` };

    const out = {};
    for (const field of fields) {
      if (typeof row[field] !== "string") {
        return { error: `Row ${n} is missing ${field}.` };
      }
      out[field] = row[field].trim();
    }
    if (!out.assetCode) return { error: `Row ${n} has no asset code.` };
    if (seen.has(out.assetCode)) {
      return { error: `Asset code ${out.assetCode} appears more than once.` };
    }
    seen.add(out.assetCode);
    clean.push(out);
  }

  return { rows: clean };
}
