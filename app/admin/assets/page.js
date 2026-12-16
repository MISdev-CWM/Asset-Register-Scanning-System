import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { COLLECTIONS, importinfo } from "@/lib/collections";
import { getAssetRecords } from "@/lib/assetRecords";
import ImportCard from "./ImportCard";
import AssetRecords from "./AssetRecords";

export const metadata = {
  title: "Asset Master | CWM Asset Register",
};

const KINDS = ["assetmaster", "liveregister", "assetlocation"];

// The import cards shown on the page
const CARD_KINDS = [
  // "assetmaster", // hidden for now
  "liveregister",
  "assetlocation",
];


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
          count: counts[i],  // number of assets in the collection
          importedAt: info?.importedAt?.toISOString() ?? null, // date of import
        },
      ];
    })
  );
}

// The file imports 
export default async function AssetsPage() {
 
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/login");

  const [lastImports, records] = await Promise.all([
    loadLastImports(),
    getAssetRecords(1, { includeHistory: true }),
  ]);

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold text-slate-900">Asset Master</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {CARD_KINDS.map((kind) => (
          <ImportCard key={kind} kind={kind} lastImport={lastImports[kind]} />
        ))}
      </div>
      <AssetRecords
        initial={records}
        hasRecords={lastImports.liveregister.count > 0}
      />
    </div>
  );
}
