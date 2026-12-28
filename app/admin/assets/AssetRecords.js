"use client";

import { useRef, useState } from "react";
import Modal from "@/components/Modal";
import { formatDate, formatTime } from "@/lib/format";
import ExportModal from "./ExportModal";
import FilterSearch from "./FilterSearch";

const SEARCH_MAX_LENGTH = 100; // Same limit as the API 

// initial is page 1 from the server ({ rows, page, totalPages, totalRows, stats }). After an import, router.refresh() sends a new page 1, and the table goes back to it. 
// Other pages load from /api/assets/records.


const count = (n) => n.toLocaleString("en-US");

const STATUS_BADGE = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  INACTIVE: "bg-slate-100 text-slate-500",
};

const COLUMNS = [
  { label: "STATUS", className: "pl-6 pr-3 text-center" },
  { label: "Asset" },
  { label: "Company Code" },
  { label: "Plant" },
  { label: "Asset Class" },
  { label: "Asset Description" },
  { label: "Capitalized On" },
  { label: "Location" },
  { label: "Division" },
  { label: "User of Asset" },
  { label: "Date of Last Scan" },
  { label: "New Status" },
  { label: "Remarks" },
];

function StatTile({ label, value }) {
  return (
    <div className="card">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
        {label}
      </p>
      <p className="text-2xl font-bold text-slate-900 mt-0.5">{count(value)}</p>
    </div>
  );
}

