"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

export default function Modal({
  title,
  onClose,
  children,
  footer,
  maxWidth = "max-w-lg",
  closeDisabled = false, //true while work is running. Disables Close and Escape.
}) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape" && !closeDisabled) onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, closeDisabled]);

  // Modals only open after a click, so they never need to render on the server.
  if (typeof document === "undefined") return null;

  
  return createPortal(
    <div
      className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-slate-950/80 px-4 py-6 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`bg-white rounded-xl shadow-2xl border border-slate-200 w-full ${maxWidth} overflow-hidden flex flex-col max-h-[calc(100vh-3rem)]`}
      >
        <div className="shrink-0 px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 id="modal-title" className="text-lg font-semibold text-slate-900">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            className="btn-secondary px-3 py-1.5 text-sm"
          >
            Close
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-slate-200 px-6 py-4 flex justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
