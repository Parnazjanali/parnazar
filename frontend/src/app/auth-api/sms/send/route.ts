import { NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { checkRateLimit, getClientIp } from "@/lib/rate-limiter";
import { sendVerificationCodeSms } from "@/lib/sms";
import {
  findUserByPhone,
  issueSmsCode,
  normalizeIranPhone,
  type SmsAuthPurpose,
} from "@/lib/sms-auth-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit(`sms-send:ip:${ip}`, 8, 10 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          retryAfterSec: ipLimit.retryAfterSec,
          message: `تعداد درخواست‌های ارسال پیامک بیش از حد مجاز است. لطفاً ${ipLimit.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSec) },
        },
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawPhone = String(body?.phone || "");
    const rawPurpose = String(body?.purpose || "login");
    const purpose: SmsAuthPurpose =
      rawPurpose === "reset_password" ? "reset_password" : "login";

    const normalizedPhone = normalizeIranPhone(rawPhone);
    if (!normalizedPhone) {
      return NextResponse.json(
        {
          success: false,
          message:
            "شماره موبایل معتبر نیست. شماره باید ۱۱ رقم و با ۰۹ شروع شود.",
        },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    const user = await findUserByPhone(adminPb, normalizedPhone);

    // جلوگیری از افشای وجود یا عدم وجود شماره موبایل در سیستم (User Enumeration)
    if (!user) {
      const missingCooldown = checkRateLimit(
        `sms-missing:${purpose}:${normalizedPhone}`,
        1,
        60 * 1000,
      );
      if (!missingCooldown.allowed) {
        return NextResponse.json(
          {
            success: false,
            retryAfterSec: missingCooldown.retryAfterSec,
            message: `کد تایید به‌تازگی ارسال شده است. لطفاً ${missingCooldown.retryAfterSec} ثانیه دیگر تلاش کنید.`,
          },
          { status: 429 },
        );
      }

      return NextResponse.json({
        success: true,
        message:
          "در صورت ثبت شماره در سامانه، کد تایید ۵ رقمی به شماره شما پیامک شد.",
        cooldownSeconds: 60,
      });
    }

    const issued = issueSmsCode(normalizedPhone, purpose);
    if (!issued.ok) {
      return NextResponse.json(
        {
          success: false,
          retryAfterSec: issued.retryAfterSec,
          message: `کد تایید به‌تازگی ارسال شده است. لطفاً ${issued.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        { status: 429 },
      );
    }

    const smsRes = await sendVerificationCodeSms({
      phone: normalizedPhone,
      code: issued.code,
      customerName: String(user.name || user.username || "کاربر گرامی"),
      purpose,
    });

    if (!smsRes.success) {
      return NextResponse.json(
        {
          success: false,
          message: smsRes.statusText || "ارسال پیامک ناموفق بود.",
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "در صورت ثبت شماره در سامانه، کد تایید ۵ رقمی به شماره شما پیامک شد.",
      cooldownSeconds: 60,
    });
  } catch (error: unknown) {
    console.error("SMS send error:", error);
    return NextResponse.json(
      { success: false, message: "خطا در ارسال پیامک کد تایید." },
      { status: 500 },
    );
  }
}
