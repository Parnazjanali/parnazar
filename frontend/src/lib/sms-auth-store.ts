import crypto from "node:crypto";
import type PocketBase from "pocketbase";

export type SmsAuthPurpose = "login" | "reset_password";

interface SmsCodeEntry {
  hash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const CODE_TTL_MS = 5 * 60 * 1000; // ۵ دقیقه اعتبار
const COOLDOWN_MS = 60 * 1000; // ۶۰ ثانیه فاصله بین ارسال‌ها
const MAX_ATTEMPTS = 5;
const MAX_STORE_ENTRIES = 5000;

const globalStore = globalThis as unknown as {
  __parnaSmsCodeStore?: Map<string, SmsCodeEntry>;
  __parnaSmsSigningSecret?: string;
};

const codeStore =
  globalStore.__parnaSmsCodeStore ?? new Map<string, SmsCodeEntry>();
globalStore.__parnaSmsCodeStore = codeStore;

function getSigningSecret(): string {
  const configured = (process.env.SMS_SIGNING_SECRET || "").trim();
  if (configured.length >= 16) {
    return configured;
  }

  if (!globalStore.__parnaSmsSigningSecret) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "⚠️ هشدار امنیتی: متغیر SMS_SIGNING_SECRET تنظیم نشده است؛ از کلید تصادفی موقت فرآیند استفاده می‌شود.",
      );
    }
    globalStore.__parnaSmsSigningSecret = crypto
      .randomBytes(32)
      .toString("hex");
  }

  return globalStore.__parnaSmsSigningSecret;
}

function pruneCodeStore(now: number): void {
  for (const [k, entry] of codeStore.entries()) {
    if (now > entry.expiresAt) {
      codeStore.delete(k);
    }
  }
  while (codeStore.size >= MAX_STORE_ENTRIES) {
    const oldestKey = codeStore.keys().next().value;
    if (!oldestKey) break;
    codeStore.delete(oldestKey);
  }
}

export function normalizeDigits(input: string): string {
  const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arabicDigits = "٠١٢٣٤٥٦٧٨٩";

  return input
    .replace(/[۰-۹]/g, (d) => String(persianDigits.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)));
}

export function normalizeIranPhone(rawInput: string): string | null {
  let cleaned = normalizeDigits(String(rawInput || ""))
    .replace(/[\s\-().]/g, "")
    .trim();

  if (cleaned.startsWith("+98")) {
    cleaned = `0${cleaned.slice(3)}`;
  } else if (cleaned.startsWith("0098")) {
    cleaned = `0${cleaned.slice(4)}`;
  } else if (cleaned.startsWith("98") && cleaned.length === 12) {
    cleaned = `0${cleaned.slice(2)}`;
  } else if (cleaned.startsWith("9") && cleaned.length === 10) {
    cleaned = `0${cleaned}`;
  }

  if (!/^09\d{9}$/.test(cleaned)) {
    return null;
  }

  return cleaned;
}

export function escapePbFilterValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function hashCode(key: string, code: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${key}:${code}`)
    .digest("hex");
}

function makeKey(phone: string, purpose: SmsAuthPurpose): string {
  return `${purpose}:${phone}`;
}

export function issueSmsCode(
  phone: string,
  purpose: SmsAuthPurpose,
): { ok: true; code: string } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  pruneCodeStore(now);
  const key = makeKey(phone, purpose);
  const existing = codeStore.get(key);

  if (existing && now - existing.lastSentAt < COOLDOWN_MS) {
    const retryAfterSec = Math.ceil(
      (COOLDOWN_MS - (now - existing.lastSentAt)) / 1000,
    );
    return { ok: false, retryAfterSec };
  }

  const code = String(crypto.randomInt(10000, 100000));
  codeStore.set(key, {
    hash: hashCode(key, code),
    expiresAt: now + CODE_TTL_MS,
    lastSentAt: now,
    attempts: 0,
  });

  return { ok: true, code };
}

export function verifySmsCode(
  phone: string,
  purpose: SmsAuthPurpose,
  rawCode: string,
): { valid: true } | { valid: false; message: string } {
  const key = makeKey(phone, purpose);
  const entry = codeStore.get(key);
  const code = normalizeDigits(String(rawCode || ""))
    .replace(/\s/g, "")
    .trim();

  if (!entry) {
    return {
      valid: false,
      message:
        "کد تایید پیامکی یافت نشد یا منقضی شده است. لطفاً درخواست کد جدید بدهید.",
    };
  }

  if (Date.now() > entry.expiresAt) {
    codeStore.delete(key);
    return {
      valid: false,
      message:
        "مهلت ۵ دقیقه‌ای کد تایید به پایان رسیده است. لطفاً کد جدید دریافت کنید.",
    };
  }

  if (entry.attempts >= MAX_ATTEMPTS) {
    codeStore.delete(key);
    return {
      valid: false,
      message:
        "تعداد تلاش‌های ناموفق بیش از حد مجاز بوده است. لطفاً کد جدید دریافت کنید.",
    };
  }

  if (!/^\d{5}$/.test(code)) {
    entry.attempts += 1;
    return {
      valid: false,
      message: "کد تایید پیامکی باید دقیقاً ۵ رقم باشد.",
    };
  }

  const expectedBuf = Buffer.from(entry.hash, "hex");
  const actualBuf = Buffer.from(hashCode(key, code), "hex");

  const isMatch =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!isMatch) {
    entry.attempts += 1;
    return {
      valid: false,
      message: "کد تایید پیامکی وارد شده نادرست است.",
    };
  }

  codeStore.delete(key);
  return { valid: true };
}

export async function findUsersByPhone(
  adminPb: PocketBase,
  normalizedPhone: string,
  limit = 5,
) {
  const withoutZero = normalizedPhone.slice(1); // 912...
  const variants = [
    normalizedPhone,
    `+98${withoutZero}`,
    `0098${withoutZero}`,
    withoutZero,
  ];
  const filter = variants
    .map((v) => `phone = "${escapePbFilterValue(v)}"`)
    .join(" || ");

  try {
    const result = await adminPb.collection("users").getList(1, limit, {
      filter,
      requestKey: null,
    });
    return result.items;
  } catch {
    return [];
  }
}

export async function findUserByPhone(
  adminPb: PocketBase,
  normalizedPhone: string,
) {
  const users = await findUsersByPhone(adminPb, normalizedPhone, 1);
  return users[0] || null;
}

export function isUserAdminRecord(
  record: Record<string, unknown> | null | undefined,
): boolean {
  if (!record) return false;
  const role = String(record.role || "").toLowerCase();
  return Boolean(
    record.collectionName === "_superusers" ||
      record.isAdmin === true ||
      role === "admin" ||
      role === "superadmin" ||
      role === "administrator",
  );
}
