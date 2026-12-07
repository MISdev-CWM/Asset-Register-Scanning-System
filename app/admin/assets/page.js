import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { COLLECTIONS, importinfo } from "@/lib/collections";
import ImportCard from "./ImportCard";

export const metadata = {
  title: "Asset Master | CWM Asset Register",
};

const KINDS = ["assetmaster", "liveregister"];

// For each import kind: { count, importedAt } (importedAt is an ISO string, or
// null if the file was imported before import dates were recorded, or never).
async function loadLastImports() {
  const db = await getDb();
  const infos = await (await importinfo())
    .find({ _id: { $in: KINDS } })
    .toArray();
  const counts = await Promise.all(
    KINDS.map((kind) => db.collection(COLLECTIONS[kind]).countDocuments())
  );
  return Object.fromEntries(
    KINDS.map((kind, i) => {
      const info = infos.find((doc) => doc._id === kind);
      return [
        kind,
        {
          count: counts[i],
          importedAt: info?.importedAt?.toISOString() ?? null,
        },
      ];
    })
  );
}

// Asset Master page, docs/SPEC.md 6.3. Built so far: the two file imports,
// each showing its last import.
// Still to come: the stat tiles, the Asset Records table and Export Excel.
// ImportCard calls router.refresh() after an import, so the page reloads this
// data straight away.
export default async function AssetsPage() {
  // getSession() reads cookies, so this page renders live on every request.
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/login");

  const lastImports = await loadLastImports();

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold text-slate-900">Asset Master</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {KINDS.map((kind) => (
          <ImportCard key={kind} kind={kind} lastImport={lastImports[kind]} />
        ))}
      </div>
    </div>
  );
}
