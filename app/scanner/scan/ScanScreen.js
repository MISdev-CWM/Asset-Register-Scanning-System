"use client";

import LogoutButton from "@/components/LogoutButton";

const BADGE =
  "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold";

// The scanning page's layout, docs/SPEC.md 7.2. The QR scanner and CLEAR's
// action are still to come.
export default function ScanScreen({ department, assets, total, scanned }) {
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
        <div className="aspect-square w-full rounded-xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center gap-3 text-slate-400">
          <svg
            className="w-12 h-12"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 13.5 9.375v-4.5Z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6.75 6.75h.75v.75h-.75v-.75ZM6.75 16.5h.75v.75h-.75v-.75ZM16.5 6.75h.75v.75h-.75v-.75ZM13.5 13.5h.75v.75h-.75v-.75ZM13.5 19.5h.75v.75h-.75v-.75ZM19.5 13.5h.75v.75h-.75v-.75ZM19.5 19.5h.75v.75h-.75v-.75ZM16.5 16.5h.75v.75h-.75v-.75Z"
            />
          </svg>
          <p className="text-sm">QR scanner</p>
        </div>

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
          {assets.length === 0 ? (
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
                  {assets.map((asset, idx) => (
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

        <button
          type="button"
          className="btn-primary w-full py-3 text-base"
          disabled={scanned === 0}
        >
          CLEAR
        </button>
      </main>
    </div>
  );
}
