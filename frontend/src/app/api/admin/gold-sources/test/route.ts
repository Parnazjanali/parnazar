import { NextResponse } from "next/server";
import {
  ensureGoldApiSourcesCollection,
  GOLD_API_SOURCES_COLLECTION,
  type GoldApiAuthType,
  type GoldApiProviderType,
  type GoldApiResponseMapping,
  type GoldApiSourceConfig,
  testGoldApiSource,
} from "@/lib/gold-sync";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const sourceId =
      typeof body.sourceId === "string" ? body.sourceId.trim() : "";

    const adminPb = await getAdminPb();
    await ensureGoldApiSourcesCollection(adminPb);

    let savedRecord: Record<string, unknown> | null = null;
    if (sourceId) {
      if (!/^[a-zA-Z0-9_-]{5,30}$/.test(sourceId)) {
        return NextResponse.json(
          { success: false, message: "شناسه منبع نامعتبر است." },
          { status: 400 },
        );
      }
      savedRecord = (await adminPb
        .collection(GOLD_API_SOURCES_COLLECTION)
        .getOne(sourceId, { requestKey: null })
        .catch(() => null)) as unknown as Record<string, unknown> | null;

      if (!savedRecord) {
        return NextResponse.json(
          { success: false, message: "منبع API مورد نظر یافت نشد." },
          { status: 404 },
        );
      }
    }

    const hasInlineOverrides = Boolean(
      body.url || body.providerType || body.authType,
    );

    const configToTest: GoldApiSourceConfig =
      savedRecord && !hasInlineOverrides
        ? {
            id: String(savedRecord.id),
            name: String(savedRecord.name || "منبع تست"),
            providerType: String(
              savedRecord.providerType || "generic_json",
            ) as GoldApiProviderType,
            url: String(savedRecord.url || ""),
            method: savedRecord.method === "POST" ? "POST" : "GET",
            authType: String(savedRecord.authType || "none") as GoldApiAuthType,
            authParamName: String(savedRecord.authParamName || ""),
            apiKey: String(savedRecord.apiKey || ""),
            headersJson:
              (savedRecord.headersJson as Record<string, string>) || {},
            responseMapping:
              (savedRecord.responseMapping as GoldApiResponseMapping) || {
                unitScale: 1,
              },
          }
        : {
            id: savedRecord ? String(savedRecord.id) : undefined,
            name: String(body.name || savedRecord?.name || "تست منبع جدید"),
            providerType: String(
              body.providerType || savedRecord?.providerType || "generic_json",
            ) as GoldApiProviderType,
            url: String(body.url || savedRecord?.url || "").trim(),
            method:
              (body.method || savedRecord?.method) === "POST" ? "POST" : "GET",
            authType: String(
              body.authType || savedRecord?.authType || "none",
            ) as GoldApiAuthType,
            authParamName: String(
              body.authParamName ?? savedRecord?.authParamName ?? "",
            ).trim(),
            apiKey:
              typeof body.apiKey === "string" && body.apiKey.trim().length > 0
                ? body.apiKey.trim()
                : body.clearApiKey === true
                  ? ""
                  : String(savedRecord?.apiKey || ""),
            headersJson:
              body.headersJson && typeof body.headersJson === "object"
                ? (body.headersJson as Record<string, string>)
                : (savedRecord?.headersJson as Record<string, string>) || {},
            responseMapping:
              body.responseMapping && typeof body.responseMapping === "object"
                ? (body.responseMapping as GoldApiResponseMapping)
                : (savedRecord?.responseMapping as GoldApiResponseMapping) || {
                    unitScale: 1,
                  },
          };

    if (!configToTest.url) {
      return NextResponse.json(
        { success: false, message: "آدرس API برای تست وارد نشده است." },
        { status: 400 },
      );
    }

    try {
      const testResult = await testGoldApiSource(configToTest);

      if (savedRecord && !hasInlineOverrides) {
        await adminPb
          .collection(GOLD_API_SOURCES_COLLECTION)
          .update(
            String(savedRecord.id),
            {
              lastTestedAt: new Date().toISOString(),
              lastStatus: "ok",
              lastSample18k: testResult.gold18kPrice || 0,
              lastError: "",
            },
            { requestKey: null },
          )
          .catch(() => {});
      }

      return NextResponse.json({
        success: true,
        sourceName: configToTest.name,
        providerType: configToTest.providerType,
        ...testResult,
      });
    } catch (testErr: unknown) {
      const msg =
        testErr instanceof Error
          ? testErr.message
          : "خطا در ارتباط با API هدف.";

      if (savedRecord && !hasInlineOverrides) {
        await adminPb
          .collection(GOLD_API_SOURCES_COLLECTION)
          .update(
            String(savedRecord.id),
            {
              lastTestedAt: new Date().toISOString(),
              lastStatus: "error",
              lastError: msg.slice(0, 500),
            },
            { requestKey: null },
          )
          .catch(() => {});
      }

      return NextResponse.json(
        {
          success: false,
          message: msg,
        },
        { status: 422 },
      );
    }
  } catch (error: unknown) {
    console.error("POST /api/admin/gold-sources/test error:", error);
    return NextResponse.json(
      { success: false, message: "خطای داخلی سرور هنگام تست API." },
      { status: 500 },
    );
  }
}
