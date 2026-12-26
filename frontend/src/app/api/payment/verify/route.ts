import { NextResponse } from "next/server";
import { syncOrderToInvoiceAndSettlement } from "@/lib/order-invoice-sync";
import { getAdminPb } from "@/lib/pocketbase";
import { verifyRequestAuth } from "@/lib/server-auth";
import {
  deductOrderStockAtomically,
  isUnpaidOrderExpired,
  parseOrderItemsArray,
  rollbackOrderStock,
  verifyOrderStockAvailable,
} from "@/lib/server-order-pricing";
import { resolveZarinpalConfig } from "@/lib/zarinpal";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, message: "احراز هویت برای تایید پرداخت الزامی است." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const orderId = String(body?.orderId || "").trim();
    const authority = String(body?.authority || "").trim();
    const status = String(body?.status || "").trim();
    const zarinpalStatus = String(body?.zarinpalStatus || "").trim();
    const installmentNumberParam = body?.installmentNumber
      ? Number(body.installmentNumber)
      : 0;

    if (!orderId) {
      return NextResponse.json(
        { success: false, message: "شناسه سفارش الزامی است." },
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
        { success: false, message: "سفارش مورد نظر یافت نشد." },
        { status: 404 },
      );
    }

    if (!auth.isAdmin && String(order.user) !== String(auth.record.id)) {
      return NextResponse.json(
        { success: false, message: "شما مالک این سفارش نیستید." },
        { status: 403 },
      );
    }

    const isFailedStatus =
      status.toLowerCase() === "failed" ||
      status.toUpperCase() === "NOK" ||
      zarinpalStatus.toUpperCase() === "NOK";

    if (isFailedStatus) {
      if (order.paymentStatus === "unpaid") {
        await adminPb.collection("orders").update(
          orderId,
          {
            paymentStatus: "cancelled",
            paymentAuthority: "",
            pendingPaymentAmount: 0,
            pendingInstallmentNumber: 0,
          },
          { requestKey: null },
        );
      } else if (
        Number(order.pendingInstallmentNumber || 0) > 0 ||
        Number(order.pendingPaymentAmount || 0) > 0 ||
        String(order.paymentAuthority || "").trim()
      ) {
        await adminPb.collection("orders").update(
          orderId,
          {
            paymentAuthority: "",
            pendingPaymentAmount: 0,
            pendingInstallmentNumber: 0,
          },
          { requestKey: null },
        );
      }
      return NextResponse.json(
        { success: false, message: "تراکنش توسط بانک یا کاربر لغو گردید." },
        { status: 400 },
      );
    }

    if (!authority || (status !== "success" && zarinpalStatus !== "OK")) {
      return NextResponse.json(
        { success: false, message: "اطلاعات تایید بازگشتی از درگاه ناقص است." },
        { status: 400 },
      );
    }

    // بررسی تطابق Authority ثبت‌شده روی سفارش جهت جلوگیری از تکرار یا سوءاستفاده بین سفارش‌ها
    const storedAuthority = String(order.paymentAuthority || "").trim();
    if (!storedAuthority || storedAuthority !== authority) {
      return NextResponse.json(
        {
          success: false,
          message: "کد تراکنش با این سفارش مطابقت ندارد یا منقضی شده است.",
        },
        { status: 400 },
      );
    }

    const pendingInst = Number(
      order.pendingInstallmentNumber || installmentNumberParam || 0,
    );
    const paidInstallments: number[] = Array.isArray(order.paidInstallments)
      ? (order.paidInstallments as number[]).map(Number)
      : [];

    if (pendingInst > 0) {
      if (paidInstallments.includes(pendingInst)) {
        return NextResponse.json(
          {
            success: false,
            message: `قسط ${pendingInst} قبلاً تایید و ثبت شده است.`,
          },
          { status: 409 },
        );
      }
    } else {
      if (order.paymentStatus !== "unpaid") {
        return NextResponse.json(
          {
            success: false,
            message: "وضعیت پرداخت این سفارش قبلاً نهایی شده است.",
          },
          { status: 409 },
        );
      }

      // کنترل انقضای سفارش رهاشده (بیش از ۲۰ دقیقه از ثبت سفارش گذشته باشد)
      if (isUnpaidOrderExpired(order.created)) {
        await adminPb.collection("orders").update(
          orderId,
          {
            paymentStatus: "cancelled",
            status: "cancelled",
            paymentAuthority: "",
            pendingPaymentAmount: 0,
            pendingInstallmentNumber: 0,
          },
          { requestKey: null },
        );
        return NextResponse.json(
          {
            success: false,
            message:
              "مهلت ۱۵ دقیقه‌ای پرداخت این سفارش منقضی شده است. لطفاً سفارش را مجدداً با نرخ روز ثبت کنید.",
          },
          { status: 410 },
        );
      }
    }

    const orderItems = parseOrderItemsArray(order.items);

    // پیش‌بررسی موجودی کالا پیش از تایید نهایی با درگاه بانکی (برای سفارش اولیه)
    if (pendingInst === 0) {
      const preStock = await verifyOrderStockAvailable(adminPb, orderItems);
      if (!preStock.ok) {
        return NextResponse.json(
          { success: false, message: preStock.message },
          { status: 409 },
        );
      }
    }

    const expectedAmount =
      Number(order.pendingPaymentAmount) > 0
        ? Math.round(Number(order.pendingPaymentAmount))
        : Math.round(Number(order.totalAmount) || 0);

    if (expectedAmount <= 0) {
      return NextResponse.json(
        { success: false, message: "مبلغ سفارش جهت تایید نامعتبر است." },
        { status: 400 },
      );
    }

    const zarinpal = await resolveZarinpalConfig(adminPb);

    const verifyResponse = await fetch(zarinpal.verifyUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        merchant_id: zarinpal.merchantId,
        amount: expectedAmount,
        authority,
      }),
    });

    const verifyData = await verifyResponse.json();
    const verifyCode = verifyData?.data?.code;
    const verifiedAmount = verifyData?.data?.amount
      ? Math.round(Number(verifyData.data.amount))
      : expectedAmount;

    if (
      (verifyCode !== 100 && verifyCode !== 101) ||
      verifiedAmount !== expectedAmount
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "اعتبارسنجی تراکنش با درگاه پرداخت ناموفق بود.",
        },
        { status: 400 },
      );
    }

    const refId = String(verifyData.data.ref_id || authority);
    const previousPaid = Math.round(Number(order.paidAmount) || 0);

    if (pendingInst > 0) {
      const updatedItems = orderItems.map((it) =>
        it?.isInstallment ? { ...it, installmentNumber: pendingInst } : it,
      );

      const updatedPaidInsts = Array.from(
        new Set([...paidInstallments, pendingInst]),
      );

      await adminPb.collection("orders").update(
        orderId,
        {
          items: updatedItems,
          paymentStatus: "paid",
          status: "processing",
          paymentAuthority: "",
          paymentRefId: refId,
          paidAmount: previousPaid + expectedAmount,
          pendingPaymentAmount: 0,
          pendingInstallmentNumber: 0,
          paidInstallments: updatedPaidInsts,
        },
        { requestKey: null },
      );

      if (pendingInst >= 3) {
        try {
          await syncOrderToInvoiceAndSettlement(
            orderId,
            {
              paymentMethod: "online",
              trackingCode: refId,
              settledAmount: expectedAmount,
            },
            adminPb,
          );
        } catch (syncErr) {
          console.error("Installment invoice/settlement sync error:", syncErr);
        }
      }

      return NextResponse.json({
        success: true,
        refId,
        isInstallment: true,
        installmentNumber: pendingInst,
        message: `قسط ${pendingInst} با موفقیت تایید و ثبت گردید.`,
      });
    }

    // کسر اتمیک موجودی کالا در لحظه تایید نهایی پرداخت (با Rollback خودکار در صورت تداخل)
    const stockDeduction = await deductOrderStockAtomically(
      adminPb,
      orderItems,
    );
    if (!stockDeduction.ok) {
      return NextResponse.json(
        { success: false, message: stockDeduction.message },
        { status: 409 },
      );
    }

    const hasInstallmentItem = orderItems.some((it) =>
      Boolean(it?.isInstallment),
    );

    try {
      await adminPb.collection("orders").update(
        orderId,
        {
          paymentStatus: "paid",
          status: "processing",
          paymentAuthority: "",
          paymentRefId: refId,
          paidAmount: expectedAmount,
          pendingPaymentAmount: 0,
          pendingInstallmentNumber: 0,
          paidInstallments: hasInstallmentItem ? [1] : [],
        },
        { requestKey: null },
      );
    } catch (updateErr) {
      await rollbackOrderStock(adminPb, stockDeduction.deducted);
      throw updateErr;
    }

    if (!hasInstallmentItem) {
      try {
        await syncOrderToInvoiceAndSettlement(
          orderId,
          {
            paymentMethod: "online",
            trackingCode: refId,
            settledAmount: expectedAmount,
          },
          adminPb,
        );
      } catch (syncErr) {
        console.error("Server auto invoice/settlement sync error:", syncErr);
      }
    }

    return NextResponse.json({
      success: true,
      refId,
      message: "پرداخت با موفقیت تایید شد و فاکتور صادر گردید.",
    });
  } catch (error: unknown) {
    console.error("Payment verification server error:", error);
    const message =
      error instanceof Error ? error.message : "خطای سرور در تایید پرداخت.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
