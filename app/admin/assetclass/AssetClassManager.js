"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";

const MAX_LENGTH = 100;

const count = (n) => n.toLocaleString("en-US");
const assets = (n) => `${count(n)} ${n === 1 ? "asset" : "assets"}`;

const labelClass = "block text-sm font-medium text-slate-700 mb-1.5";
const thClass = "text-xs font-semibold text-slate-500 uppercase tracking-wider py-3";

function ErrorAlert({ children }) {
  return (
    <div
      role="alert"
      className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
    >
      {children}
    </div>
  );
}

async function send(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

// classes: [{ id, assetClass, className, assetCount }]; assetCount = SAP Asset Master assets using the class.
export default function AssetClassManager({ classes }) {
  const router = useRouter();
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState("");

  function open(next) {
    setNotice("");
    setModal(next);
  }

  function done(message) {
    setModal(null);
    setNotice(message);
    router.refresh(); // reload the list from the database
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg px-3 py-2"
        >
          {notice}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-100">
          <h3 className="text-lg font-semibold text-slate-900">Asset Classes</h3>
          <button
            type="button"
            className="btn-primary"
            onClick={() => open({ type: "add" })}
          >
            Add Class
          </button>
        </div>

        {classes.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500">
            No asset classes available.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className={`${thClass} text-left px-6`}>Asset Class</th>
                  <th className={`${thClass} text-left px-4`}>Class Name</th>
                  <th className={`${thClass} text-right px-6`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classes.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-indigo-50/20 transition-colors duration-100 ${
                      idx % 2 ? "bg-slate-50/40" : ""
                    }`}
                  >
                    <td className="px-6 py-3.5 text-sm font-semibold text-slate-900 whitespace-nowrap">
                      {item.assetClass}
                    </td>
                    <td className="px-4 py-3.5 text-sm text-slate-700">
                      {item.className}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn-secondary px-3 py-1.5 text-sm"
                          onClick={() => open({ type: "edit", item })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-danger px-3 py-1.5 text-sm"
                          onClick={() => open({ type: "delete", item })}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal?.type === "add" && (
        <ClassFormModal
          onClose={() => setModal(null)}
          onDone={(data) => done(`Asset class "${data.assetClass.assetClass}" added.`)}
        />
      )}
      {modal?.type === "edit" && (
        <ClassFormModal
          item={modal.item}
          onClose={() => setModal(null)}
          onDone={(data) =>
            done(
              `Asset class "${data.assetClass.assetClass}" updated.` +
                (data.movedAssets > 0
                  ? ` ${assets(data.movedAssets)} moved to the new code.`
                  : "")
            )
          }
        />
      )}
      {modal?.type === "delete" && (
        <DeleteClassModal
          item={modal.item}
          onClose={() => setModal(null)}
          onDone={(data) =>
            done(
              `Asset class "${modal.item.assetClass}" deleted.` +
                (data.clearedAssets > 0
                  ? ` ${assets(data.clearedAssets)} now ${data.clearedAssets === 1 ? "has" : "have"} no asset class.`
                  : "")
            )
          }
        />
      )}
    </div>
  );
}

function ClassFormModal({ item, onClose, onDone }) {
  const isEdit = Boolean(item);
  const [assetClass, setAssetClass] = useState(item?.assetClass ?? "");
  const [className, setClassName] = useState(item?.className ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const body = { assetClass, className };
      const data = isEdit
        ? await send(`/api/assetclass/${item.id}`, "PATCH", body)
        : await send("/api/assetclass", "POST", body);
      onDone(data);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit Asset Class" : "Add Asset Class"}
      onClose={onClose}
      maxWidth="max-w-lg"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="class-form"
            className="btn-primary"
            disabled={saving}
          >
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Add Class"}
          </button>
        </>
      }
    >
      <form id="class-form" onSubmit={handleSubmit} className="space-y-5">
        {error && <ErrorAlert>{error}</ErrorAlert>}

        <div>
          <label htmlFor="class-code" className={labelClass}>
            Asset Class <span className="text-red-500">*</span>
          </label>
          <input
            id="class-code"
            className="input"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={MAX_LENGTH}
            autoFocus
            value={assetClass}
            onChange={(e) => setAssetClass(e.target.value)}
          />
          {isEdit && item.assetCount > 0 && (
            <p className="text-sm text-slate-500 mt-1.5">
              Used by {assets(item.assetCount)}. Changing it moves them to the new code.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="class-name" className={labelClass}>
            Class Name <span className="text-red-500">*</span>
          </label>
          <input
            id="class-name"
            className="input"
            autoComplete="off"
            required
            maxLength={MAX_LENGTH}
            value={className}
            onChange={(e) => setClassName(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}

function DeleteClassModal({ item, onClose, onDone }) {
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setError("");
    setDeleting(true);
    try {
      onDone(await send(`/api/assetclass/${item.id}`, "DELETE"));
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  }

  return (
    <Modal
      title="Delete Asset Class"
      onClose={onClose}
      maxWidth="max-w-md"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? "Deleting..." : "Delete Class"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <p className="text-sm text-slate-700">
          Delete asset class{" "}
          <span className="font-semibold text-slate-900">{item.assetClass}</span>? This can&apos;t be undone.
        </p>
        {item.assetCount > 0 && (
          <p className="text-sm text-slate-700">
            {assets(item.assetCount)} {item.assetCount === 1 ? "uses" : "use"} this class.{" "}
            {item.assetCount === 1 ? "It" : "They"} will be left with no asset class.
          </p>
        )}
      </div>
    </Modal>
  );
}
