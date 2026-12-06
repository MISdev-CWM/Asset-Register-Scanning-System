// Import row rules, shared by the browser (reading the file) and the import API
// (checking the rows again). See docs/SPEC.md 6.3, "Importing files".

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

// A number cell as plain digits: 123456789012, never "1.23457E+11" or
// "123,456,789,012". Excel itself keeps only 15 significant digits, so a
// longer code typed as a number is already rounded inside the file.
export function numberToText(n) {
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("en-US", {
    useGrouping: false,
    maximumFractionDigits: 20,
  });
}

// Turns the sheet (an array of rows, each an array of cell text, header row
// first) into import rows.
// codeOverride(rowIndex, columnIndex) may return the asset code's text for a
// cell (used for number cells), or undefined to use the cell text as it is.
//
// Returns { missing, found } when required headers are missing, otherwise
// { rows, noCode, duplicates }.
export function mapTable(kind, table, codeOverride) {
  const { columns } = IMPORT_KINDS[kind];

  // The header row is the first row that isn't blank.
  const headerIndex = table.findIndex((cells) => !isBlankRow(cells));
  const headerRow = headerIndex === -1 ? [] : table[headerIndex];
  const normalized = headerRow.map(normalizeHeader);

  const position = {};
  const missing = [];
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

  const rows = [];
  const seen = new Set();
  let noCode = 0;
  let duplicates = 0;

  for (let r = headerIndex + 1; r < table.length; r++) {
    const cells = table[r];
    if (isBlankRow(cells)) continue;

    const row = {};
    for (const { field } of columns) row[field] = cellText(cells[position[field]]);
    const override = codeOverride?.(r, position.assetCode);
    if (override !== undefined) row.assetCode = cellText(override);

    if (!row.assetCode) {
      noCode++;
    } else if (seen.has(row.assetCode)) {
      duplicates++; // keep the first row with this code
    } else {
      seen.add(row.assetCode);
      rows.push(row);
    }
  }

  return { rows, noCode, duplicates };
}

// Reads the first sheet of an .xlsx file (an ArrayBuffer) into import rows.
// XLSX is the SheetJS module, passed in so the browser can load it only when
// needed. Cells are read as formatted text (raw: false), so text asset codes
// keep their exact text, including leading zeros. Asset codes stored as
// numbers are written out in full instead (123456789012, not 1.23457E+11 or
// 123,456,789,012). Returns what mapTable returns.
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
  return mapTable(kind, table, (r, c) => {
    const cell =
      sheet[XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + c })];
    return cell?.t === "n" ? numberToText(cell.v) : undefined;
  });
}

// Server-side check of rows sent by the browser. Rows must have exactly the
// mapped fields, all strings, a non-empty asset code, and no repeated codes.
// firstRow is the number of the first row, for error messages in chunks.
// Returns { rows } (trimmed copies) or { error }.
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
