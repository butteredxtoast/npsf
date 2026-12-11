import { NextResponse } from 'next/server'
import { auth } from "@/auth"; // Import the auth helper
import type { AccessLevel } from '@/types/user';

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/admin/:path*",
  ],
};

export default auth((req) => {
  const sessionToken = req.auth;
  const requestedPath = req.nextUrl.pathname;

  // User is logged in, check access level
  const userAccessLevel = sessionToken?.user?.accessLevel as AccessLevel | null | undefined;

  if (requestedPath.startsWith("/admin") && userAccessLevel !== "admin") {
    const rootUrl = new URL("/", req.url);
    rootUrl.searchParams.set("error", "unauthorized");
    return NextResponse.redirect(rootUrl);
  }

  if (userAccessLevel !== "admin" && userAccessLevel !== "active") {
    // Redirect to / with error query param
    const rootUrl = new URL("/", req.url);
    rootUrl.searchParams.set("error", "unauthorized");
    return NextResponse.redirect(rootUrl);
  }

  return NextResponse.next();
}); 