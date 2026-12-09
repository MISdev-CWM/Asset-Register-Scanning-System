import { NextResponse } from "next/server";
import { HOME_BY_ROLE, SESSION_COOKIE, verifySession } from "@/lib/session";


const AREA_BY_ROLE = { admin: "/admin", scanner: "/scanner" };

function inArea(pathname, area) {
  return pathname === area || pathname.startsWith(`${area}/`);
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);

  if (!session) {
    if (pathname === "/login") return NextResponse.next();
    const response = NextResponse.redirect(new URL("/login", request.url));
    if (token) response.cookies.delete(SESSION_COOKIE); // drop invalid/expired cookie
    return response;
  }

  // Gives access if your on your own role's pages.
  if (inArea(pathname, AREA_BY_ROLE[session.role])) return NextResponse.next();

  // If you're not in your roles pages, redirect to relevant home page.
  return NextResponse.redirect(new URL(HOME_BY_ROLE[session.role], request.url));
}

export const config = {
  // Everything except API routes, Next.js internals and files with an extension (e.g. /logo.svg).
  matcher: ["/((?!api/|_next/static|_next/image|.*\\..*).*)"],
};
