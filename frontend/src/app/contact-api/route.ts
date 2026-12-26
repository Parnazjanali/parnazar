import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import { checkRateLimit, getClientIp } from "@/lib/rate-limiter";
import { normalizeDigits, normalizeIranPhone } from "@/lib/sms-auth-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`contact:ip:${ip}`, 5, 10 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: `تعداد پیام‌های ارسالی بیش از حد مجاز است. لطفاً ${limit.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSec) },
        },
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const name = String(body.name || "").trim();
    const rawPhone = String(body.phone || "").trim();
    const phone =
      normalizeIranPhone(rawPhone) ||
      normalizeDigits(rawPhone).replace(/[\s-]/g, "");
    const message = String(body.message || "").trim();

    if (name.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "لطفاً نام و نام خانوادگی خود را وارد کنید.",
        },
        { status: 400 },
      );
    }

    if (!/^09\d{9}$/.test(phone)) {
      return NextResponse.json(
        {
          success: false,
          message: "شماره تماس باید ۱۱ رقم معتبر و با ۰۹ شروع شود.",
        },
        { status: 400 },
      );
    }

    if (message.length < 5) {
      return NextResponse.json(
        { success: false, message: "متن پیام باید حداقل ۵ کاراکتر باشد." },
        { status: 400 },
      );
    }

    await createAuditLog({
      logCode: "CONTACT_INQUIRY",
      category: "order",
      title: `پیام جدید از فرم تماس با ما: ${name}`,
      description: `شماره تماس: ${phone} | پیام: ${message.slice(0, 600)}`,
      operator: name,
      ipAddress: ip,
      level: "info",
      targetType: "contact",
      metadata: { name, phone, message: message.slice(0, 1000) },
    });

    return NextResponse.json({
      success: true,
      message:
        "پیام شما با موفقیت ثبت شد. همکاران ما در اسرع وقت با شما تماس خواهند گرفت.",
    });
  } catch (error) {
    console.error("POST /contact-api error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در ارسال پیام. لطفاً مجدداً تلاش کنید." },
      { status: 500 },
    );
  }
}
