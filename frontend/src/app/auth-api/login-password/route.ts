import { NextResponse } from "next/server";
import PocketBase from "pocketbase";
import { createAuditLog } from "@/lib/audit-log";
import { getAdminPb } from "@/lib/pocketbase";
import {
  checkRateLimit,
  getClientIp,
  resetRateLimit,
} from "@/lib/rate-limiter";
import {
  escapePbFilterValue,
  findUsersByPhone,
  isUserAdminRecord,
  normalizeDigits,
  normalizeIranPhone,
} from "@/lib/sms-auth-store";

export const runtime = "nodejs";

const GENERIC_AUTH_ERROR = "ایمیل، شماره موبایل یا رمز عبور نادرست است.";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit(`login:ip:${ip}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: `تعداد تلاش‌های ورود بیش از حد مجاز بوده است. لطفاً ${ipLimit.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(ipLimit.retryAfterSec) },
        },
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawIdentifier = normalizeDigits(
      String(body?.identifier || ""),
    ).trim();
    const password = String(body?.password || "");

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        {
          success: false,
          message: "لطفاً شناسه کاربری و رمز عبور را وارد کنید.",
        },
        { status: 400 },
      );
    }

    const identifierKey = `login:id:${rawIdentifier.toLowerCase()}`;
    const idLimit = checkRateLimit(identifierKey, 5, 15 * 60 * 1000);
    if (!idLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: `حساب به دلیل تلاش‌های ناموفق موقتاً محدود شد. لطفاً ${idLimit.retryAfterSec} ثانیه دیگر تلاش کنید.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(idLimit.retryAfterSec) },
        },
      );
    }

    const pbUrl = process.env.POCKETBASE_URL || "http://127.0.0.1:8090";
    const adminPb = await getAdminPb();
    const clientPb = new PocketBase(pbUrl);

    const candidateIdentities: string[] = [];
    const normalizedPhone = normalizeIranPhone(rawIdentifier);

    if (normalizedPhone) {
      const matchedUsers = await findUsersByPhone(adminPb, normalizedPhone, 5);
      for (const user of matchedUsers) {
        const idVal = String(user.email || user.username || normalizedPhone);
        if (!candidateIdentities.includes(idVal)) {
          candidateIdentities.push(idVal);
        }
      }
    } else {
      if (!rawIdentifier.includes("@")) {
        try {
          const usersByUsername = await adminPb
            .collection("users")
            .getList(1, 1, {
              filter: `username = "${escapePbFilterValue(rawIdentifier)}"`,
              requestKey: null,
            });
          if (usersByUsername.items[0]?.email) {
            candidateIdentities.push(String(usersByUsername.items[0].email));
          }
        } catch {
          // Fallback to direct identifier / superuser check
        }
      }
      if (!candidateIdentities.includes(rawIdentifier)) {
        candidateIdentities.push(rawIdentifier);
      }
    }

    let authData: { token: string; record: Record<string, unknown> } | null =
      null;
    let isAdmin = false;

    for (const identity of candidateIdentities) {
      try {
        const res = await clientPb
          .collection("users")
          .authWithPassword(identity, password);
        authData = {
          token: res.token,
          record: res.record as Record<string, unknown>,
        };
        isAdmin = isUserAdminRecord(authData.record);
        break;
      } catch {
        // Try next candidate
      }
    }

    if (!authData) {
      try {
        const superRes = await clientPb
          .collection("_superusers")
          .authWithPassword(rawIdentifier, password);
        authData = {
          token: superRes.token,
          record: superRes.record as Record<string, unknown>,
        };
        isAdmin = true;
      } catch {
        // یکسان‌سازی پیام و کد وضعیت جهت جلوگیری از شمارش کاربران (User Enumeration)
        return NextResponse.json(
          { success: false, message: GENERIC_AUTH_ERROR },
          { status: 401 },
        );
      }
    }

    resetRateLimit(identifierKey);

    void createAuditLog({
      category: "auth",
      title: isAdmin ? "ورود مدیر به سامانه" : "ورود کاربر با رمز عبور",
      description: `ورود موفق برای شناسه ${rawIdentifier}`,
      level: "info",
      targetId: String(authData.record?.id || ""),
      targetType: "user",
    });

    return NextResponse.json({
      success: true,
      token: authData.token,
      record: authData.record,
      isAdmin,
    });
  } catch (error: unknown) {
    console.error("Login password error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "خطای سرور هنگام ورود. لطفاً مجدداً تلاش کنید.",
      },
      { status: 500 },
    );
  }
}
