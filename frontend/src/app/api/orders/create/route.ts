import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAuditLog } from "@/lib/audit-log";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";
import {
  type CheckoutCartInputItem,
  calculateServerOrderTotals,
  verifyOrderStockAvailable,
} from "@/lib/server-order-pricing";
import { normalizeDigits, normalizeIranPhone } from "@/lib/sms-auth-store";
import { isValidIranNationalId } from "@/lib/utils";
import { resolveZarinpalConfig } from "@/lib/zarinpal";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          message: "جلسه کاربری شما نامعتبر یا منقضی شده است. لطفاً وارد شوید.",
        },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawItems = Array.isArray(body?.items)
      ? (body.items as CheckoutCartInputItem[])
      : [];
    const shipping = (body?.shippingInfo || {}) as Record<string, unknown>;
    const discountCode =
      typeof body?.discountCode === "string" ? body.discountCode : "";

    const shippingFullName = String(shipping.fullName || "").trim();
    const rawShippingPhone = String(shipping.phone || "").trim();
    const shippingPhone =
      normalizeIranPhone(rawShippingPhone) ||
      normalizeDigits(rawShippingPhone).replace(/[\s-]/g, "");
    const shippingProvince = String(shipping.province || "").trim();
    const shippingCity = String(shipping.city || "").trim();
    const shippingAddressText = String(shipping.address || "").trim();
    const shippingPostalCode = normalizeDigits(
      String(shipping.postalCode || ""),
    )
      .replace(/\s/g, "")
      .trim();
    const shippingNationalId = normalizeDigits(
      String(shipping.nationalId || ""),
    )
      .replace(/\s/g, "")
      .trim();
    const shippingAddressId =
      typeof shipping.id === "string" ? shipping.id.trim() : "";

    if (shippingFullName.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "نام و نام خانوادگی گیرنده باید معتبر باشد.",
        },
        { status: 400 },
      );
    }

    if (!/^09\d{9}$/.test(shippingPhone) || shippingPhone === "09120000000") {
      return NextResponse.json(
        {
          success: false,
          message: "شماره تماس معتبر ۱۱ رقمی برای گیرنده الزامی است.",
        },
        { status: 400 },
      );
    }

    if (!shippingNationalId || !isValidIranNationalId(shippingNationalId)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "کد ملی واردشده معتبر نیست. لطفاً کد ملی ۱۰ رقمی صحیح را برای صدور فاکتور رسمی وارد کنید.",
        },
        { status: 400 },
      );
    }

    if (
      !shippingPostalCode ||
      !/^\d{10}$/.test(shippingPostalCode) ||
      shippingPostalCode === "1234567890"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "کد پستی ۱۰ رقمی معتبر برای ارسال بیمه‌شده الزامی است.",
        },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    const userId = String(auth.record.id || "");

    // پیش از ثبت سفارش، فعال بودن و تنظیمات درگاه پرداخت را بررسی کن تا سفارش سرگردان ساخته نشود
    if (body?.paymentMethod !== "offline") {
      try {
        await resolveZarinpalConfig(adminPb);
      } catch (gwErr) {
        const gwMsg =
          gwErr instanceof Error && gwErr.message
            ? gwErr.message
            : "درگاه پرداخت آنلاین در حال حاضر در دسترس نیست.";
        return NextResponse.json(
          { success: false, message: gwMsg },
          { status: 503 },
        );
      }
    }

    let resolvedAddressId = "";
    let resolvedProvince = shippingProvince;

    if (shippingAddressId && /^[a-zA-Z0-9_-]{15}$/.test(shippingAddressId)) {
      try {
        const addr = await adminPb
          .collection("addresses")
          .getOne(shippingAddressId, { requestKey: null });
        if (
          addr &&
          String(addr.user) === userId &&
          String(addr.address || "").trim().length >= 5
        ) {
          resolvedAddressId = shippingAddressId;
          resolvedProvince =
            resolvedProvince || String(addr.province || "").trim();
        }
      } catch {
        // Fallback to direct shipping fields below
      }
    }

    if (!resolvedAddressId) {
      if (
        !shippingProvince ||
        !shippingCity ||
        shippingAddressText.length < 5 ||
        shippingAddressText === "ثبت نشده در پروفایل"
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "لطفاً استان، شهر و نشانی کامل پستی را پیش از ثبت سفارش وارد کنید.",
          },
          { status: 400 },
        );
      }
    }

    const calculated = await calculateServerOrderTotals(
      adminPb,
      rawItems,
      discountCode,
    );

    const stockCheck = await verifyOrderStockAvailable(
      adminPb,
      calculated.items as unknown as Record<string, unknown>[],
    );
    if (!stockCheck.ok) {
      return NextResponse.json(
        { success: false, message: stockCheck.message },
        { status: 409 },
      );
    }

    const orderNumber = `SRV-${crypto.randomInt(100000, 999999)}`;

    const orderPayload: Record<string, unknown> = {
      user: userId,
      orderNumber,
      status: "pending",
      paymentStatus: "unpaid",
      totalAmount: calculated.totalAmount,
      shippingFullName,
      shippingPhone,
      shippingProvince: resolvedProvince || "ثبت نشده",
      shippingPostalCode,
      shippingNationalId,
      shippingMethod: "پستی پیشتاز بیمه‌شده پرنا زر",
      shippingCost: `${calculated.shippingCost.toLocaleString("fa-IR")} تومان`,
      items: calculated.items,
      paidInstallments: [],
    };

    if (resolvedAddressId) {
      orderPayload.address = resolvedAddressId;
    } else if (shippingAddressText) {
      try {
        const createdAddr = await adminPb.collection("addresses").create(
          {
            user: userId,
            title: "آدرس ثبت‌شده در سفارش",
            recipientName: shippingFullName,
            recipientPhone: shippingPhone,
            province: shippingProvince || "نامشخص",
            city: shippingCity || "نامشخص",
            postalCode: shippingPostalCode || "",
            address: shippingAddressText,
            isDefault: false,
            isActive: true,
          },
          { requestKey: null },
        );
        orderPayload.address = createdAddr.id;
      } catch {
        // Continue order creation if address snapshot creation fails
      }
    }

    if (calculated.discountRecordId) {
      orderPayload.discount = calculated.discountRecordId;
    }

    const createdOrder = await adminPb
      .collection("orders")
      .create(orderPayload, { requestKey: null });

    void createAuditLog({
      category: "order",
      title: `ثبت سفارش جدید ${orderNumber}`,
      description: `سفارش به مبلغ ${calculated.totalAmount.toLocaleString("fa-IR")} تومان در سرور محاسبه و با وضعیت پرداخت نشده ثبت شد.`,
      level: "info",
      targetId: createdOrder.id,
      targetType: "order",
    });

    return NextResponse.json({
      success: true,
      order: {
        id: createdOrder.id,
        orderNumber,
        totalAmount: calculated.totalAmount,
        discountPercent: calculated.discountPercent,
        items: calculated.items,
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "خطای سرور هنگام محاسبه و ثبت سفارش.";
    const status =
      message.includes("منقضی") || message.includes("همگام‌سازی") ? 503 : 400;
    return NextResponse.json({ success: false, message }, { status });
  }
}
