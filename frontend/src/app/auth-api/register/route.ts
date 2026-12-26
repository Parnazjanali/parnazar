import { NextResponse } from "next/server";
import PocketBase from "pocketbase";
import { createAuditLog } from "@/lib/audit-log";
import { getAdminPb } from "@/lib/pocketbase";
import { checkRateLimit, getClientIp } from "@/lib/rate-limiter";
import {
  escapePbFilterValue,
  findUsersByPhone,
  normalizeDigits,
  normalizeIranPhone,
} from "@/lib/sms-auth-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit(`register:ip:${ip}`, 8, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: `تعداد تلاش‌های ثبت‌نام بیش از حد مجاز بوده است. لطفاً ${ipLimit.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSec) },
        },
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const name = String(body.name || "").trim();
    const email = normalizeDigits(String(body.email || ""))
      .trim()
      .toLowerCase();
    const rawPhone = String(body.phone || "");
    const password = String(body.password || "");
    const passwordConfirm = String(body.passwordConfirm || "");

    if (name.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "نام و نام خانوادگی باید حداقل ۲ حرف باشد.",
        },
        { status: 400 },
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { success: false, message: "نشانی ایمیل واردشده معتبر نیست." },
        { status: 400 },
      );
    }

    const normalizedPhone = normalizeIranPhone(rawPhone);
    if (!normalizedPhone) {
      return NextResponse.json(
        {
          success: false,
          message:
            "شماره موبایل باید ۱۱ رقم بوده و با ۰۹ شروع شود (مثال: 09123456789).",
        },
        { status: 400 },
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { success: false, message: "رمز عبور باید حداقل ۸ کاراکتر باشد." },
        { status: 400 },
      );
    }

    if (password !== passwordConfirm) {
      return NextResponse.json(
        {
          success: false,
          message: "تکرار رمز عبور با رمز اصلی همخوانی ندارد.",
        },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();

    // بررسی فعال بودن ثبت‌نام در تنظیمات فروشگاه
    try {
      const settingsList = await adminPb.collection("settings").getList(1, 1, {
        requestKey: null,
      });
      if (settingsList.items[0]?.allowUserRegistration === false) {
        return NextResponse.json(
          {
            success: false,
            message:
              "ثبت‌نام کاربر جدید در حال حاضر توسط مدیریت غیرفعال شده است.",
          },
          { status: 403 },
        );
      }
    } catch {
      // ادامه در صورت نبود رکورد تنظیمات
    }

    // بررسی تکراری نبودن شماره موبایل
    const existingPhoneUsers = await findUsersByPhone(
      adminPb,
      normalizedPhone,
      1,
    );
    if (existingPhoneUsers.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "این شماره موبایل قبلاً ثبت‌نام کرده است. می‌توانید از بخش ورود با کد پیامکی وارد شوید.",
        },
        { status: 409 },
      );
    }

    // بررسی تکراری نبودن ایمیل
    try {
      const existingEmail = await adminPb.collection("users").getList(1, 1, {
        filter: `email = "${escapePbFilterValue(email)}"`,
        requestKey: null,
      });
      if (existingEmail.totalItems > 0) {
        return NextResponse.json(
          {
            success: false,
            message: "این نشانی ایمیل قبلاً در سامانه ثبت شده است.",
          },
          { status: 409 },
        );
      }
    } catch {
      // ignore filter lookup error
    }

    const createdUser = await adminPb.collection("users").create(
      {
        email,
        password,
        passwordConfirm,
        name,
        phone: normalizedPhone,
        role: "user",
        emailVisibility: false,
      },
      { requestKey: null },
    );

    const pbUrl = process.env.POCKETBASE_URL || "http://127.0.0.1:8090";
    const clientPb = new PocketBase(pbUrl);
    const authRes = await clientPb
      .collection("users")
      .authWithPassword(email, password);

    void createAuditLog({
      category: "auth",
      title: `ثبت‌نام کاربر جدید: ${name}`,
      description: `حساب کاربری جدید با ایمیل ${email} و موبایل ${normalizedPhone} ایجاد شد.`,
      operator: name,
      operatorId: createdUser.id,
      ipAddress: ip,
      level: "info",
      targetId: createdUser.id,
      targetType: "users",
    });

    return NextResponse.json({
      success: true,
      token: authRes.token,
      record: authRes.record,
      isAdmin: false,
    });
  } catch (error: unknown) {
    console.error("POST /auth-api/register error:", error);
    return NextResponse.json(
      {
        success: false,
        message:
          "خطا در ثبت‌نام. لطفاً اطلاعات واردشده را بررسی و مجدداً تلاش کنید.",
      },
      { status: 500 },
    );
  }
}
