import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";
import { normalizeDigits, normalizeIranPhone } from "@/lib/sms-auth-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          message: "نشست شما منقضی شده است. لطفاً دوباره وارد شوید.",
        },
        { status: 401 },
      );
    }
    if (!auth.isAdmin) {
      return NextResponse.json(
        {
          success: false,
          message: "فقط مدیران سیستم مجاز به ثبت کاربر جدید هستند.",
        },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const name = String(body?.name || "").trim();
    const email = normalizeDigits(String(body?.email || ""))
      .trim()
      .toLowerCase();
    const rawPhone = String(body?.phone || "").trim();
    const phone = normalizeIranPhone(rawPhone) || normalizeDigits(rawPhone);
    const nationalId = normalizeDigits(String(body?.nationalId || "")).trim();
    const password = String(body?.password || "");
    const role = body?.role === "admin" ? "admin" : "user";

    if (!name || !email) {
      return NextResponse.json(
        { success: false, message: "نام کامل و ایمیل کاربر الزامی است." },
        { status: 400 },
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { success: false, message: "رمز عبور باید حداقل ۸ کاراکتر باشد." },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();

    const created = await adminPb.collection("users").create(
      {
        name,
        email,
        phone,
        nationalId,
        password,
        passwordConfirm: password,
        role,
        verified: true,
      },
      { requestKey: null },
    );

    void createAuditLog({
      category: "auth",
      title: `ثبت مشتری جدید: ${name}`,
      description: `پرونده کاربر «${name}» (${phone || email}) توسط مدیر ثبت شد.`,
      operator: String(auth.record.name || auth.record.email || "مدیر سیستم"),
      level: "info",
      targetId: created.id,
      targetType: "user",
    });

    return NextResponse.json({
      success: true,
      message: "مشتری جدید با موفقیت ثبت شد.",
      user: {
        id: created.id,
        name: created.name,
        email: created.email,
        phone: created.phone,
        role: created.role,
      },
    });
  } catch (error: unknown) {
    const errObj = error as {
      response?: { message?: string; data?: unknown };
      message?: string;
    };
    const msg =
      errObj?.response?.message ||
      errObj?.message ||
      "ثبت کاربر جدید با خطا مواجه شد.";
    return NextResponse.json({ success: false, message: msg }, { status: 400 });
  }
}
