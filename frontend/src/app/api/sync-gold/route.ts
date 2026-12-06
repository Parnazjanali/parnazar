import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";
import { syncGoldRatesWithPb } from "@/lib/gold-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function isAuthorizedSyncCaller(request: Request): Promise<boolean> {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (cronSecret) {
    const headerSecret = (request.headers.get("x-cron-secret") || "").trim();
    const authHeader = (request.headers.get("authorization") || "").trim();
    const bearerSecret = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const candidate = headerSecret || bearerSecret;

    if (candidate) {
      const a = Buffer.from(candidate);
      const b = Buffer.from(cronSecret);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return true;
      }
    }
  }

  const auth = await verifyRequestAuth(request);
  return Boolean(auth && auth.isAdmin);
}

export async function GET(request: Request) {
  const source = "brsapi";

  if (!(await isAuthorizedSyncCaller(request))) {
    return NextResponse.json(
      {
        success: false,
        error: "دسترسی غیرمجاز. همگام‌سازی نرخ طلا فقط برای مدیر یا سرویس زمان‌بندی مجاز است.",
      },
      { status: 401 }
    );
  }

  try {
    const adminPb = await getAdminPb();
    const results = await syncGoldRatesWithPb(adminPb);

    return NextResponse.json({
      success: true,
      source,
      count: results.length,
      results,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error: unknown) {
    console.error("خطا در همگام‌سازی نرخ طلا:", error);
    const errorMessage =
      error instanceof Error
        ? error.message
        : "خطای ناشناخته در همگام‌سازی نرخ طلا.";

    return NextResponse.json(
      {
        success: false,
        source,
        error: errorMessage,
        fetchedAt: new Date().toISOString(),
      },
      { status: 502 }
    );
  }
}
