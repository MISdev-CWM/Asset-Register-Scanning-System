import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { HOME_BY_ROLE } from "@/lib/session";
import { getDivisionAssets, getLastSubmitted } from "@/lib/scanner";
import ScanScreen from "./ScanScreen";

export const metadata = {
  title: "Scan Asset | CWM Asset Register",
};


export default async function ScanPage() {
  // getSession() reads cookies, so this page renders live on every request.
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "scanner") redirect(HOME_BY_ROLE[session.role]);
  if (!session.division) redirect("/scanner/division");

  const [assets, lastSubmitted] = await Promise.all([
    getDivisionAssets(session.division),
    getLastSubmitted(session.division),
  ]);

  return (
    <ScanScreen
      division={session.division}
      assets={assets}
      lastSubmitted={lastSubmitted}
    />
  );
}
