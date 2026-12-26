import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import { getAdminPb } from "@/lib/pocketbase";
import {
  findUserByPhone,
  isUserAdminRecord,
  normalizeIranPhone,
  verifySmsCode,
} from "@/lib/sms-auth-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const normalizedPhone = normalizeIranPhone(String(body?.phone || ""));
    const code = String(body?.code || "");

    if (!normalizedPhone) {
      return NextResponse.json(
        { success: false, message: "شماره موبایل معتبر نیست." },
        { status: 400 },
      );
    }

    const verification = verifySmsCode(normalizedPhone, "login", code);
    if (!verification.valid) {
      return NextResponse.json(
        { success: false, message: verification.message },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    const user = await findUserByPhone(adminPb, normalizedPhone);

    if (!user) {
      return NextResponse.json(
        { success: false, message: "حساب کاربری یافت نشد." },
        { status: 404 },
      );
    }

    // صدور توکن معتبر نشست برای کاربر از طریق PocketBase
    const impClient = await adminPb
      .collection("users")
      .impersonate(user.id, 604800);
    const token = impClient.authStore.token;
    const record = (impClient.authStore.record || user) as Record<
      string,
      unknown
    >;
    const isAdmin = isUserAdminRecord(record);

    void createAuditLog({
      category: "auth",
      title: isAdmin ? "ورود مدیر با کد پیامکی" : "ورود کاربر با کد پیامکی",
      description: `کاربر با شماره موبایل ${normalizedPhone} از طریق تایید کد پیامکی وارد شد.`,
      level: "info",
      targetId: user.id,
      targetType: "user",
    });

    return NextResponse.json({
      success: true,
      token,
      record,
      isAdmin,
    });
  } catch (error: unknown) {
    console.error("SMS verify-login error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "خطا در تایید کد پیامکی و ورود به حساب کاربری.",
      },
      { status: 500 },
    );
  }
}
