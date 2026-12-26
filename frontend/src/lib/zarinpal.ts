import type PocketBase from "pocketbase";

export interface ZarinpalConfig {
  merchantId: string;
  requestUrl: string;
  verifyUrl: string;
  startPayBaseUrl: string;
}

const PLACEHOLDER_MERCHANTS = new Set([
  "",
  "12345678-1234-1234-1234-123456789012",
  "00000000-0000-0000-0000-000000000000",
]);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveZarinpalConfig(
  adminPb: PocketBase,
): Promise<ZarinpalConfig> {
  let merchantId = (process.env.ZARINPAL_MERCHANT_ID || "").trim();

  if (!merchantId) {
    try {
      const gw = await adminPb
        .collection("payment_gateways")
        .getFirstListItem(
          'provider = "zarinpal" && is_active = true && is_sandbox = false',
          {
            requestKey: null,
          },
        );
      if (gw?.merchant_id) {
        merchantId = String(gw.merchant_id).trim();
      }
    } catch {
      // Gateway lookup failed, inactive, or flagged as sandbox
    }
  }

  if (
    !merchantId ||
    PLACEHOLDER_MERCHANTS.has(merchantId) ||
    !UUID_REGEX.test(merchantId)
  ) {
    console.error(
      "Zarinpal configuration error: ZARINPAL_MERCHANT_ID is missing or invalid in server env / payment_gateways.",
    );
    throw new Error(
      "درگاه پرداخت آنلاین در حال حاضر در دسترس نیست. لطفاً کمی بعد مجدداً تلاش کنید یا با پشتیبانی پرنا زر تماس بگیرید.",
    );
  }

  return {
    merchantId,
    requestUrl: "https://api.zarinpal.com/pg/v4/payment/request.json",
    verifyUrl: "https://api.zarinpal.com/pg/v4/payment/verify.json",
    startPayBaseUrl: "https://www.zarinpal.com/pg/StartPay",
  };
}
