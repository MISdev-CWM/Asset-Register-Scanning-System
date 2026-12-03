import { NextResponse } from "next/server";
import { HOME_BY_ROLE, SESSION_COOKIE, verifySession } from "@/lib/session";

// Page redirects only (Next.js 16 renamed middleware.js to proxy.js).
// This is an optimistic check on the JWT; it does not replace requireRole()
// in API routes, and API routes are excluded by the matcher below.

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

  if (inArea(pathname, AREA_BY_ROLE[session.role])) return NextResponse.next();

  // On /login, the other role's area, or anywhere else: go home.
  return NextResponse.redirect(new URL(HOME_BY_ROLE[session.role], request.url));
}

export const config = {
  // Everything except API routes, Next.js internals and files with an extension (e.g. /logo.svg).
  matcher: ["/((?!api/|_next/static|_next/image|.*\\..*).*)"],
};
