import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { HOME_BY_ROLE } from "@/lib/session";
import { getDepartmentAssets, getLastSubmitted } from "@/lib/scanner";
import ScanScreen from "./ScanScreen";

export const metadata = {
  title: "Scan Asset | CWM Asset Register",
};


export default async function ScanPage() {
  // getSession() reads cookies, so this page renders live on every request.
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "scanner") redirect(HOME_BY_ROLE[session.role]);
  if (!session.department) redirect("/scanner/department");

  const [assets, lastSubmitted] = await Promise.all([
    getDepartmentAssets(session.department),
    getLastSubmitted(session.department),
  ]);

  return (
    <ScanScreen
      department={session.department}
      assets={assets}
      lastSubmitted={lastSubmitted}
    />
  );
}
