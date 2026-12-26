import { NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { getTrustedSiteUrl, verifyRequestAuth } from "@/lib/server-auth";
import {
  isUnpaidOrderExpired,
  parseOrderItemsArray,
  verifyOrderStockAvailable,
} from "@/lib/server-order-pricing";
import { resolveZarinpalConfig } from "@/lib/zarinpal";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          errors: { message: "احراز هویت برای شروع پرداخت الزامی است." },
        },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const orderId = String(body?.orderId || "").trim();

    if (!orderId) {
      return NextResponse.json(
        { success: false, errors: { message: "شناسه سفارش الزامی است." } },
        { status: 400 },
      );
    }

    const adminPb = await getAdminPb();
    const order = await adminPb
      .collection("orders")
      .getOne(orderId, { requestKey: null })
      .catch(() => null);

    if (!order) {
      return NextResponse.json(
        { success: false, errors: { message: "سفارش مورد نظر یافت نشد." } },
        { status: 404 },
      );
    }

    if (!auth.isAdmin && String(order.user) !== String(auth.record.id)) {
      return NextResponse.json(
        {
          success: false,
          errors: { message: "شما اجازه پرداخت این سفارش را ندارید." },
        },
        { status: 403 },
      );
    }

    if (order.paymentStatus !== "unpaid") {
      return NextResponse.json(
        {
          success: false,
          errors: { message: "این سفارش پیش‌تر پرداخت یا لغو شده است." },
        },
        { status: 409 },
      );
    }

    // انقضای سفارش رهاشده پس از ۲۰ دقیقه برای جلوگیری از پرداخت با نرخ قدیمی طلا
    if (isUnpaidOrderExpired(order.created)) {
      await adminPb
        .collection("orders")
        .update(
          order.id,
          {
            paymentStatus: "cancelled",
            status: "cancelled",
            paymentAuthority: "",
            pendingPaymentAmount: 0,
            pendingInstallmentNumber: 0,
          },
          { requestKey: null },
        )
        .catch(() => {});

      return NextResponse.json(
        {
          success: false,
          errors: {
            message:
              "مهلت ۱۵ دقیقه‌ای پرداخت این سفارش به دلیل نوسان نرخ به پایان رسیده است. لطفاً سفارش را مجدداً با نرخ روز ثبت کنید.",
          },
        },
        { status: 410 },
      );
    }

    const orderItems = parseOrderItemsArray(order.items);
    const stockCheck = await verifyOrderStockAvailable(adminPb, orderItems);
    if (!stockCheck.ok) {
      return NextResponse.json(
        { success: false, errors: { message: stockCheck.message } },
        { status: 409 },
      );
    }

    const payableAmount = Math.round(Number(order.totalAmount) || 0);
    if (payableAmount <= 0) {
      return NextResponse.json(
        {
          success: false,
          errors: { message: "مبلغ سفارش برای پرداخت معتبر نیست." },
        },
        { status: 400 },
      );
    }

    let zarinpal: Awaited<ReturnType<typeof resolveZarinpalConfig>>;
    try {
      zarinpal = await resolveZarinpalConfig(adminPb);
    } catch (configErr) {
      if (!order.paymentAuthority) {
        await adminPb
          .collection("orders")
          .update(
            order.id,
            {
              paymentStatus: "cancelled",
              status: "cancelled",
              paymentAuthority: "",
              pendingPaymentAmount: 0,
            },
            { requestKey: null },
          )
          .catch(() => {});
      }
      const message =
        configErr instanceof Error
          ? configErr.message
          : "درگاه پرداخت آنلاین در حال حاضر پیکربندی نشده است.";
      return NextResponse.json(
        {
          success: false,
          gatewayUnavailable: true,
          orderCancelled: !order.paymentAuthority,
          errors: { message },
        },
        { status: 503 },
      );
    }
    const siteUrl = getTrustedSiteUrl();
    const callbackUrl = `${siteUrl}/checkout/verify?orderId=${encodeURIComponent(order.id)}`;

    const isInstallmentOrder = orderItems.some((it) =>
      Boolean(it?.isInstallment),
    );
    const zarinpalPayload = {
      merchant_id: zarinpal.merchantId,
      amount: payableAmount,
      callback_url: callbackUrl,
      description: isInstallmentOrder
        ? `پیش‌پرداخت علی‌الحساب سفارش ساخت (قسط ۱ از ۳) - شماره ${order.orderNumber || order.id} - گالری پرنا زر`
        : `خرید و تسویه سفارش ${order.orderNumber || order.id} - گالری طلا پرنا زر`,
      metadata: {
        mobile: String(order.shippingPhone || ""),
        email: String(auth.record.email || ""),
        orderId: order.id,
      },
    };

    let data: {
      data?: { code?: number; authority?: string };
      errors?: { message?: string };
    } = {};
    try {
      const response = await fetch(zarinpal.requestUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(zarinpalPayload),
        signal: AbortSignal.timeout(12000),
      });

      data = await response.json().catch(() => ({}));
    } catch (gatewayErr) {
      console.error("Zarinpal gateway unreachable:", gatewayErr);
      if (!order.paymentAuthority) {
        await adminPb
          .collection("orders")
          .update(
            order.id,
            {
              paymentStatus: "cancelled",
              status: "cancelled",
              paymentAuthority: "",
              pendingPaymentAmount: 0,
            },
            { requestKey: null },
          )
          .catch(() => {});
      }
      return NextResponse.json(
        {
          success: false,
          gatewayUnavailable: true,
          orderCancelled: !order.paymentAuthority,
          errors: {
            message:
              "اتصال به درگاه پرداخت برقرار نشد. سبد خرید شما حفظ شده است؛ لطفاً چند دقیقه دیگر مجدداً تلاش کنید.",
          },
        },
        { status: 502 },
      );
    }

    const authority = data?.data?.authority ? String(data.data.authority) : "";

    if (data?.data?.code !== 100 || !authority) {
      if (!order.paymentAuthority) {
        await adminPb
          .collection("orders")
          .update(
            order.id,
            {
              paymentStatus: "cancelled",
              status: "cancelled",
              paymentAuthority: "",
              pendingPaymentAmount: 0,
            },
            { requestKey: null },
          )
          .catch(() => {});
      }
      return NextResponse.json(
        {
          success: false,
          gatewayUnavailable: true,
          orderCancelled: !order.paymentAuthority,
          errors: {
            message:
              data?.errors?.message ||
              "اتصال به درگاه پرداخت زرین‌پال برقرار نشد؛ لطفاً چند دقیقه دیگر مجدداً تلاش کنید.",
          },
          data,
        },
        { status: 502 },
      );
    }

    await adminPb.collection("orders").update(
      order.id,
      {
        paymentAuthority: authority,
        pendingPaymentAmount: payableAmount,
        pendingInstallmentNumber: 0,
      },
      { requestKey: null },
    );

    const paymentUrl = `${zarinpal.startPayBaseUrl}/${authority}`;

    return NextResponse.json({
      success: true,
      paymentUrl,
      data: {
        code: 100,
        authority,
      },
    });
  } catch (error: unknown) {
    console.error("Zarinpal proxy error:", error);
    const message = error instanceof Error ? error.message : "خطای سرور";
    return NextResponse.json(
      { success: false, errors: { message } },
      { status: 500 },
    );
  }
}