function Status({ status }) {
  if (!status) return <span className="text-xs text-slate-400">NULL</span>;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_BADGE[status]}`}
    >
      {status}
    </span>
  );
}

const WARNING_BADGE =
  "inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-100 text-amber-700";

// Rows with a blank class get the NO CLASS badge.
function AssetClass({ row }) {
  if (!row.assetClass) return <span className={WARNING_BADGE}>NO CLASS</span>;
  return row.assetClass;
}

function DateTime({ value }) {
  return (
    <>
      <span className="block text-sm font-semibold text-slate-900">
        {formatDate(value)}
      </span>
      <span className="block text-xs text-slate-400 mt-0.5">
        {formatTime(value)}
      </span>
    </>
  );
}

function EmptyState() {
  return (
    <div className="px-6 py-12 text-center">
      <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3">
        <svg
          className="w-5 h-5 text-slate-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
        </svg>
      </div>
      <p className="text-sm text-slate-700">
        No active asset register file has been imported.
      </p>
    </div>
  );
}

function ScanDatesModal({ row, onClose }) {
  const dates = [...row.scanDates].reverse(); // stores oldest first
  return (
    <Modal title={row.assetCode} maxWidth="max-w-md" onClose={onClose}>
      <ul className="divide-y divide-slate-100">
        {dates.map((date, i) => (
          <li key={`${date}-${i}`} className="py-2.5 first:pt-0 last:pb-0">
            <DateTime value={date} />
          </li>
        ))}
      </ul>
    </Modal>
  );
}

// The drop-down filters. 
const DROPDOWN_FIELDS = ["assetClass", "companyCode", "plant", "location", "division", "user"];
const DROPDOWN_LABELS = {
  assetClass: "Asset Class",
  companyCode: "Company Code",
  plant: "Plant",
  location: "Location",
  division: "Division",
  user: "User of Asset",
};
const SEARCH_FIELDS = ["location", "division", "user"];

const NO_FILTERS = {
  code: "",
  name: "",
  q: "", // asset code or description
  status: "", // "", "ACTIVE" or "INACTIVE"
  remarks: false, // only assets with remarks
  inactive: false, // only assets marked as now inactive
  ...Object.fromEntries(DROPDOWN_FIELDS.map((field) => [field, null])),
};

function inUse(key, value) {
  return DROPDOWN_FIELDS.includes(key) ? value != null : Boolean(value);
}

// <select> values are strings: "" is All, anything else is the JSON of the value.
function FilterSelect({ field, value, options, onChange, children }) {
  const blankLabel = field === "assetClass" ? "NO CLASS" : "(Blank)";
  return (
    <div className="w-full sm:w-48">
      <label htmlFor={`filter-${field}`} className="text-xs font-semibold text-slate-600">
        {DROPDOWN_LABELS[field]}
      </label>
      <select
        id={`filter-${field}`}
        className="input mt-1"
        value={value == null ? "" : JSON.stringify(value)}
        onChange={(e) => onChange(e.target.value === "" ? null : JSON.parse(e.target.value))}
      >
        <option value="">All</option>
        {options.map((option) => (
          <option key={option} value={JSON.stringify(option)}>
            {option === "" ? blankLabel : option}
          </option>
        ))}
      </select>
      {children}
    </div>
  );
}

export default function AssetRecords({ initial, filterOptions, hasRecords }) {
  const [data, setData] = useState(initial);
  const [shownInitial, setShownInitial] = useState(initial);
  const [loading, setLoading] = useState(null); // "previous" and "next" buttons
  const [error, setError] = useState("");
  const [historyRow, setHistoryRow] = useState(null);
  const [exporting, setExporting] = useState(false); // Export modal open
  const [filters, setFilters] = useState(NO_FILTERS);
  const [lastTyped, setLastTyped] = useState("code");
  const panelRef = useRef(null);
  const requestRef = useRef(0); // ignores replies to older requests
  const searchTimer = useRef(null);

  // After an import the server sends a fresh, unsearched page 1, so the filters are emptied too.
  if (initial !== shownInitial) {
    setShownInitial(initial);
    setData(initial);
    setLoading(null);
    setError("");
    setHistoryRow(null);
    setFilters(NO_FILTERS);
  }

  async function goTo(page, which, search) {
    const request = ++requestRef.current;
    setLoading(which);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), include: "history" });
      if (search.code) params.set("code", search.code);
      if (search.name) params.set("name", search.name);
      if (search.q) params.set("q", search.q);
      if (search.status) params.set("status", search.status);
      if (search.remarks) params.set("remarks", "1");
      if (search.inactive) params.set("inactive", "1");
      for (const field of DROPDOWN_FIELDS) {
        if (search[field] != null) params.set(field, search[field]);
      }
      const res = await fetch(`/api/assets/records?${params}`);
      const body = await res.json().catch(() => ({}));
      if (request !== requestRef.current) return;
      if (!res.ok) {
        throw new Error(body.error || "Something went wrong. Please try again.");
      }
      setData(body);
      if (which !== "search") panelRef.current?.scrollIntoView({ block: "start" });
    } catch (err) {
      if (request === requestRef.current) setError(err.message);
    } finally {
      if (request === requestRef.current) setLoading(null);
    }
  }

  //Typing searches 300 ms after the admin stops typing
  // Drop-downs and checkboxes search straight away (delay 0).
  function setFilter(key, value, delay) {
    const next = { ...filters, [key]: value };
    setFilters(next);
    setLastTyped(key);
    clearTimeout(searchTimer.current);
    const search = { ...next, code: next.code.trim(), name: next.name.trim(), q: next.q.trim() };
    if (delay) {
      searchTimer.current = setTimeout(() => goTo(1, "search", search), delay);
    } else {
      goTo(1, "search", search);
    }
  }

  function clearSearch() {
    clearTimeout(searchTimer.current);
    setFilters(NO_FILTERS);
    goTo(1, "search", NO_FILTERS);
  }

  const { rows, page, totalPages, totalRows, stats } = data;
  const activeSearch = { ...NO_FILTERS, ...data.search };
  const filterKeys = Object.keys(NO_FILTERS);
  const searching = filterKeys.some((key) => inUse(key, activeSearch[key]));
  // The count goes under the filter the admin changed last, or under another one in use if that one is now empty.
  const countUnder = inUse(lastTyped, activeSearch[lastTyped])
    ? lastTyped
    : filterKeys.find((key) => inUse(key, activeSearch[key]));
  const matchCount = searching && (
    <p className="text-xs text-emerald-600 mt-1">
      {count(totalRows)} matching {totalRows === 1 ? "asset" : "assets"}
    </p>
  );
  const dropdown = (field) => {
    const props = {
      value: filters[field],
      options: filterOptions[field],
      onChange: (value) => setFilter(field, value, 0),
      children: countUnder === field && matchCount,
    };
    return SEARCH_FIELDS.includes(field) ? (
      <FilterSearch
        key={field}
        id={`filter-${field}`}
        label={DROPDOWN_LABELS[field]}
        {...props}
      />
    ) : (
      <FilterSelect key={field} field={field} {...props} />
    );
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatTile label="Total Assets" value={stats.totalAssets} />
        <StatTile label="Active Assets" value={stats.activeAssets} />
      </div>

     
      <div
        ref={panelRef}
        className="bg-white rounded-xl border border-slate-200 shadow-sm scroll-mt-24"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="text-lg font-semibold text-slate-900">Asset Records</h3>
          <button
            type="button"
            className="btn-primary px-3 py-1.5 text-sm"
            disabled={!hasRecords}
            onClick={() => setExporting(true)}
          >
            Export Excel
          </button>
        </div>

        {!hasRecords ? (
          <EmptyState />
        ) : (
          <>
            {/* Filters hidden for now
            <div className="px-6 py-4 border-b border-slate-100 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="search-code" className="text-xs font-semibold text-slate-600">
                  Asset Code
                </label>
                <input
                  id="search-code"
                  type="search"
                  className="input mt-1"
                  placeholder="Search asset code"
                  maxLength={SEARCH_MAX_LENGTH}
                  autoComplete="off"
                  value={filters.code}
                  onChange={(e) => setFilter("code", e.target.value, 300)}
                />
                {countUnder === "code" && matchCount}
              </div>
              <div>
                <label htmlFor="search-name" className="text-xs font-semibold text-slate-600">
                  Asset Description
                </label>
                <input
                  id="search-name"
                  type="search"
                  className="input mt-1"
                  placeholder="Search asset description"
                  maxLength={SEARCH_MAX_LENGTH}
                  autoComplete="off"
                  value={filters.name}
                  onChange={(e) => setFilter("name", e.target.value, 300)}
                />
                {countUnder === "name" && matchCount}
              </div>
            </div>
            </div>
            */}

            <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-start gap-x-8 gap-y-3">
              <div className="w-full sm:w-[calc(50ch+3rem)] max-w-full">
                <label htmlFor="search-text" className="text-xs font-semibold text-slate-600">
                  Asset Code or Description:
                </label>
                <input
                  id="search-text"
                  type="search"
                  className="input mt-1"
                  placeholder="Enter the asset code or description"
                  maxLength={SEARCH_MAX_LENGTH}
                  autoComplete="off"
                  value={filters.q}
                  onChange={(e) => setFilter("q", e.target.value, 300)}
                />
                {countUnder === "q" && matchCount}
              </div>
              {dropdown("assetClass")}
              <div className="w-full sm:w-48">
                <label htmlFor="filter-status" className="text-xs font-semibold text-slate-600">
                  Status
                </label>
                <select
                  id="filter-status"
                  className="input mt-1"
                  value={filters.status}
                  onChange={(e) => setFilter("status", e.target.value, 0)}
                >
                  <option value="">All</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
                {countUnder === "status" && matchCount}
              </div>
              {DROPDOWN_FIELDS.filter((field) => field !== "assetClass").map(dropdown)}
              <div className="sm:mt-8 flex flex-col sm:flex-row gap-x-8 gap-y-3">
                <div>
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-brand-600"
                      checked={filters.remarks}
                      onChange={(e) => setFilter("remarks", e.target.checked, 0)}
                    />
                    Only show assets with remarks
                  </label>
                  {countUnder === "remarks" && matchCount}
                </div>
                <div>
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-brand-600"
                      checked={filters.inactive}
                      onChange={(e) => setFilter("inactive", e.target.checked, 0)}
                    />
                    Only show assets that need to be changed to inactive
                  </label>
                  {countUnder === "inactive" && matchCount}
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary px-3 py-1.5 text-sm sm:mt-6 sm:ml-auto"
                onClick={clearSearch}
              >
                Clear filters
              </button>
            </div>

            {rows.length === 0 && searching ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm text-slate-700">No assets match your search.</p>
              </div>
            ) : (
            <div className="overflow-x-auto">
              <table className={`w-full ${loading ? "opacity-60" : ""}`}>
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200">
                    {COLUMNS.map(({ label, className = "px-3 text-left" }) => (
                      <th
                        key={label}
                        className={`${className} text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 whitespace-nowrap`}
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row, idx) => (
                    <tr
                      key={row.assetCode}
                      className={`hover:bg-indigo-50/20 transition-colors duration-100 ${idx % 2 ? "bg-slate-50/40" : ""}`}
                    >
                      <td className="pl-6 pr-3 py-3.5 text-center">
                        <Status status={row.status} />
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md text-xs font-mono font-semibold">
                          {row.assetCode}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700 whitespace-nowrap">
                        {row.companyCode}
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700 whitespace-nowrap">
                        {row.plant}
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700 whitespace-nowrap">
                        <AssetClass row={row} />
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700">
                        {row.assetDescription}
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700 whitespace-nowrap">
                        {row.capitalizedOn}
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700">
                        {row.location}
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700">
                        {row.division}
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700">
                        {row.user}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {row.lastScan ? (
                          <button
                            type="button"
                            className="text-left rounded-md hover:underline focus:outline-none focus:ring-2 focus:ring-brand-500"
                            onClick={() => setHistoryRow(row)}
                          >
                            <DateTime value={row.lastScan} />
                          </button>
                        ) : (
                          <span className="text-sm text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {row.inactive && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
                            INACTIVE
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-sm text-slate-700 min-w-[10rem] whitespace-pre-line [overflow-wrap:anywhere]">
                        {row.remarks}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-100">
              <p className="text-sm text-slate-500">
                Page {count(page)} of {count(totalPages)}
              </p>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-sm"
                  disabled={page <= 1 || Boolean(loading)}
                  onClick={() => goTo(page - 1, "previous", activeSearch)}
                >
                  {loading === "previous" ? "Loading..." : "Previous"}
                </button>
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-sm"
                  disabled={page >= totalPages || Boolean(loading)}
                  onClick={() => goTo(page + 1, "next", activeSearch)}
                >
                  {loading === "next" ? "Loading..." : "Next"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {historyRow && (
        <ScanDatesModal row={historyRow} onClose={() => setHistoryRow(null)} />
      )}
      {exporting && <ExportModal onClose={() => setExporting(false)} />}
    </div>
  );
}
