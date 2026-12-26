import { NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { checkRateLimit, getClientIp } from "@/lib/rate-limiter";
import { verifyRequestAuth } from "@/lib/server-auth";
import { validateDiscountCodeServer } from "@/lib/server-order-pricing";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, message: "ابتدا وارد حساب کاربری خود شوید." },
        { status: 401 },
      );
    }

    const ip = getClientIp(request);
    const limit = checkRateLimit(
      `discount:${ip}:${auth.record.id}`,
      15,
      60 * 1000,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: `تعداد درخواست‌ها بیش از حد مجاز است. لطفاً ${limit.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const code = typeof body?.code === "string" ? body.code : "";
    if (!code.trim()) {
      return NextResponse.json(
        { success: false, message: "لطفاً کد تخفیف را وارد کنید." },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    const result = await validateDiscountCodeServer(adminPb, code);

    if (!result.valid) {
      return NextResponse.json(
        { success: false, message: "کد تخفیف معتبر نیست یا منقضی شده است." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      discountPercent: result.discountPercent,
      code: result.code,
    });
  } catch (error) {
    console.error("Discount validate error:", error);
    return NextResponse.json(
      { success: false, message: "بررسی کد تخفیف با خطا مواجه شد." },
      { status: 500 },
    );
  }
}
