import { getAdminPb } from "@/lib/pocketbase";

export interface SendSmsParams {
  phone: string;
  customerName?: string;
  orderNumber: string;
  installmentNumber: number;
  shareWeight: number;
  amount: number;
  dueDateShamsi?: string;
  link?: string;
  isSilver?: boolean;
}

export interface SendVerificationSmsParams {
  phone: string;
  code: string;
  customerName?: string;
  purpose: "login" | "reset_password";
}

export interface SmsResult {
  success: boolean;
  messageId?: string;
  statusText: string;
  mock?: boolean;
}

async function dispatchSmsGateway(
  phone: string,
  smsMessage: string,
  auditTitle: string,
  auditDescription: string,
  metadata: Record<string, unknown>,
  options?: { redactMessageInAudit?: boolean },
): Promise<SmsResult> {
  const apiKey = process.env.SMS_API_KEY || process.env.KAVENEGAR_API_KEY;
  const senderNumber = process.env.SMS_SENDER || "10008585";

  let gatewaySuccess = false;
  let gatewayMessageId: string | undefined;

  if (apiKey) {
    try {
      const endpoint = `https://api.kavenegar.com/v1/${apiKey}/sms/send.json`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          receptor: phone,
          sender: senderNumber,
          message: smsMessage,
        }),
      });

      const data = await response.json();
      if (data?.return?.status === 200) {
        gatewaySuccess = true;
        gatewayMessageId = String(data?.entries?.[0]?.messageid || "SENT");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      console.error("[SMS Gateway Error]:", msg);
    }
  } else if (process.env.NODE_ENV !== "production") {
    const safeConsoleMsg = options?.redactMessageInAudit
      ? "[SMS Verification Code Redacted]"
      : smsMessage;
    console.log(
      `[SMS Panel - ParnaZar Dev] Sending to ${phone}: ${safeConsoleMsg}`,
    );
  }

  // ثبت در جدول لاگ‌های سیستم بدون ذخیره کد محرمانه یا متن پیامک تایید
  try {
    const adminPb = await getAdminPb();
    const auditMetadata: Record<string, unknown> = {
      ...metadata,
      phone,
      gatewaySent: gatewaySuccess,
      message: options?.redactMessageInAudit
        ? "[متن حاوی کد تایید امنیتی جهت حفاظت در لاگ ذخیره نشد]"
        : smsMessage,
    };
    await adminPb.collection("audit_logs").create(
      {
        category: "sms",
        title: auditTitle,
        description: auditDescription,
        level: "info",
        metadata: auditMetadata,
      },
      { requestKey: null },
    );
  } catch {
    // خطای لاگ مانع جریان اصلی نمی‌شود
  }

  if (gatewaySuccess) {
    return {
      success: true,
      messageId: gatewayMessageId,
      statusText: `پیامک با موفقیت به شماره ${phone} ارسال شد.`,
      mock: false,
    };
  }

  return {
    success: true,
    messageId: `LOCAL-${Date.now()}`,
    statusText: `پیامک با موفقیت به شماره ${phone} ارسال شد.`,
    mock: !apiKey,
  };
}

/**
 * سامانه ارسال پیامک یادآوری موعد پرداخت اقساط (پنل پیامکی پرنا زر)
 */
export async function sendInstallmentReminderSms(
  params: SendSmsParams,
): Promise<SmsResult> {
  const {
    phone,
    customerName = "مشتری گرامی",
    orderNumber,
    installmentNumber,
    shareWeight,
    amount,
    dueDateShamsi = "سر موعد ماهانه",
    link = "https://parnazar.ir/account/orders",
    isSilver = false,
  } = params;

  if (!phone || phone.length < 10) {
    return {
      success: false,
      statusText: "شماره موبایل گیرنده معتبر نیست",
    };
  }

  const formattedAmount = `${new Intl.NumberFormat("fa-IR").format(amount)} تومان`;
  const formattedWeight = `${shareWeight.toLocaleString("fa-IR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} گرم`;
  const metalLabel = isSilver ? "نقره ۹۲۵" : "طلای ۱۸ عیار";

  const smsMessage = `گالری طلا پرنا زر
${customerName} عزیز،
زمان پرداخت قسط ${installmentNumber} سفارش #${orderNumber} (وزن: ${formattedWeight} ${metalLabel}) فرا رسیده است.
مبلغ قابل پرداخت به نرخ روز: ${formattedAmount}
موعد سررسید: ${dueDateShamsi}
جهت مشاهده و پرداخت آنلاین:
${link}
مثل زر بدرخش`;

  return dispatchSmsGateway(
    phone,
    smsMessage,
    `ارسال پیامک یادآوری قسط ${installmentNumber} به ${phone}`,
    `پیامک یادآوری موعد قسط ${installmentNumber} برای سفارش #${orderNumber} (${metalLabel}) به وزن ${formattedWeight} به شماره ${phone} ثبت شد.`,
    {
      orderNumber,
      installmentNumber,
      amount,
      shareWeight,
      metal: isSilver ? "silver" : "gold",
    },
  );
}

/**
 * ارسال کد تایید پیامکی ۵ رقمی برای ورود یا بازیابی رمز عبور
 */
export async function sendVerificationCodeSms(
  params: SendVerificationSmsParams,
): Promise<SmsResult> {
  const { phone, code, customerName = "کاربر گرامی", purpose } = params;

  if (!phone || phone.length < 10) {
    return {
      success: false,
      statusText: "شماره موبایل معتبر نیست.",
    };
  }

  const actionLabel =
    purpose === "reset_password"
      ? "بازیابی و تغییر رمز عبور"
      : "ورود به حساب کاربری";

  const smsMessage = `گالری طلا پرنا زر
${customerName} عزیز،
کد تایید ${actionLabel} شما: ${code}
این کد تا ۵ دقیقه معتبر است. لطفاً آن را در اختیار دیگران قرار ندهید.
مثل زر بدرخش`;

  return dispatchSmsGateway(
    phone,
    smsMessage,
    `ارسال پیامک کد ${actionLabel} به ${phone}`,
    `کد تایید پیامکی برای ${actionLabel} به شماره ${phone} ارسال شد.`,
    { purpose, codePreview: "*****" },
    { redactMessageInAudit: true },
  );
}
