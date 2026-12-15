import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { assetclass, assetmaster } from "@/lib/collections";
import { toPublicClass } from "@/lib/assetClasses";
import AssetClassManager from "./AssetClassManager";

export const metadata = {
  title: "Asset Class Management | CWM Asset Register",
};

export default async function AssetClassPage() {
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/login");

  const col = await assetclass();
  const [list, counts] = await Promise.all([
    col.find({}).sort({ assetClass: 1 }).toArray(),
    // How many SAP Asset Master assets use each class (shown before an edit or delete changes them).
    (await assetmaster())
      .aggregate([{ $group: { _id: "$assetClass", n: { $sum: 1 } } }])
      .toArray(),
  ]);
  const countOf = new Map(counts.map((c) => [c._id, c.n]));
  const classes = list.map((doc) => ({
    ...toPublicClass(doc),
    assetCount: countOf.get(doc.assetClass) ?? 0,
  }));

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <h2 className="text-2xl font-bold text-slate-900">Asset Class Management</h2>
      <AssetClassManager classes={classes} />
    </div>
  );
}
