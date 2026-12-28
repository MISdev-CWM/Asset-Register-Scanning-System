"use client";

import { useEffect, useRef, useState } from "react";

// The options whose text contains every typed word (case ignored)
function matching(options, typed) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  return options.filter(({ label }) => {
    const text = label.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

// A filter with a search box.
export default function FilterSearch({ id, label, value, options, onChange, children }) {
  const [typed, setTyped] = useState(null); 
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0); // highlighted option
  const listRef = useRef(null);

  const choices = options.map((option) => ({ value: option, label: option || "(Blank)" }));
  const all = [{ value: null, label: "All" }, ...choices];
  const shown = typed?.trim() ? matching(choices, typed) : all;
  const chosenLabel = value == null ? "" : value || "(Blank)";
  const optionId = (i) => `${id}-option-${i}`;

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function openList() {
    if (open) return;
    setTyped(null);
    setActive(Math.max(0, all.findIndex((option) => option.value === value)));
    setOpen(true);
  }

  // Text that wasn't picked is dropped, and the box shows the chosen value again.
  function closeList() {
    setOpen(false);
    setTyped(null);
  }

  function choose(next) {
    if (next !== value) onChange(next);
  }

  function pick(option) {
    choose(option.value);
    closeList();
  }

  function handleKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openList();
      } else if (shown.length > 0) {
        const step = e.key === "ArrowDown" ? 1 : -1;
        setActive((active + step + shown.length) % shown.length);
      }
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (shown[active]) pick(shown[active]);
    } else if (e.key === "Escape") {
      e.preventDefault(); // the browser would empty the box
      closeList();
    }
  }

  return (
    <div className="w-full sm:w-[calc(42ch+3rem)] max-w-full">
      <label htmlFor={id} className="text-xs font-semibold text-slate-600">
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          type="search"
          className="input"
          placeholder="All"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-options`}
          aria-autocomplete="list"
          aria-activedescendant={open && shown.length > 0 ? optionId(active) : undefined}
          value={typed ?? chosenLabel}
          onChange={(e) => {
            const text = e.target.value;
            setTyped(text);
            setActive(0);
            setOpen(true);
            if (text === "") choose(null);
          }}
          onFocus={openList}
          onClick={(e) => {
            openList();
            // Selects the chosen value, so typing replaces it.
            if (typed === null) e.currentTarget.select();
          }}
          onBlur={closeList}
          onKeyDown={handleKeyDown}
        />
        {open && (
          <div
            className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden"
            // Keeps the focus in the box, so the list stays open while it's scrolled or clicked.
            onMouseDown={(e) => e.preventDefault()}
          >
            {shown.length === 0 && (
              <p className="px-3 py-2.5 text-sm text-slate-500">No matching options.</p>
            )}
            <ul
              ref={listRef}
              id={`${id}-options`}
              role="listbox"
              aria-label={label}
              className={shown.length === 0 ? "hidden" : "max-h-64 overflow-y-auto py-1"}
            >
              {shown.map((option, i) => (
                <li
                  key={JSON.stringify(option.value)}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  className={`px-3 py-2 text-sm cursor-pointer [overflow-wrap:anywhere] ${
                    i === active ? "bg-brand-50 text-brand-700" : "text-slate-700"
                  }`}
                  onClick={() => pick(option)}
                  onMouseEnter={() => setActive(i)}
                >
                  {option.label}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
