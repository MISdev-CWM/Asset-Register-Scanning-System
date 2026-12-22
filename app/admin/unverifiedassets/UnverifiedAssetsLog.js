"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import { formatDate, formatTime } from "@/lib/format";
import {
  buildUnverifiedWorkbook,
  downloadWorkbook,
  unverifiedFileName,
} from "@/lib/exportRecords";

const thClass =
  "text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 whitespace-nowrap";
const tdClass = "px-4 py-3.5 text-sm text-slate-700 [overflow-wrap:anywhere]";

// Assets with no QR code, reported by scanners.
export default function UnverifiedAssetsLog({ reports }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(null); 
  const [notice, setNotice] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  // Exports the records shown on the page.
  async function handleExport() {
    setNotice("");
    setExportError("");
    setExporting(true);
    try {
      const ExcelJS = (await import("exceljs")).default; // loaded only when needed
      await downloadWorkbook(
        buildUnverifiedWorkbook(ExcelJS, reports),
        unverifiedFileName()
      );
    } catch {
      setExportError("Could not create the Excel file. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  function openDelete(report) {
    setNotice("");
    setDeleting(report);
  }

  function handleDeleted(report) {
    setNotice(`"${report.assetDescription}" deleted.`);
    setDeleting(null);
    router.refresh(); // reload the list from the database
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-3 py-2 [overflow-wrap:anywhere]"
        >
          {notice}
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
        >
          {exportError}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-100">
          <h3 className="text-lg font-semibold text-slate-900">Unverified Asset Records</h3>
          <button
            type="button"
            className="btn-primary px-3 py-1.5 text-sm"
            disabled={reports.length === 0 || exporting}
            onClick={handleExport}
          >
            {exporting ? "Preparing..." : "Export Excel"}
          </button>
        </div>

        {reports.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            No unverified assets have been reported.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className={`${thClass} text-left px-6`}>Asset Code</th>
                  <th className={`${thClass} text-left px-4`}>Asset Description</th>
                  <th className={`${thClass} text-left px-4`}>User</th>
                  <th className={`${thClass} text-left px-4`}>Location</th>
                  <th className={`${thClass} text-left px-4`}>Division</th>
                  <th className={`${thClass} text-left px-4`}>Date of Scan</th>
                  <th className={`${thClass} text-left px-4`}>Remarks</th>
                  <th className={`${thClass} text-right px-6`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((report, idx) => (
                  <tr
                    key={report.id}
                    className={`hover:bg-indigo-50/20 transition-colors duration-100 ${
                      idx % 2 ? "bg-slate-50/40" : ""
                    }`}
                  >
                    <td className="px-6 py-3.5 text-sm font-mono text-slate-700 min-w-[7rem] [overflow-wrap:anywhere]">
                      {report.assetCode}
                    </td>
                    <td className="px-4 py-3.5 text-sm font-semibold text-slate-900 min-w-[10rem] [overflow-wrap:anywhere]">
                      {report.assetDescription}
                    </td>
                    <td className={`${tdClass} min-w-[7rem]`}>{report.user}</td>
                    <td className={`${tdClass} min-w-[7rem]`}>{report.location}</td>
                    <td className={`${tdClass} min-w-[7rem]`}>{report.division}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="block text-sm font-semibold text-slate-900">
                        {formatDate(report.reportedAt)}
                      </span>
                      <span className="block text-xs text-slate-400 mt-0.5">
                        {formatTime(report.reportedAt)}
                      </span>
                    </td>
                    <td className={`${tdClass} min-w-[10rem] whitespace-pre-line`}>
                      {report.remarks}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        className="btn-danger px-3 py-1.5 text-sm"
                        onClick={() => openDelete(report)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleting && (
        <DeleteReportModal
          report={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}

function DeleteReportModal({ report, onClose, onDeleted }) {
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  async function handleDelete() {
    setError("");
    setWorking(true);
    try {
      const res = await fetch(`/api/unverifiedassets/${report.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      // 404: another admin already deleted it, so it only needs to leave the list.
      if (!res.ok && res.status !== 404) {
        throw new Error(data.error || "Something went wrong. Please try again.");
      }
      onDeleted(report);
    } catch (err) {
      setError(err.message);
      setWorking(false);
    }
  }

  return (
    <Modal
      title="Delete Unverified Asset"
      maxWidth="max-w-md"
      onClose={onClose}
      closeDisabled={working}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={working}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={handleDelete}
            disabled={working}
          >
            {working ? "Deleting..." : "Delete"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
          >
            {error}
          </div>
        )}
        <p className="text-sm text-slate-700 [overflow-wrap:anywhere]">
          Delete the record for{" "}
          <span className="font-semibold text-slate-900">{report.assetDescription}</span>? This
          can&apos;t be undone.
        </p>
      </div>
    </Modal>
  );
}
