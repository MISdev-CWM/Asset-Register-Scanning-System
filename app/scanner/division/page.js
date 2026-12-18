import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { HOME_BY_ROLE } from "@/lib/session";
import { getDivisions } from "@/lib/scanner";
import LogoutButton from "@/components/LogoutButton";
import DivisionForm from "./DivisionForm";

export const metadata = {
  title: "Choose Division | CWM Asset Register",
};


export default async function DivisionPage() {
  // getSession() reads cookies, so this page renders live on every request.
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "scanner") redirect(HOME_BY_ROLE[session.role]);
  if (session.division) redirect("/scanner/scan");

  const divisions = await getDivisions();

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Image
            src="/logo.svg"
            alt="CWM logo"
            width={533}
            height={613}
            priority
            unoptimized
            className="h-20 w-auto drop-shadow-lg"
          />
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
            CWM Asset Register
          </h1>
        </div>
        <div className="card">
          <DivisionForm divisions={divisions} />
        </div>
        <div className="flex justify-center">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
