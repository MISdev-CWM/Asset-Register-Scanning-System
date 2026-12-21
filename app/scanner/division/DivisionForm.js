"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// areas: [{ division, location, label }], sorted by label
export default function DivisionForm({ areas }) {
  const router = useRouter();
  const [choice, setChoice] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (areas.length === 0) {
    return (
      <p className="text-sm text-slate-500 text-center">
        No locations available.
      </p>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const area = areas[Number(choice)];
    if (choice === "" || !area) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/scanner/division", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ division: area.division, location: area.location }),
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
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          disabled={submitting}
        >
          <option value="" disabled>
            Select a division
          </option>
          {areas.map(({ label }, i) => (
            <option key={i} value={i}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        className="btn-primary w-full py-3 text-base"
        disabled={choice === "" || submitting}
      >
        {submitting ? "Continuing..." : "Continue"}
      </button>
    </form>
  );
}
