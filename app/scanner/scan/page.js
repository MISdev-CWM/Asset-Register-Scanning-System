import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { HOME_BY_ROLE } from "@/lib/session";
import { getAreaAssets, getLastSubmitted } from "@/lib/scanner";
import { areaLabel } from "@/lib/area";
import ScanScreen from "./ScanScreen";

export const metadata = {
  title: "Scan Asset | CWM Asset Register",
};


export default async function ScanPage() {
  // getSession() reads cookies, so this page renders live on every request.
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "scanner") redirect(HOME_BY_ROLE[session.role]);
  if (!session.area) redirect("/scanner/division");

  const [assets, lastSubmitted] = await Promise.all([
    getAreaAssets(session.area),
    getLastSubmitted(session.area),
  ]);

  return (
    <ScanScreen
      division={areaLabel(session.area)}
      assets={assets}
      lastSubmitted={lastSubmitted}
    />
  );
}
