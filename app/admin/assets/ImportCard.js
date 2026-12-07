"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import { IMPORT_KINDS } from "@/lib/columns";
import { CHUNK_ROWS, NO_ASSETS, readWorkbook } from "@/lib/importRows";
import { formatDate, formatTime } from "@/lib/format";

// Vercel rejects request bodies over 4.5 MB, so anything over 4 MB is sent in chunks.
const MAX_BODY_BYTES = 4 * 1024 * 1024;

const count = (n) => n.toLocaleString("en-US");
const assets = (n) => `${count(n)} ${n === 1 ? "asset" : "assets"}`;
const rowsWord = (n) => `${count(n)} ${n === 1 ? "row" : "rows"}`;

async function readFile(kind, file) {
  const XLSX = await import("xlsx"); // loaded only when needed
  return readWorkbook(XLSX, await file.arrayBuffer(), kind);
}

async function post(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 413) throw new Error("The upload was too large.");
    throw new Error(data.error || "Something went wrong. Please try again.");
  }
  return data;
}

// One request if the JSON is 4 MB or less; otherwise chunks of 2,000 rows,
// sent one after another. Returns the number of rows imported.
async function upload(kind, rows, onProgress) {
  const url = `/api/import/${kind}`;
  const whole = JSON.stringify({ rows });
  if (new Blob([whole]).size <= MAX_BODY_BYTES) {
    return (await post(url, whole)).imported;
  }

  const importId = crypto.randomUUID();
  const totalChunks = Math.ceil(rows.length / CHUNK_ROWS);
  let result;
  for (let chunk = 0; chunk < totalChunks; chunk++) {
    onProgress(chunk + 1, totalChunks);
    result = await post(
      url,
      JSON.stringify({
        importId,
        chunk,
        totalChunks,
        totalRows: rows.length,
        rows: rows.slice(chunk * CHUNK_ROWS, (chunk + 1) * CHUNK_ROWS),
      })
    );
  }
  return result.imported;
}

function skippedNotes({ noCode, duplicates }) {
  const notes = [];
  if (noCode > 0) {
    notes.push(`Skipped ${rowsWord(noCode)} with no asset code.`);
  }
  if (duplicates > 0) {
    notes.push(
      `Dropped ${rowsWord(duplicates)} with a repeated asset code (the first row was kept).`
    );
  }
  return notes;
}

function Notes({ notes }) {
  if (notes.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm text-slate-500">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

// lastImport is { count, importedAt } from the page. importedAt is null when
// nothing has been imported, or the import came before dates were recorded.
// Returns the lines to show under the card's description (none if nothing
// has been imported).
function lastImportLines({ count: total, importedAt }) {
  if (!importedAt && total === 0) return [];
  const when = importedAt
    ? `${formatDate(importedAt)}, ${formatTime(importedAt)}`
    : "Date not recorded";
  return [`Last imported: ${when}`, `No. of imported assets: ${count(total)}`];
}

export default function ImportCard({ kind, lastImport }) {
  const router = useRouter();
  const { label } = IMPORT_KINDS[kind];
  const inputId = `import-${kind}`;
  const lastLines = lastImportLines(lastImport);

  const [file, setFile] = useState(null);
  const [inputKey, setInputKey] = useState(0); // changing it clears the input
  const [busy, setBusy] = useState(""); // button label while working
  const [error, setError] = useState(null); // string | { missing, found }
  const [pending, setPending] = useState(null); // parsed file awaiting confirmation
  const [done, setDone] = useState(null); // { imported, notes }

  function choose(e) {
    setFile(e.target.files?.[0] ?? null);
    setError(null);
    setDone(null);
  }

  async function read() {
    setError(null);
    setDone(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setError("Choose an .xlsx file.");
      return;
    }

    setBusy("Reading file...");
    try {
      const parsed = await readFile(kind, file);
      if (parsed.missing) setError(parsed);
      else if (parsed.rows.length === 0) setError(NO_ASSETS);
      else setPending(parsed);
    } catch {
      setError("This file couldn't be read. Make sure it's an .xlsx file.");
    } finally {
      setBusy("");
    }
  }

  async function confirm() {
    const parsed = pending;
    setPending(null);
    setBusy("Uploading...");
    try {
      const imported = await upload(kind, parsed.rows, (n, total) =>
        setBusy(`Uploading ${n} of ${total}...`)
      );
      setDone({ imported, notes: skippedNotes(parsed) });
      setFile(null);
      setInputKey((k) => k + 1);
      router.refresh(); // reload the tiles and table from the database
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="card space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-slate-900">{label}</h3>
        <p className="text-sm text-slate-500 mt-1">
          Excel file (.xlsx). Importing replaces all existing {label} records.
        </p>
        {lastLines.length > 0 && (
          <div className="text-sm font-medium text-[#1C7D6B] mt-2 space-y-0.5">
            {lastLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
      </div>

      <div>
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Import File
        </label>
        <input
          key={inputKey}
          id={inputId}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="input"
          disabled={Boolean(busy)}
          onChange={choose}
        />
      </div>

      <button
        type="button"
        className="btn-primary"
        disabled={!file || Boolean(busy)}
        onClick={read}
      >
        {busy || "Upload"}
      </button>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 space-y-1"
        >
          {typeof error === "string" ? (
            <p>{error}</p>
          ) : (
            <>
              <p>Missing headers: {error.missing.join(", ")}.</p>
              <p>
                Headers found:{" "}
                {error.found.length > 0 ? error.found.join(", ") : "none"}.
              </p>
              <p>Nothing was imported.</p>
            </>
          )}
        </div>
      )}

      {done && (
        <div className="space-y-2">
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-3 py-2"
          >
            {assets(done.imported)} imported.
          </div>
          <Notes notes={done.notes} />
        </div>
      )}

      {pending && (
        <Modal
          title={`Import ${label}`}
          maxWidth="max-w-md"
          onClose={() => setPending(null)}
          footer={
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setPending(null)}
              >
                Cancel
              </button>
              <button type="button" className="btn-primary" onClick={confirm}>
                Import
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              Import {assets(pending.rows.length)}? This replaces all existing{" "}
              {label} records.
            </p>
            <Notes notes={skippedNotes(pending)} />
          </div>
        </Modal>
      )}
    </div>
  );
}
