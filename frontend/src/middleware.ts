import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { extractTokenFromCookieString, verifyPbToken } from "@/lib/server-auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // بررسی مسیرهای حساس داشبورد مدیریت با تایید رمزنگاری‌شده توکن در PocketBase
  if (pathname.startsWith("/dashboard")) {
    const rawPbAuth = request.cookies.get("pb_auth")?.value;
    const token = extractTokenFromCookieString(rawPbAuth);

    let isValidAdmin = false;

    if (token) {
      const verified = await verifyPbToken(token);
      if (verified && verified.isAdmin) {
        isValidAdmin = true;
      }
    }

    if (!isValidAdmin) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
