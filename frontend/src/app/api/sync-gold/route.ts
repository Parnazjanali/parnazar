import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { syncGoldRatesWithPb } from "@/lib/gold-sync";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function isAuthorizedSyncCaller(request: Request): Promise<{
  authorized: boolean;
  operatorName: string;
}> {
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
        return { authorized: true, operatorName: "سرویس زمان‌بندی خودکار" };
      }
    }
  }

  const auth = await verifyRequestAuth(request);
  if (auth?.isAdmin) {
    return {
      authorized: true,
      operatorName: String(
        auth.record.name || auth.record.email || "مدیر سیستم",
      ),
    };
  }

  return { authorized: false, operatorName: "" };
}

export async function GET(request: Request) {
  const authCheck = await isAuthorizedSyncCaller(request);

  if (!authCheck.authorized) {
    return NextResponse.json(
      {
        success: false,
        error:
          "دسترسی غیرمجاز. همگام‌سازی نرخ طلا فقط برای مدیر یا سرویس زمان‌بندی مجاز است.",
      },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const requestedSourceId =
    url.searchParams.get("sourceId")?.trim() || undefined;

  if (requestedSourceId && !/^[a-zA-Z0-9_-]{5,30}$/.test(requestedSourceId)) {
    return NextResponse.json(
      { success: false, error: "شناسه منبع نرخ طلا معتبر نیست." },
      { status: 400 },
    );
  }

  try {
    const adminPb = await getAdminPb();
    const syncOutcome = await syncGoldRatesWithPb(adminPb, {
      sourceId: requestedSourceId,
      operatorName: authCheck.operatorName,
    });

    return NextResponse.json({
      success: true,
      source: syncOutcome.sourceSlug,
      sourceName: syncOutcome.sourceName,
      providerType: syncOutcome.providerType,
      count: syncOutcome.results.length,
      results: syncOutcome.results,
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
        source: "active",
        error: errorMessage,
        fetchedAt: new Date().toISOString(),
      },
      { status: 502 },
    );
  }
}
