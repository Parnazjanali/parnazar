import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";
import {
  calculateServerOrderTotals,
  type CheckoutCartInputItem,
} from "@/lib/server-order-pricing";
import { createAuditLog } from "@/lib/audit-log";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, message: "جلسه کاربری شما نامعتبر یا منقضی شده است. لطفاً وارد شوید." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawItems = Array.isArray(body?.items)
      ? (body.items as CheckoutCartInputItem[])
      : [];
    const shipping = (body?.shippingInfo || {}) as Record<string, unknown>;
    const discountCode = typeof body?.discountCode === "string" ? body.discountCode : "";

    const shippingFullName = String(shipping.fullName || "").trim();
    const shippingPhone = String(shipping.phone || "").trim();
    const shippingProvince = String(shipping.province || "").trim();
    const shippingPostalCode = String(shipping.postalCode || "").trim();
    const shippingAddressId = typeof shipping.id === "string" ? shipping.id.trim() : "";

    if (!shippingFullName || !shippingPhone) {
      return NextResponse.json(
        { success: false, message: "نام و شماره تماس گیرنده برای ثبت سفارش الزامی است." },
        { status: 400 }
      );
    }

    const adminPb = await getAdminPb();
    const userId = String(auth.record.id || "");

    const calculated = await calculateServerOrderTotals(
      adminPb,
      rawItems,
      discountCode
    );

    const orderNumber = `SRV-${crypto.randomInt(100000, 999999)}`;

    const orderPayload: Record<string, unknown> = {
      user: userId,
      orderNumber,
      status: "pending",
      paymentStatus: "unpaid",
      totalAmount: calculated.totalAmount,
      shippingFullName,
      shippingPhone,
      shippingProvince: shippingProvince || "ثبت نشده",
      shippingPostalCode: shippingPostalCode || "",
      shippingMethod: "پستی پیشتاز بیمه‌شده پرنا زر",
      shippingCost: "رایگان",
      items: calculated.items,
      paidInstallments: [],
    };

    if (shippingAddressId && /^[a-zA-Z0-9_-]{15}$/.test(shippingAddressId)) {
      try {
        const addr = await adminPb
          .collection("addresses")
          .getOne(shippingAddressId, { requestKey: null });
        if (addr && String(addr.user) === userId) {
          orderPayload.address = shippingAddressId;
        }
      } catch {
        // Ignore non-existent or foreign address ID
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
    const status = message.includes("منقضی") || message.includes("همگام‌سازی") ? 503 : 400;
    return NextResponse.json({ success: false, message }, { status });
  }
}
