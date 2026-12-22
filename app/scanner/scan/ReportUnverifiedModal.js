"use client";

import { useState } from "react";
import Modal from "@/components/Modal";

// Same limits as the API
const TEXT_MAX_LENGTH = 200;
const REMARKS_MAX_LENGTH = 500;

const FIELDS = [
  { name: "assetDescription", label: "Asset Description" },
  { name: "user", label: "User" },
  { name: "location", label: "Location" },
  { name: "division", label: "Division" },
];

const LABEL = "block text-sm font-medium text-slate-700 mb-1.5";

// The form for an asset with no QR code.
export default function ReportUnverifiedModal({ onClose, onSave }) {
  const [values, setValues] = useState({
    assetCode: "",
    assetDescription: "",
    user: "",
    location: "",
    division: "",
    remarks: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function change(e) {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    const message = await onSave(values);
    if (message) {
      setError(message);
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Report Unverified Asset"
      maxWidth="max-w-md"
      onClose={onClose}
      closeDisabled={saving}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="unverified-form"
            className="btn-primary"
            disabled={saving}
          >
            {saving ? "Saving..." : "Confirm"}
          </button>
        </>
      }
    >
      <form id="unverified-form" onSubmit={handleSubmit} className="space-y-5">
        <p className="text-sm text-slate-600">
          Please fill the form with the relevant asset details if the asset does not have a QR code.
        </p>
        {error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
          >
            {error}
          </div>
        )}
        <div>
          <label htmlFor="unverified-assetCode" className={LABEL}>
            Asset Code
          </label>
          <input
            id="unverified-assetCode"
            name="assetCode"
            className="input font-mono"
            autoComplete="off"
            maxLength={TEXT_MAX_LENGTH}
            value={values.assetCode}
            onChange={change}
            disabled={saving}
          />
        </div>
        {FIELDS.map(({ name, label }) => (
          <div key={name}>
            <label htmlFor={`unverified-${name}`} className={LABEL}>
              {label} <span className="text-red-500">*</span>
            </label>
            <input
              id={`unverified-${name}`}
              name={name}
              className="input"
              autoComplete="off"
              required
              maxLength={TEXT_MAX_LENGTH}
              value={values[name]}
              onChange={change}
              disabled={saving}
            />
          </div>
        ))}
        <div>
          <label htmlFor="unverified-remarks" className={LABEL}>
            Remarks
          </label>
          <textarea
            id="unverified-remarks"
            name="remarks"
            className="input"
            rows={3}
            maxLength={REMARKS_MAX_LENGTH}
            value={values.remarks}
            onChange={change}
            disabled={saving}
          />
        </div>
      </form>
    </Modal>
  );
}
