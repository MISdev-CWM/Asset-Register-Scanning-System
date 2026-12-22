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
    assetCode: doc.assetCode ?? "", // missing on older reports
    assetDescription: doc.assetDescription,
    user: doc.user,
    location: doc.location,
    division: doc.division ?? "", // missing on older reports
    remarks: doc.remarks,
    reportedAt: doc.reportedAt.toISOString(),
  }));

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Unverified Assets</h2>
        <p className="text-sm text-slate-500 mt-1">
          All assets that have been found without a QR code are recorded here.
        </p>
      </div>
      <UnverifiedAssetsLog reports={reports} />
    </div>
  );
}
