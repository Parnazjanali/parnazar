import { NextResponse } from "next/server";
import {
  isInstallmentDue,
  resolveOrderInstallmentWeights,
} from "@/lib/installment-utils";
import { getAdminPb } from "@/lib/pocketbase";
import { getTrustedSiteUrl, verifyRequestAuth } from "@/lib/server-auth";
import { fetchLiveMetalRates } from "@/lib/server-order-pricing";
import { sendInstallmentReminderSms } from "@/lib/sms";

// نگهداری تاریخچه آخرین ارسال جهت جلوگیری از ارسال تکراری و تخلیه اعتبار پیامک (Cooldown: 3 minutes)
const smsCooldownMap = new Map<string, number>();

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, message: "احراز هویت جهت ارسال پیامک الزامی است." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const orderId = String(body?.orderId || "").trim();
    const installmentNumber = body?.installmentNumber;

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

    if (!auth.isAdmin && String(auth.record.id) !== String(order.user)) {
      return NextResponse.json(
        {
          success: false,
          message: "شما اجازه ارسال یادآور برای این سفارش را ندارید.",
        },
        { status: 403 },
      );
    }

    const now = Date.now();
    const lastSent = smsCooldownMap.get(orderId) || 0;
    const cooldownDuration = 3 * 60 * 1000;

    if (now - lastSent < cooldownDuration) {
      const remainingSeconds = Math.ceil(
        (cooldownDuration - (now - lastSent)) / 1000,
      );
      return NextResponse.json(
        {
          success: false,
          message: `پیامک یادآور قبلاً ارسال شده است. لطفاً ${remainingSeconds} ثانیه دیگر مجدداً تلاش کنید.`,
        },
        { status: 429 },
      );
    }

    const items = Array.isArray(order.items)
      ? order.items
      : typeof order.items === "string"
        ? JSON.parse(order.items || "[]")
        : [];

    const installmentItem =
      items.find((it: Record<string, unknown>) => Boolean(it?.isInstallment)) ||
      items[0];
    const { shareWeight, currentInstallmentNum, isSilver } =
      resolveOrderInstallmentWeights(installmentItem);
    const targetInstallment =
      Number(installmentNumber) || currentInstallmentNum + 1;

    const recipientPhone = String(order.shippingPhone || "");
    const customerName = String(order.shippingFullName || "کاربر گرامی");

    const { goldRate, silverRate } = await fetchLiveMetalRates(adminPb);
    const effectiveRate = isSilver ? silverRate : goldRate;
    const calculatedAmount = Math.round(shareWeight * effectiveRate);

    const siteUrl = getTrustedSiteUrl();
    const paymentLink = `${siteUrl}/account/orders/${order.id}/installments`;

    const { dueDateShamsi } = isInstallmentDue(
      order.created,
      currentInstallmentNum,
    );

    const smsResult = await sendInstallmentReminderSms({
      phone: recipientPhone,
      customerName,
      orderNumber: String(order.orderNumber || order.id),
      installmentNumber: targetInstallment,
      shareWeight,
      amount: calculatedAmount,
      dueDateShamsi,
      link: paymentLink,
      isSilver,
    });

    if (smsResult.success) {
      if (smsCooldownMap.size > 5000) {
        smsCooldownMap.clear();
      }
      smsCooldownMap.set(orderId, now);
    }

    return NextResponse.json({
      success: smsResult.success,
      message: smsResult.statusText,
      result: smsResult,
    });
  } catch (error: unknown) {
    console.error("SMS trigger error:", error);
    const message =
      error instanceof Error ? error.message : "خطای ناشناخته در ارسال پیامک.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
