import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import {
  ensureGoldApiSourcesCollection,
  GOLD_API_SOURCES_COLLECTION,
  type GoldApiAuthType,
  type GoldApiProviderType,
  type GoldApiResponseMapping,
  listGoldApiSources,
  serializeGoldSource,
  syncGoldRatesWithPb,
  validateExternalApiUrl,
} from "@/lib/gold-sync";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_PROVIDERS = new Set<GoldApiProviderType>([
  "brsapi",
  "tgju",
  "navasan",
  "generic_json",
]);

const ALLOWED_AUTH_TYPES = new Set<GoldApiAuthType>([
  "none",
  "env_brs",
  "query",
  "bearer",
  "header",
]);

export async function GET(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth?.isAdmin) {
      return NextResponse.json(
        { success: false, message: "دسترسی غیرمجاز." },
        { status: 401 },
      );
    }

    const adminPb = await getAdminPb();
    const sources = await listGoldApiSources(adminPb);
    const activeSource = sources.find((s) => s.isActive) || sources[0] || null;

    return NextResponse.json({
      success: true,
      sources,
      activeSourceId: activeSource?.id || null,
    });
  } catch (error: unknown) {
    console.error("GET /api/admin/gold-sources error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در دریافت لیست APIهای مظنه طلا." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth?.isAdmin) {
      return NextResponse.json(
        { success: false, message: "دسترسی غیرمجاز." },
        { status: 401 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const name = String(body.name || "").trim();
    const rawUrl = String(body.url || "").trim();
    const providerType = String(
      body.providerType || "generic_json",
    ).trim() as GoldApiProviderType;
    const method = body.method === "POST" ? "POST" : "GET";
    const authType = String(body.authType || "none").trim() as GoldApiAuthType;
    const authParamName = String(body.authParamName || "").trim();
    const apiKey = String(body.apiKey || "").trim();
    const notes = String(body.notes || "").trim();
    const activateAfterCreate = body.isActive === true;
    const syncNow = body.syncNow === true;

    if (!name || name.length < 2) {
      return NextResponse.json(
        { success: false, message: "نام نمایشی منبع API الزامی است." },
        { status: 400 },
      );
    }

    try {
      validateExternalApiUrl(rawUrl);
    } catch (urlErr: unknown) {
      return NextResponse.json(
        {
          success: false,
          message:
            urlErr instanceof Error ? urlErr.message : "آدرس API نامعتبر است.",
        },
        { status: 400 },
      );
    }

    if (!ALLOWED_PROVIDERS.has(providerType)) {
      return NextResponse.json(
        { success: false, message: "نوع مفسر API انتخاب‌شده معتبر نیست." },
        { status: 400 },
      );
    }

    if (!ALLOWED_AUTH_TYPES.has(authType)) {
      return NextResponse.json(
        { success: false, message: "نوع احراز هویت انتخاب‌شده معتبر نیست." },
        { status: 400 },
      );
    }

    const headersJson =
      body.headersJson &&
      typeof body.headersJson === "object" &&
      !Array.isArray(body.headersJson)
        ? (body.headersJson as Record<string, string>)
        : {};

    const responseMapping =
      body.responseMapping &&
      typeof body.responseMapping === "object" &&
      !Array.isArray(body.responseMapping)
        ? (body.responseMapping as GoldApiResponseMapping)
        : { unitScale: providerType === "tgju" ? 0.1 : 1 };

    const adminPb = await getAdminPb();
    await ensureGoldApiSourcesCollection(adminPb);

    const existingList = await adminPb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .getFullList({ requestKey: null });

    const slugBase =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "custom-api";
    const slug = `${slugBase}-${Date.now().toString(36).slice(-4)}`;

    const created = await adminPb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .create(
        {
          name,
          slug,
          providerType,
          url: rawUrl,
          method,
          authType,
          authParamName,
          apiKey,
          headersJson,
          responseMapping,
          isActive: false,
          isEnabled: true,
          isBuiltin: false,
          priority: existingList.length + 1,
          lastTestedAt: body.lastSample18k ? new Date().toISOString() : "",
          lastStatus: body.lastSample18k ? "ok" : "untested",
          lastSample18k: Number(body.lastSample18k || 0),
          lastError: "",
          notes,
        },
        { requestKey: null },
      );

    const operatorName = String(
      auth.record.name || auth.record.email || "مدیر سیستم",
    );
    let syncResult = null;

    if (activateAfterCreate) {
      if (syncNow) {
        try {
          syncResult = await syncGoldRatesWithPb(adminPb, {
            sourceId: created.id,
            operatorName,
          });
        } catch (syncErr: unknown) {
          return NextResponse.json(
            {
              success: false,
              message:
                syncErr instanceof Error
                  ? `منبع ذخیره شد اما همگام‌سازی قیمت با خطا مواجه شد: ${syncErr.message}`
                  : "خطا در دریافت قیمت از منبع جدید.",
              source: serializeGoldSource(
                created as unknown as Record<string, unknown>,
              ),
            },
            { status: 502 },
          );
        }
      }

      for (const item of existingList) {
        if (item.isActive) {
          await adminPb
            .collection(GOLD_API_SOURCES_COLLECTION)
            .update(item.id, { isActive: false }, { requestKey: null });
        }
      }

      await adminPb
        .collection(GOLD_API_SOURCES_COLLECTION)
        .update(
          created.id,
          { isActive: true, isEnabled: true },
          { requestKey: null },
        );
    }

    const refreshed = await adminPb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .getOne(created.id, { requestKey: null });

    void createAuditLog({
      category: "settings",
      title: `افزودن منبع API جدید نرخ طلا: ${name}`,
      description: `منبع «${name}» با آدرس ${rawUrl} ثبت شد${
        activateAfterCreate ? " و به عنوان منبع فعال انتخاب گردید." : "."
      }`,
      operator: operatorName,
      level: "info",
      targetId: created.id,
      targetType: "gold_api_sources",
    });

    return NextResponse.json({
      success: true,
      message: activateAfterCreate
        ? "منبع جدید ثبت، فعال و روی نرخ‌های سایت اعمال شد."
        : "منبع API جدید با موفقیت به لیست اضافه شد.",
      source: serializeGoldSource(
        refreshed as unknown as Record<string, unknown>,
      ),
      syncResult,
    });
  } catch (error: unknown) {
    console.error("POST /api/admin/gold-sources error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در ثبت منبع جدید API." },
      { status: 500 },
    );
  }
}
