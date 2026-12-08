"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import Modal from "@/components/Modal";

// The camera only exists in the browser, so the scanner isn't server-rendered.
const QrScanner = dynamic(() => import("./QrScanner"), {
  ssr: false,
  loading: () => (
    <div className="aspect-square w-full rounded-xl bg-slate-900 shadow-sm" />
  ),
});

const BADGE =
  "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold";
const FIELD_LABEL =
  "text-xs font-semibold text-slate-500 uppercase tracking-wider";

// The same code read again within this time is ignored (docs/SPEC.md 7.3).
const REPEAT_MS = 3000;

const NO_CONNECTION =
  "Could not reach the server. Check your connection and try again.";

async function postJson(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

// The scanning page, docs/SPEC.md 7.2, 7.3 and 7.4.
// assets: this department's liveregister rows from the server. Scans confirmed
// here are added to `confirmed`, so a row turns "Success" and the Scanned tile
// goes up straight away without reloading every row.
export default function ScanScreen({ department, assets }) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState(() => new Set());
  // After CLEAR: the assets list that was on screen then. While it's still
  // the current list, its "scanned" values are out of date and are ignored,
  // so every row shows Pending until router.refresh() brings a new list.
  const [clearedList, setClearedList] = useState(null);
  // null, or { kind: "found", asset } | { kind: "notFound" }
  // | { kind: "error", message } | { kind: "clear" }
  const [modal, setModal] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");
  const [clearMessage, setClearMessage] = useState("");

  // busy: a code is being handled (looked up, or its modal is open). A ref,
  // so a second read in the same moment is ignored before React re-renders.
  const busy = useRef(false);
  // The last code read, and when; or when scanning resumed after it.
  const lastRead = useRef({ code: null, at: 0 });

  const serverScans = clearedList !== assets;
  const rows = assets.map((asset) => {
    const scanned =
      (serverScans && asset.scanned) || confirmed.has(asset.assetCode);
    return scanned === asset.scanned ? asset : { ...asset, scanned };
  });
  const total = rows.length;
  const scanned = rows.filter((asset) => asset.scanned).length;

  async function handleCode(rawValue) {
    if (busy.current) return;
    const code = rawValue.trim();
    const now = Date.now();
    if (code === lastRead.current.code && now - lastRead.current.at < REPEAT_MS) {
      return;
    }
    lastRead.current = { code, at: now };
    busy.current = true;

    if (!code) {
      setModal({ kind: "notFound" });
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
        setModal({ kind: "found", asset: data.asset });
      } else {
        setModal({ kind: "notFound" });
      }
    } catch {
      setModal({ kind: "error", message: NO_CONNECTION });
    } finally {
      setLookingUp(false);
    }
  }

  // Close the modal and scan again. The 3-second window for the same code
  // starts again now, so a QR code still in front of the camera doesn't
  // reopen the modal straight away.
  function resume() {
    lastRead.current = { ...lastRead.current, at: Date.now() };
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

  // CLEAR opens its confirmation. Scanning is paused while it's open (busy),
  // and a click while a code is being looked up is ignored.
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
      // No body: the server takes the department from the session.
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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 text-sm font-medium text-slate-700">
            <span className="shrink-0">Department:</span>
            <span
              className="bg-slate-100 rounded-lg px-3 py-1.5 font-semibold text-slate-900 truncate"
              title={department}
            >
              {department}
            </span>
          </div>
          <div className="shrink-0">
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <QrScanner paused={lookingUp || modal !== null} onCode={handleCode} />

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

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {rows.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              No assets for this department.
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
                      Asset Name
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
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-mono font-semibold">
                          {asset.assetCode}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-slate-700 min-w-[12rem]">
                        {asset.assetName}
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

        {clearMessage && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-4 py-3"
          >
            {clearMessage}
          </div>
        )}

        {/* Always enabled, even with nothing scanned (overrides docs/SPEC.md 7.4; see CLAUDE.md). */}
        <button
          type="button"
          className="btn-primary w-full py-3 text-base"
          onClick={openClear}
        >
          CLEAR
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
              <div>
                <dt className={FIELD_LABEL}>Asset Name</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                  {modal.asset.assetName}
                </dd>
              </div>
              <div>
                <dt className={FIELD_LABEL}>Department</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                  {modal.asset.department}
                </dd>
              </div>
            </dl>
          </div>
        </Modal>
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
          <p className="text-sm text-slate-700">
            {modal.kind === "notFound"
              ? "No asset found. Please try again"
              : modal.message}
          </p>
        </Modal>
      )}
    </div>
  );
}
