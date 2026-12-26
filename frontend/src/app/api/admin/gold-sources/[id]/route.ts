import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import {
  ensureGoldApiSourcesCollection,
  GOLD_API_SOURCES_COLLECTION,
  type GoldApiAuthType,
  type GoldApiProviderType,
  type GoldApiResponseMapping,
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth?.isAdmin) {
      return NextResponse.json(
        { success: false, message: "دسترسی غیرمجاز." },
        { status: 401 },
      );
    }

    const { id } = await context.params;
    const sourceId = String(id || "").trim();
    if (!sourceId || !/^[a-zA-Z0-9_-]{5,30}$/.test(sourceId)) {
      return NextResponse.json(
        { success: false, message: "شناسه منبع نامعتبر است." },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    await ensureGoldApiSourcesCollection(adminPb);

    const existing = await adminPb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .getOne(sourceId, { requestKey: null })
      .catch(() => null);

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "منبع API مورد نظر یافت نشد." },
        { status: 404 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const updateData: Record<string, unknown> = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (name.length < 2) {
        return NextResponse.json(
          { success: false, message: "نام نمایشی منبع نمی‌تواند خالی باشد." },
          { status: 400 },
        );
      }
      updateData.name = name;
    }

    if (typeof body.url === "string") {
      const url = body.url.trim();
      try {
        validateExternalApiUrl(url);
      } catch (urlErr: unknown) {
        return NextResponse.json(
          {
            success: false,
            message:
              urlErr instanceof Error
                ? urlErr.message
                : "آدرس API نامعتبر است.",
          },
          { status: 400 },
        );
      }
      updateData.url = url;
    }

    if (typeof body.providerType === "string") {
      const providerType = body.providerType.trim() as GoldApiProviderType;
      if (!ALLOWED_PROVIDERS.has(providerType)) {
        return NextResponse.json(
          { success: false, message: "نوع مفسر API معتبر نیست." },
          { status: 400 },
        );
      }
      updateData.providerType = providerType;
    }

    if (body.method === "GET" || body.method === "POST") {
      updateData.method = body.method;
    }

    if (typeof body.authType === "string") {
      const authType = body.authType.trim() as GoldApiAuthType;
      if (!ALLOWED_AUTH_TYPES.has(authType)) {
        return NextResponse.json(
          { success: false, message: "نوع احراز هویت معتبر نیست." },
          { status: 400 },
        );
      }
      updateData.authType = authType;
    }

    if (typeof body.authParamName === "string") {
      updateData.authParamName = body.authParamName.trim();
    }

    if (body.clearApiKey === true) {
      updateData.apiKey = "";
    } else if (
      typeof body.apiKey === "string" &&
      body.apiKey.trim().length > 0
    ) {
      updateData.apiKey = body.apiKey.trim();
    }

    if (
      body.headersJson &&
      typeof body.headersJson === "object" &&
      !Array.isArray(body.headersJson)
    ) {
      updateData.headersJson = body.headersJson as Record<string, string>;
    }

    if (
      body.responseMapping &&
      typeof body.responseMapping === "object" &&
      !Array.isArray(body.responseMapping)
    ) {
      updateData.responseMapping =
        body.responseMapping as GoldApiResponseMapping;
    }

    if (typeof body.notes === "string") {
      updateData.notes = body.notes.trim();
    }

    if (typeof body.isEnabled === "boolean") {
      if (existing.isActive && body.isEnabled === false) {
        return NextResponse.json(
          {
            success: false,
            message:
              "منبع فعال فعلی قابل غیرفعال‌سازی نیست؛ ابتدا منبع دیگری را فعال کنید.",
          },
          { status: 400 },
        );
      }
      updateData.isEnabled = body.isEnabled;
    }

    if (Object.keys(updateData).length > 0) {
      await adminPb
        .collection(GOLD_API_SOURCES_COLLECTION)
        .update(sourceId, updateData, { requestKey: null });
    }

    const operatorName = String(
      auth.record.name || auth.record.email || "مدیر سیستم",
    );
    const wantActivate = body.isActive === true || body.action === "activate";
    const wantSync = body.syncNow === true;

    let syncResult = null;

    // اگر کاربر هم فعال‌سازی و هم دریافت فوری قیمت را درخواست کرده، ابتدا قیمت را دریافت و تایید می‌کنیم
    // تا در صورت خرابی API جدید، منبع فعال سایت خراب نشود.
    if (wantSync) {
      try {
        syncResult = await syncGoldRatesWithPb(adminPb, {
          sourceId,
          operatorName,
        });
      } catch (syncErr: unknown) {
        return NextResponse.json(
          {
            success: false,
            message:
              syncErr instanceof Error
                ? `اتصال یا خواندن قیمت از این API ناموفق بود و منبع فعال تغییر نکرد: ${syncErr.message}`
                : "دریافت قیمت از این API ناموفق بود.",
          },
          { status: 502 },
        );
      }
    }

    if (wantActivate) {
      const allSources = await adminPb
        .collection(GOLD_API_SOURCES_COLLECTION)
        .getFullList({ requestKey: null });

      for (const item of allSources) {
        if (item.id !== sourceId && item.isActive) {
          await adminPb
            .collection(GOLD_API_SOURCES_COLLECTION)
            .update(item.id, { isActive: false }, { requestKey: null });
        }
      }

      await adminPb
        .collection(GOLD_API_SOURCES_COLLECTION)
        .update(
          sourceId,
          { isActive: true, isEnabled: true },
          { requestKey: null },
        );

      void createAuditLog({
        category: "settings",
        title: `تغییر منبع فعال مظنه طلا به: ${String(updateData.name || existing.name)}`,
        description: `منبع دریافت قیمت لحظه‌ای طلا به «${String(
          updateData.name || existing.name,
        )}» تغییر یافت${wantSync ? " و نرخ‌ها بلافاصله بروزرسانی شدند." : "."}`,
        operator: operatorName,
        level: "warning",
        targetId: sourceId,
        targetType: "gold_api_sources",
      });
    }

    const updated = await adminPb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .getOne(sourceId, { requestKey: null });

    return NextResponse.json({
      success: true,
      message: wantActivate
        ? `منبع «${updated.name}» با موفقیت انتخاب${wantSync ? " و نرخ‌های سایت بروزرسانی" : ""} شد.`
        : "تنظیمات منبع API با موفقیت ذخیره شد.",
      source: serializeGoldSource(
        updated as unknown as Record<string, unknown>,
      ),
      syncResult,
    });
  } catch (error: unknown) {
    console.error("PATCH /api/admin/gold-sources/[id] error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در ویرایش یا فعال‌سازی منبع API." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth?.isAdmin) {
      return NextResponse.json(
        { success: false, message: "دسترسی غیرمجاز." },
        { status: 401 },
      );
    }

    const { id } = await context.params;
    const sourceId = String(id || "").trim();
    if (!sourceId || !/^[a-zA-Z0-9_-]{5,30}$/.test(sourceId)) {
      return NextResponse.json(
        { success: false, message: "شناسه منبع نامعتبر است." },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    await ensureGoldApiSourcesCollection(adminPb);

    const existing = await adminPb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .getOne(sourceId, { requestKey: null })
      .catch(() => null);

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "منبع API مورد نظر یافت نشد." },
        { status: 404 },
      );
    }

    if (existing.isActive) {
      return NextResponse.json(
        {
          success: false,
          message:
            "منبع فعال فعلی را نمی‌توانید حذف کنید؛ ابتدا یک API دیگر را انتخاب کنید.",
        },
        { status: 400 },
      );
    }

    await adminPb
      .collection(GOLD_API_SOURCES_COLLECTION)
      .delete(sourceId, { requestKey: null });

    const operatorName = String(
      auth.record.name || auth.record.email || "مدیر سیستم",
    );
    void createAuditLog({
      category: "settings",
      title: `حذف منبع API مظنه طلا: ${existing.name}`,
      description: `منبع «${existing.name}» از لیست APIهای نرخ طلا حذف شد.`,
      operator: operatorName,
      level: "warning",
      targetId: sourceId,
      targetType: "gold_api_sources",
    });

    return NextResponse.json({
      success: true,
      message: `منبع «${existing.name}» با موفقیت حذف شد.`,
    });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/gold-sources/[id] error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در حذف منبع API." },
      { status: 500 },
    );
  }
}
