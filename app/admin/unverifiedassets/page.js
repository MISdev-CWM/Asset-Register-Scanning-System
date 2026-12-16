import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { unverifiedassets } from "@/lib/collections";
import UnverifiedAssetsLog from "./UnverifiedAssetsLog";

export const metadata = {
  title: "Unverified Assets | CWM Asset Register",
};

export default async function UnverifiedAssetsPage() {
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/login");

  // Newest reports first.
  const docs = await (await unverifiedassets())
    .find({})
    .sort({ reportedAt: -1, _id: -1 })
    .toArray();
  const reports = docs.map((doc) => ({
    id: doc._id.toString(),
    assetName: doc.assetName,
    user: doc.user,
    location: doc.location,
    remarks: doc.remarks,
    reportedAt: doc.reportedAt.toISOString(),
  }));

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <h2 className="text-2xl font-bold text-slate-900">Unverified Assets</h2>
      <UnverifiedAssetsLog reports={reports} />
    </div>
  );
}
