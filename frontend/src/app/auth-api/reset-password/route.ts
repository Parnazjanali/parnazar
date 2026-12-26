import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import { getAdminPb } from "@/lib/pocketbase";
import {
  findUserByPhone,
  normalizeIranPhone,
  verifySmsCode,
} from "@/lib/sms-auth-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const normalizedPhone = normalizeIranPhone(String(body?.phone || ""));
    const code = String(body?.code || "");
    const newPassword = String(body?.newPassword || "");
    const newPasswordConfirm = String(body?.newPasswordConfirm || "");

    if (!normalizedPhone) {
      return NextResponse.json(
        { success: false, message: "شماره موبایل معتبر نیست." },
        { status: 400 },
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { success: false, message: "رمز عبور جدید باید حداقل ۸ کاراکتر باشد." },
        { status: 400 },
      );
    }

    if (newPassword !== newPasswordConfirm) {
      return NextResponse.json(
        {
          success: false,
          message: "تکرار رمز عبور جدید با رمز اصلی همخوانی ندارد.",
        },
        { status: 400 },
      );
    }

    const verification = verifySmsCode(normalizedPhone, "reset_password", code);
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
        { success: false, message: "کد تایید نامعتبر یا منقضی شده است." },
        { status: 400 },
      );
    }

    await adminPb.collection("users").update(
      user.id,
      {
        password: newPassword,
        passwordConfirm: newPasswordConfirm,
      },
      { requestKey: null },
    );

    void createAuditLog({
      category: "auth",
      title: "بازیابی و تغییر رمز عبور",
      description: `کاربر با شماره ${normalizedPhone} رمز عبور خود را از طریق کد پیامکی بازیابی کرد.`,
      level: "info",
      targetId: user.id,
      targetType: "user",
    });

    return NextResponse.json({
      success: true,
      message: "رمز عبور جدید با موفقیت ثبت شد. اکنون می‌توانید وارد شوید.",
    });
  } catch (error: unknown) {
    console.error("Reset password error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "خطا در تغییر رمز عبور. لطفاً مجدداً تلاش کنید.",
      },
      { status: 500 },
    );
  }
}
