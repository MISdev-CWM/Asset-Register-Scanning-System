"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DivisionForm({ divisions }) {
  const router = useRouter();
  const [division, setDivision] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (divisions.length === 0) {
    return (
      <p className="text-sm text-slate-500 text-center">
        No divisions available.
      </p>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!division) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/scanner/division", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ division }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save the division. Try again.");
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
    <form onSubmit={handleSubmit} className="space-y-5">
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
          htmlFor="division"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Division
        </label>
        <select
          id="division"
          name="division"
          className="input bg-white"
          value={division}
          onChange={(e) => setDivision(e.target.value)}
          disabled={submitting}
        >
          <option value="" disabled>
            Select a division
          </option>
          {divisions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        className="btn-primary w-full py-3 text-base"
        disabled={!division || submitting}
      >
        {submitting ? "Continuing..." : "Continue"}
      </button>
    </form>
  );
}
