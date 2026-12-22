"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import Modal from "@/components/Modal";
import { formatDate } from "@/lib/format";
import ReportUnverifiedModal from "./ReportUnverifiedModal";

// The camera only exists in the browser.
const QrScanner = dynamic(() => import("./QrScanner"), {
  ssr: false,
  loading: () => (
    <div className="aspect-square w-full rounded-xl bg-slate-900 shadow-sm" />
  ),
});

const BADGE = "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold";
const FIELD_LABEL = "text-xs font-semibold text-slate-500 uppercase tracking-wider";

// After any modal closes, nothing is read for this long.
const RESUME_DELAY_MS = 3000;

// A detail in the Asset Found and Asset Location pop-ups.
function Detail({ label, value }) {
  return (
    <div>
      <dt className={FIELD_LABEL}>{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
        {/* If the value is empty, show a dash in gray */}
        {value || <span className="font-normal text-slate-400">—</span>}  
      </dd>
    </div>
  );
}

const REMARKS_MAX_LENGTH = 500; // Same limit as the API

const NO_CONNECTION = "Could not reach the server. Check your connection and try again.";

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

// Scans confirmed here are added to `confirmed`, so a row turns "Success" and the Scanned tile goes up straight away without reloading every row.
export default function ScanScreen({ division, assets, lastSubmitted }) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(() => new Set());
  const [clearedList, setClearedList] = useState(null);
  const [modal, setModal] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [inactive, setInactive] = useState(false); 
  const [confirmError, setConfirmError] = useState("");
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");
  const [clearMessage, setClearMessage] = useState("");
  const [changingDivision, setChangingDivision] = useState(false);
  const [changeDivisionError, setChangeDivisionError] = useState("");
  const clearMessageRef = useRef(null);

 
  useEffect(() => {
    if (clearMessage) {
      clearMessageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [clearMessage]);

  
  const busy = useRef(false); // busy: a code is being handled (looked up, or its modal is open).

  const readyAt = useRef(0); // Codes are ignored until this time (ms), set when a modal closes.

  const serverScans = clearedList !== assets;
  const rows = assets.map((asset) => {
    const scanned =
      (serverScans && asset.scanned) || confirmed.has(asset.assetCode);
    return scanned === asset.scanned ? asset : { ...asset, scanned };
  });
  const total = rows.length;
  const scanned = rows.filter((asset) => asset.scanned).length;

  async function handleCode(rawValue) {
    if (busy.current || Date.now() < readyAt.current) return;
    const code = rawValue.trim();
    busy.current = true;

    if (!code) {
      setModal({ kind: "notFound", code });
      return;
    }
    setLookingUp(true);
    try {
      const { ok, data } = await postJson("/api/scanner/lookup", {
        assetCode: code,
      });
      if (!ok) {
        setModal({
          kind: "error",
          message: data.error || "Could not look up the asset. Please try again.",
        });
      } else if (data.found) {
        setRemarks(data.asset.remarks); // already saved remarks, if it was scanned before
        setInactive(data.asset.inactive);
        setModal({ kind: "found", asset: data.asset });
      } else {
        setModal({ kind: "notFound", code });
      }
    } catch {
      setModal({ kind: "error", message: NO_CONNECTION });
    } finally {
      setLookingUp(false);
    }
  }

  // Close the modal and scan again after 3 seconds.
  function resume() {
    readyAt.current = Date.now() + RESUME_DELAY_MS;
    busy.current = false;
    setConfirmError("");
    setModal(null);
  }

  async function confirmAsset(asset) {
    setConfirming(true);
    setConfirmError("");
    try {
      const { ok, data } = await postJson("/api/scanner/confirm", {
        assetCode: asset.assetCode,
        remarks,
        inactive,
      });
      if (!ok) {
        setConfirmError(data.error || "Could not save the scan. Please try again.");
        return;
      }
      setConfirmed((prev) => new Set(prev).add(data.assetCode));
      setClearMessage("");
      resume();
    } catch {
      setConfirmError(NO_CONNECTION);
    } finally {
      setConfirming(false);
    }
  }

  // Pressing an asset code in the table shows where to find it.
  function openLocation(asset) {
    if (busy.current) return;
    busy.current = true;
    setModal({ kind: "location", asset });
  }

  // CLEAR opens its confirmation. Scanning is paused while it's open (busy).
  function openClear() {
    if (busy.current) return;
    busy.current = true;
    setClearError("");
    setClearMessage("");
    setModal({ kind: "clear" });
  }

  function closeClear() {
    setClearError("");
    resume();
  }

  async function confirmClear() {
    setClearing(true);
    setClearError("");
    try {
      // No body: the server takes the division from the session.
      const { ok, data } = await postJson("/api/scanner/clear", {});
      if (!ok) {
        setClearError(data.error || "Could not save the scans. Please try again.");
        return;
      }
      setConfirmed(new Set());
      setClearedList(assets);
      const saved = Number(data.saved) || 0;
      setClearMessage(
        `${saved.toLocaleString("en-US")} ${saved === 1 ? "scan" : "scans"} saved.`
      );
      resume();
      router.refresh();
    } catch {
      setClearError(NO_CONNECTION);
    } finally {
      setClearing(false);
    }
  }

  // For an asset with no QR code. Scanning is paused while the pop-up is open (busy).
  function openUnverified() {
    if (busy.current) return;
    busy.current = true;
    setClearMessage("");
    setModal({ kind: "unverified" });
  }

  // Returns an error message, or "" if the report was saved.
  async function saveUnverified(values) {
    try {
      const { ok, data } = await postJson("/api/scanner/unverified", values);
      if (!ok) return data.error || "Could not save the report. Please try again.";
    } catch {
      return NO_CONNECTION;
    }
    setClearMessage("Unverified asset reported.");
    resume();
    return "";
  }

  async function handleChangeDivision() {
    setChangingDivision(true);
    setChangeDivisionError("");
    try {
      const res = await fetch("/api/scanner/division", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setChangeDivisionError(data.error || "Could not change the division. Try again.");
        setChangingDivision(false);
        return;
      }
      router.replace(data.redirect);
      router.refresh();
    } catch {
      setChangeDivisionError(NO_CONNECTION);
      setChangingDivision(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-3 sm:py-0 sm:h-16 flex items-center justify-between gap-3">
          {/* In phones, the button sits below the division */}
          <div className="flex flex-col items-start sm:flex-row sm:items-center gap-2 min-w-0 text-sm font-medium text-slate-700">
            <div className="flex items-center gap-2 min-w-0 max-w-full">
              <span className="shrink-0">Location:</span>
              <span
                className="bg-slate-100 rounded-lg px-3 py-1.5 font-semibold text-slate-900 truncate"
                title={division}
              >
                {division}
              </span>
            </div>
            <button
              type="button"
              onClick={handleChangeDivision}
              disabled={changingDivision || clearing || confirming}
              className="btn-secondary shrink-0 px-2 py-1 text-xs"
            >
              Change Location
            </button>
          </div>
          <div className="shrink-0">
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {changeDivisionError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3"
          >
            {changeDivisionError}
          </div>
        )}

        <QrScanner paused={lookingUp || modal !== null} onCode={handleCode} />

        {clearMessage && (
          <div
            ref={clearMessageRef}
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-4 py-3"
          >
            {clearMessage}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="card">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Assets
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {total.toLocaleString("en-US")}
            </p>
          </div>
          <div className="card">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Scanned
            </p>
            <p className="text-2xl font-bold text-emerald-600 mt-0.5">
              {scanned.toLocaleString("en-US")}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {lastSubmitted && (
            <p className="text-sm text-slate-500">
              Last submitted: {formatDate(lastSubmitted)}
            </p>
          )}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {rows.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-slate-500">
                No assets for this division.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200">
                      <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider pl-6 pr-4 py-3 whitespace-nowrap">
                        Asset Code
                      </th>
                      <th className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3 whitespace-nowrap">
                        Asset Description
                      </th>
                      <th className="text-center text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3 whitespace-nowrap">
                        Scanned
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((asset, idx) => (
                      <tr
                        key={asset.id}
                        className={`hover:bg-indigo-50/20 transition-colors duration-100 ${idx % 2 ? "bg-slate-50/40" : ""}`}
                      >
                        <td className="pl-6 pr-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-mono font-semibold underline underline-offset-2 hover:bg-slate-200 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500"
                            onClick={() => openLocation(asset)}
                          >
                            {asset.assetCode}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 text-sm text-slate-700 min-w-[12rem]">
                          {asset.assetDescription}
                        </td>
                        <td className="px-4 py-3.5 text-center whitespace-nowrap">
                          {asset.scanned ? (
                            <span className={`${BADGE} bg-emerald-50 text-emerald-700`}>
                              Success
                            </span>
                          ) : (
                            <span className={`${BADGE} bg-amber-100 text-amber-700`}>
                              Pending
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          className="btn-primary w-full py-3 text-base"
          onClick={openClear}
        >
          CLEAR
        </button>

        <button
          type="button"
          className="btn-danger w-full py-3 text-base"
          onClick={openUnverified}
        >
          REPORT UNVERIFIED ASSETS
        </button>
      </main>

      {modal?.kind === "found" && (
        <Modal
          title="Asset Found"
          maxWidth="max-w-md"
          onClose={resume}
          closeDisabled={confirming}
          footer={
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={resume}
                disabled={confirming}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => confirmAsset(modal.asset)}
                disabled={confirming}
              >
                {confirming ? "Confirming..." : "Confirm Asset"}
              </button>
            </>
          }
        >
          <div className="space-y-5">
            {confirmError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
              >
                {confirmError}
              </div>
            )}
            <dl className="space-y-4">
              <div>
                <dt className={FIELD_LABEL}>Asset Code</dt>
                <dd className="mt-1.5">
                  <span className="inline-block px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-mono font-semibold [overflow-wrap:anywhere]">
                    {modal.asset.assetCode}
                  </span>
                </dd>
              </div>
              <Detail label="Asset Description" value={modal.asset.assetDescription} />
              <div className="grid grid-cols-2 gap-4">
                <Detail label="Asset Class" value={modal.asset.assetClass} />
                <Detail label="Asset Class Name" value={modal.asset.className} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Detail label="Division" value={modal.asset.division} />
                <Detail label="Location" value={modal.asset.location} />
              </div>
              <Detail label="User" value={modal.asset.user} />
            </dl>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 shrink-0 accent-brand-600"
                checked={inactive}
                onChange={(e) => setInactive(e.target.checked)}
                disabled={confirming}
              />
              Tick if the asset is now inactive
            </label>
            <div>
              <label
                htmlFor="scan-remarks"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Remarks
              </label>
              <textarea
                id="scan-remarks"
                className="input"
                rows={3}
                maxLength={REMARKS_MAX_LENGTH}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                disabled={confirming}
              />
            </div>
          </div>
        </Modal>
      )}

      {modal?.kind === "location" && (
        <Modal title="Asset Details" maxWidth="max-w-md" onClose={resume}>
          <dl className="space-y-4">
            <div>
              <dt className={FIELD_LABEL}>Asset Code</dt>
              <dd className="mt-1.5">
                <span className="inline-block px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-mono font-semibold [overflow-wrap:anywhere]">
                  {modal.asset.assetCode}
                </span>
              </dd>
            </div>
            <Detail label="Asset Description" value={modal.asset.assetDescription} />
            <div className="grid grid-cols-2 gap-4">
              <Detail label="Division" value={modal.asset.division} />
              <Detail label="Location" value={modal.asset.location} />
            </div>
            <Detail label="User" value={modal.asset.user} />
          </dl>
        </Modal>
      )}

      {modal?.kind === "unverified" && (
        <ReportUnverifiedModal onClose={resume} onSave={saveUnverified} />
      )}

      {modal?.kind === "clear" && (
        <Modal
          title="Clear Scans"
          maxWidth="max-w-md"
          onClose={closeClear}
          closeDisabled={clearing}
          footer={
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={closeClear}
                disabled={clearing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={confirmClear}
                disabled={clearing}
              >
                {clearing ? "Saving..." : "Confirm"}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            {clearError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
              >
                {clearError}
              </div>
            )}
            <p className="text-sm text-slate-700">
              Have you scanned everything? Pressing Confirm resets everything so
              make sure all assets have been scanned.
            </p>
          </div>
        </Modal>
      )}

      {(modal?.kind === "notFound" || modal?.kind === "error") && (
        <Modal
          title={modal.kind === "notFound" ? "Asset Not Found" : "Scan Failed"}
          maxWidth="max-w-md"
          onClose={resume}
          footer={
            <button type="button" className="btn-primary" onClick={resume}>
              Continue
            </button>
          }
        >
          {modal.kind === "notFound" ? (
            <div className="space-y-3">
              {modal.code && (
                <p className="text-sm text-slate-700">
                  Asset Code:{" "}
                  <span className="font-mono font-semibold text-slate-900 break-all">
                    {modal.code}
                  </span>
                </p>
              )}
              <p className="text-sm text-slate-700">
                The asset you just scanned does not exist in the system. Please
                report it as an unverified asset.
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-700">{modal.message}</p>
          )}
        </Modal>
      )}
    </div>
  );
}
