"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";


// The areas whose label contains every typed word; all of them if nothing is typed
function matchingAreas(areas, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = [];
  areas.forEach(({ label }, i) => {
    const text = label.toLowerCase();
    if (words.every((word) => text.includes(word))) matches.push(i);
  });
  return matches;
}

const optionId = (i) => `division-option-${i}`;

// areas: [{ division, location, label }], sorted by label. They're all in the browser, so typing filters them here.
export default function DivisionForm({ areas }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState(null); // index into areas, once a suggestion is picked
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0); // highlighted suggestion (index into shown)
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Once one is picked, the list shows every area again, so the pick can be changed.
  const shown = matchingAreas(areas, choice === null ? query : "");

  useEffect(() => {
    if (open && shown.length > 0) {
      document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
    }
  }, [active, open, shown.length]);

  if (areas.length === 0) {
    return (
      <p className="text-sm text-slate-500 text-center">
        No locations available.
      </p>
    );
  }

  function openList() {
    if (open) return;
    setActive(choice ?? 0);
    setOpen(true);
  }

  function pick(areaIndex) {
    setChoice(areaIndex);
    setQuery(areas[areaIndex].label);
    setOpen(false);
  }

  function handleKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openList();
        return;
      }
      if (shown.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + shown.length) % shown.length);
    } else if (e.key === "Enter" && open) {
      
      e.preventDefault();
      if (shown[active] !== undefined) pick(shown[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const area = choice === null ? null : areas[choice];
    if (!area) return;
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
          Location
        </label>
        <div className="relative">
          <input
            id="division"
            name="division"
            type="search"
            className="input bg-white"
            placeholder="Search for a location"
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls="division-options"
            aria-autocomplete="list"
            aria-activedescendant={
              open && shown.length > 0 ? optionId(active) : undefined
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setChoice(null); // typing again undoes the pick
              setActive(0);
              setOpen(true);
            }}
            onFocus={openList}
            onClick={(e) => {
              openList();
              // Selects the picked text, so typing replaces it.
              if (choice !== null) e.currentTarget.select();
            }}
            onBlur={() => setOpen(false)}
            onKeyDown={handleKeyDown}
            disabled={submitting}
          />
          {open && (
            <div
              className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden"
              
              onMouseDown={(e) => e.preventDefault()}
            >
              {shown.length === 0 ? (
                <p className="px-3 py-2.5 text-sm text-slate-500">
                  No matching divisions.
                </p>
              ) : (
                <ul
                  id="division-options"
                  role="listbox"
                  aria-label="Matching divisions"
                  className="max-h-64 overflow-y-auto py-1"
                >
                  {shown.map((areaIndex, i) => (
                    <li
                      key={areaIndex}
                      id={optionId(i)}
                      role="option"
                      aria-selected={i === active}
                      className={`px-3 py-2.5 text-sm cursor-pointer [overflow-wrap:anywhere] ${
                        i === active
                          ? "bg-brand-50 text-brand-700"
                          : "text-slate-700"
                      }`}
                      onClick={() => pick(areaIndex)}
                      onMouseEnter={() => setActive(i)}
                    >
                      {areas[areaIndex].label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      <button
        type="submit"
        className="btn-primary w-full py-3 text-base"
        disabled={choice === null || submitting}
      >
        {submitting ? "Continuing..." : "Continue"}
      </button>
    </form>
  );
}
