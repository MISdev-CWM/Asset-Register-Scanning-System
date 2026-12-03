import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { HOME_BY_ROLE } from "@/lib/session";
import LogoutButton from "@/components/LogoutButton";
import AdminNav from "./AdminNav";

const ROLE_LABEL = { admin: "Admin", scanner: "Scanner" };

export default async function AdminLayout({ children }) {
  // proxy.js only checks the token; this also confirms the user still exists.
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect(HOME_BY_ROLE[session.role]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Image
              src="/logo.svg"
              alt="CWM logo"
              width={533}
              height={613}
              unoptimized
              className="h-10 w-10 object-contain drop-shadow-sm"
            />
            <span className="text-lg font-bold leading-tight tracking-tight text-slate-900 truncate">
              CWM Asset Register
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-semibold text-slate-900">
                {session.username}
              </p>
              <p className="text-xs text-slate-500">
                {ROLE_LABEL[session.role]}
              </p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="lg:flex">
        <AdminNav />
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-8">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
