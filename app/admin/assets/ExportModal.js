"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import {
  EXPORT_KINDS,
  buildWorkbook,
  exportFileName,
  fetchAllRecords,
} from "@/lib/exportRecords";

// "Export Excel" modal, docs/SPEC.md 6.3. Reads every page of
// /api/assets/records in turn, then builds and downloads the .xlsx in the
// browser. If any request fails, nothing is downloaded.

const count = (n) => n.toLocaleString("en-US");

async function fetchPage(page, includeHistory) {
  const res = await fetch(
    `/api/assets/records?page=${page}${includeHistory ? "&include=history" : ""}`
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || "Something went wrong. Please try again.");
  }
  return body;
}

function download(buffer, fileName) {
  const blob = new Blob([buffer], {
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

export default function ExportModal({ onClose }) {
  const [kind, setKind] = useState("latest");
  const [progress, setProgress] = useState(""); // shown while running
  const [error, setError] = useState("");
  const running = Boolean(progress);

  async function run() {
    setError("");
    setProgress("Preparing export...");
    try {
      const rows = await fetchAllRecords(kind, fetchPage, (done, total) =>
        setProgress(`Preparing export... ${count(done)} of ${count(total)} rows`)
      );
      setProgress("Creating the file...");
      const ExcelJS = (await import("exceljs")).default; // loaded only when needed
      const buffer = await buildWorkbook(ExcelJS, kind, rows).xlsx.writeBuffer();
      download(buffer, exportFileName(kind));
      onClose();
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
      setProgress("");
    }
  }

  return (
    <Modal
      title="Export Asset Records"
      maxWidth="max-w-md"
      onClose={onClose}
      closeDisabled={running}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            disabled={running}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={running}
            onClick={run}
          >
            {running ? "Preparing..." : "Download"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset className="space-y-2" disabled={running}>
          <legend className="sr-only">Export</legend>
          {Object.entries(EXPORT_KINDS).map(([value, { label }]) => (
            <label
              key={value}
              className={`flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer transition-colors ${
                kind === value
                  ? "border-brand-500 bg-brand-50"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <input
                type="radio"
                name="export-kind"
                value={value}
                checked={kind === value}
                onChange={() => setKind(value)}
                className="h-4 w-4 accent-brand-600"
              />
              <span className="text-sm font-medium text-slate-900">{label}</span>
            </label>
          ))}
        </fieldset>

        {progress && (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-600">
            <svg className="animate-spin h-4 w-4 text-brand-500" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            {progress}
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
          >
            {error} Nothing was downloaded.
          </div>
        )}
      </div>
    </Modal>
  );
}
