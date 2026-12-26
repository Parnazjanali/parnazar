import { type NextRequest, NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";

type UserRole = "user" | "admin";

type UpdateUserPayload = {
  name?: string;
  email?: string;
  phone?: string;
  role?: UserRole;
  nationalId?: string;
  verified?: boolean;
};

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "شناسه کاربر ارسال نشده است." },
        { status: 400 },
      );
    }

    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          message: "نشست شما منقضی شده است. لطفاً مجدداً وارد شوید.",
        },
        { status: 401 },
      );
    }

    if (!auth.isAdmin) {
      return NextResponse.json(
        { success: false, message: "دسترسی غیرمجاز. فقط مدیر مجاز است." },
        { status: 403 },
      );
    }

    let body: UpdateUserPayload;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "بدنه درخواست معتبر نیست." },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();

    // آماده‌سازی فیلدهای آپدیت
    const updateData: Record<string, unknown> = {};

    if (typeof body.name === "string") updateData.name = body.name.trim();
    if (typeof body.email === "string") {
      const email = body.email.trim();
      if (!email) {
        return NextResponse.json(
          { success: false, message: "ایمیل نمی‌تواند خالی باشد." },
          { status: 400 },
        );
      }
      updateData.email = email;
    }
    if (typeof body.phone === "string") updateData.phone = body.phone.trim();
    if (body.role !== undefined) {
      if (body.role !== "user" && body.role !== "admin") {
        return NextResponse.json(
          { success: false, message: "نقش کاربر معتبر نیست." },
          { status: 400 },
        );
      }
      updateData.role = body.role;
    }
    if (typeof body.nationalId === "string")
      updateData.nationalId = body.nationalId.trim();
    if (typeof body.verified === "boolean") updateData.verified = body.verified;

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { success: false, message: "هیچ اطلاعاتی برای ویرایش ارسال نشده است." },
        { status: 400 },
      );
    }

    let updatedUser;

    try {
      updatedUser = await adminPb.collection("users").update(id, updateData);
    } catch (error: any) {
      return NextResponse.json(
        {
          success: false,
          message:
            error?.response?.message || "ویرایش کاربر در PocketBase انجام نشد.",
          details: error?.response?.data || null,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "اطلاعات کاربر با موفقیت بروزرسانی شد.",
      user: updatedUser,
    });
  } catch (error: any) {
    console.error("Admin users API error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error?.message || "خطای نامشخص در ویرایش کاربر.",
      },
      { status: 500 },
    );
  }
}
