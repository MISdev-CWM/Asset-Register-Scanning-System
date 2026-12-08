"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DepartmentForm({ departments }) {
  const router = useRouter();
  const [department, setDepartment] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (departments.length === 0) {
    return (
      <p className="text-sm text-slate-500 text-center">
        No departments available. Ask an admin to import the SAP Asset Master.
      </p>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!department) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/scanner/department", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ department }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save the department. Try again.");
        setSubmitting(false);
        return;
      }
      router.replace(data.redirect);
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="department"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Department
        </label>
        <select
          id="department"
          name="department"
          className="input bg-white"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          disabled={submitting}
        >
          <option value="" disabled>
            Select a department
          </option>
          {departments.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        className="btn-primary w-full py-3 text-base"
        disabled={!department || submitting}
      >
        {submitting ? "Continuing..." : "Continue"}
      </button>
    </form>
  );
}
