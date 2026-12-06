import ImportCard from "./ImportCard";

export const metadata = {
  title: "Asset Master | CWM Asset Register",
};

// Asset Master page, docs/SPEC.md 6.3. Built so far: the two file imports.
// Still to come: the stat tiles, the Asset Records table and Export Excel.
// ImportCard calls router.refresh() after an import, so once this page loads
// data, it will show the new data straight away.
export default function AssetsPage() {
  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold text-slate-900">Asset Master</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ImportCard kind="assetmaster" />
        <ImportCard kind="liveregister" />
      </div>
    </div>
  );
}
