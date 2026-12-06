import { NextResponse } from "next/server";
import { getAdminPb } from "@/lib/pocketbase";
import { getTrustedSiteUrl, verifyRequestAuth } from "@/lib/server-auth";
import { isSilverOrderItem, resolveOrderInstallmentWeights } from "@/lib/installment-utils";
import {
  calculateServerProductPricing,
  fetchLiveMetalRates,
} from "@/lib/server-order-pricing";
import { resolveZarinpalConfig } from "@/lib/zarinpal";
import { roundPrice } from "@/lib/format";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const auth = await verifyRequestAuth(request);
    if (!auth) {
      return NextResponse.json(
        { success: false, message: "احراز هویت برای پرداخت قسط الزامی است." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const orderId = String(body?.orderId || "").trim();
    const installmentNumber = Number(body?.installmentNumber);

    if (!orderId || !Number.isInteger(installmentNumber) || installmentNumber < 2 || installmentNumber > 3) {
      return NextResponse.json(
        { success: false, message: "شناسه سفارش یا شماره قسط معتبر نیست (فقط اقساط ۲ و ۳ مجاز هستند)." },
        { status: 400 }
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
        { status: 404 }
      );
    }

    if (!auth.isAdmin && String(order.user) !== String(auth.record.id)) {
      return NextResponse.json(
        { success: false, message: "شما اجازه پرداخت اقساط این سفارش را ندارید." },
        { status: 403 }
      );
    }

    if (order.paymentStatus === "cancelled") {
      return NextResponse.json(
        { success: false, message: "سفارش لغو شده است." },
        { status: 409 }
      );
    }

    const items = Array.isArray(order.items)
      ? order.items
      : typeof order.items === "string"
        ? JSON.parse(order.items || "[]")
        : [];

    const instItem = items.find((it: Record<string, unknown>) => Boolean(it?.isInstallment));
    if (!instItem) {
      return NextResponse.json(
        { success: false, message: "این سفارش فاقد طرح خرید اقساطی است." },
        { status: 400 }
      );
    }

    const paidInstallments = Array.isArray(order.paidInstallments)
      ? (order.paidInstallments as number[]).map(Number)
      : [];
    const { shareWeight, currentInstallmentNum } = resolveOrderInstallmentWeights(instItem);

    if (paidInstallments.includes(installmentNumber) || currentInstallmentNum >= installmentNumber) {
      return NextResponse.json(
        { success: false, message: `قسط ${installmentNumber} قبلاً تسویه شده است.` },
        { status: 409 }
      );
    }

    const { goldRate, silverRate } = await fetchLiveMetalRates(adminPb);
    let isSilver = isSilverOrderItem(instItem);
    let payableAmount = 0;

    if (instItem.productId) {
      try {
        const pricing = await calculateServerProductPricing(adminPb, {
          productId: String(instItem.productId),
          selectedVariantId: instItem.selectedVariantId ? String(instItem.selectedVariantId) : null,
          goldRate,
          silverRate,
          requireActive: false,
        });
        if (pricing.metal === "silver") {
          isSilver = true;
          // قسط محصولات نقره دقیقاً یک‌سوم قیمت لحظه‌ای محصول بر اساس نرخ نقره است
          payableAmount = roundPrice(Math.ceil(pricing.priceInfo.total / 3));
        }
      } catch {
        // Fallback to order item snapshot below if product record was deleted
      }
    }

    if (payableAmount <= 0) {
      if (isSilver) {
        const snapshotFullPrice = Number(instItem.unitFullPrice || 0);
        if (snapshotFullPrice > 0 && Number(instItem.goldPricePerGram || 0) === 0) {
          // محصول نقره با قیمت ثابت
          payableAmount = roundPrice(Math.ceil(snapshotFullPrice / 3));
        } else if (shareWeight > 0) {
          payableAmount = roundPrice(Math.round(shareWeight * silverRate));
        }
      } else {
        if (shareWeight <= 0) {
          return NextResponse.json(
            { success: false, message: "وزن سهمی قسط برای محاسبه قیمت معتبر نیست." },
            { status: 400 }
          );
        }
        payableAmount = roundPrice(Math.round(shareWeight * goldRate));
      }
    }

    if (payableAmount <= 0) {
      return NextResponse.json(
        { success: false, message: "مبلغ محاسبه‌شده قسط معتبر نیست." },
        { status: 400 }
      );
    }

    const zarinpal = await resolveZarinpalConfig(adminPb);
    const siteUrl = getTrustedSiteUrl();
    const callbackUrl = `${siteUrl}/checkout/verify?orderId=${encodeURIComponent(order.id)}&installmentNumber=${installmentNumber}`;

    const metalLabel = isSilver ? "نقره ۹۲۵" : "طلای ۱۸ عیار";
    const zarinpalPayload = {
      merchant_id: zarinpal.merchantId,
      amount: payableAmount,
      callback_url: callbackUrl,
      description: `تسویه قسط ${installmentNumber} از ۳ سفارش ${metalLabel} #${order.orderNumber || order.id} - پرنا زر`,
      metadata: {
        mobile: String(order.shippingPhone || ""),
        orderId: order.id,
        installmentNumber,
        metal: isSilver ? "silver" : "gold",
      },
    };

    const response = await fetch(zarinpal.requestUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(zarinpalPayload),
    });

    const data = await response.json();
    const authority = data?.data?.authority ? String(data.data.authority) : "";

    if (data?.data?.code !== 100 || !authority) {
      return NextResponse.json(
        {
          success: false,
          message:
            data?.errors?.message || "درگاه بانکی درخواست پرداخت قسط را نپذیرفت.",
        },
        { status: 502 }
      );
    }

    await adminPb.collection("orders").update(
      order.id,
      {
        paymentAuthority: authority,
        pendingPaymentAmount: payableAmount,
        pendingInstallmentNumber: installmentNumber,
      },
      { requestKey: null }
    );

    const paymentUrl = `${zarinpal.startPayBaseUrl}/${authority}`;

    return NextResponse.json({
      success: true,
      paymentUrl,
      authority,
      amount: payableAmount,
      metal: isSilver ? "silver" : "gold",
    });
  } catch (error: unknown) {
    console.error("Installment payment error:", error);
    const message =
      error instanceof Error ? error.message : "خطا در پردازش درگاه بانکی.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
