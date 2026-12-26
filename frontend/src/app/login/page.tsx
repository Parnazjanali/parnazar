"use client";

import Cookies from "js-cookie";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { pb } from "@/lib/pocketbase";

type AuthMode = "password" | "sms_login" | "forgot_password";

/* المان گرافیکی درخت سرو */
const SarvIcon = () => (
  <svg
    width="28"
    height="32"
    viewBox="0 0 24 26"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="text-[#6E1226] dark:text-[#DFB76C]"
  >
    <path
      d="M12 1L3 9C3 14 7 19 12 24C17 19 21 14 21 9L12 1Z"
      fill="currentColor"
      fillOpacity="0.1"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M12 7V22"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M9 24H15"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

function normalizeDigitsClient(val: string): string {
  const persian = "۰۱۲۳۴۵۶۷۸۹";
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  return val
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)));
}

function normalizeIranPhoneClient(val: string): string {
  const digits = normalizeDigitsClient(val).replace(/[\s\-()]/g, "");
  if (digits.startsWith("+98")) return `0${digits.slice(3)}`;
  if (digits.startsWith("0098")) return `0${digits.slice(4)}`;
  if (digits.startsWith("98") && digits.length === 12)
    return `0${digits.slice(2)}`;
  if (digits.startsWith("9") && digits.length === 10) return `0${digits}`;
  return digits;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<AuthMode>("password");
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [serverSuccess, setServerSuccess] = useState("");

  // حالت ورود با رمز عبور
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // حالت ورود با کد پیامکی (SMS)
  const [smsPhone, setSmsPhone] = useState("");
  const [smsStep, setSmsStep] = useState<"phone" | "code">("phone");
  const [smsCode, setSmsCode] = useState("");

  // حالت فراموشی رمز عبور
  const [forgotPhone, setForgotPhone] = useState("");
  const [forgotStep, setForgotStep] = useState<"phone" | "reset">("phone");
  const [forgotCode, setForgotCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showNewPasswordConfirm, setShowNewPasswordConfirm] = useState(false);

  // تایمر ارسال مجدد پیامک (ثانیه)
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const completeAuthSession = (
    token: string,
    record: Record<string, unknown>,
    isAdmin: boolean,
  ) => {
    pb.authStore.save(token, record as any);
    const cookieString = pb.authStore.exportToCookie({ httpOnly: false });
    Cookies.set("pb_auth", cookieString, {
      expires: 7,
      path: "/",
      sameSite: "lax",
      secure:
        typeof window !== "undefined" && window.location.protocol === "https:",
    });

    toast.success("خوش آمدید! با موفقیت وارد حساب کاربری خود شدید.");

    const redirectUrl =
      searchParams.get("redirect") || searchParams.get("next");
    if (redirectUrl?.startsWith("/") && !redirectUrl.startsWith("//")) {
      router.replace(redirectUrl);
    } else if (isAdmin) {
      router.replace("/dashboard");
    } else {
      router.replace("/");
    }
    router.refresh();
  };

  const switchMode = (nextMode: AuthMode) => {
    setServerError("");
    setServerSuccess("");

    function isPhoneLike(val: string): boolean {
      const cleaned = normalizeIranPhoneClient(val);
      return /^09\d{9}$/.test(cleaned);
    }
    if (nextMode === "sms_login") {
      if (!smsPhone && isPhoneLike(identifier)) {
        setSmsPhone(normalizeIranPhoneClient(identifier));
      }
      setSmsStep("phone");
      setSmsCode("");
    } else if (nextMode === "forgot_password") {
      const candidate = smsPhone || identifier;
      if (!forgotPhone && isPhoneLike(candidate)) {
        setForgotPhone(normalizeIranPhoneClient(candidate));
      }
      setForgotStep("phone");
      setForgotCode("");
      setNewPassword("");
      setNewPasswordConfirm("");
    }

    setMode(nextMode);
  };

  // ۱. ورود با رمز عبور (ایمیل یا شماره موبایل)
  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setServerError("");
    setServerSuccess("");

    const cleanId = normalizeDigitsClient(identifier).trim();
    if (cleanId.length < 3) {
      setServerError("لطفاً ایمیل یا شماره موبایل معتبر وارد کنید.");
      return;
    }
    if (!password) {
      setServerError("لطفاً رمز عبور خود را وارد کنید.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/auth-api/login-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: cleanId, password }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        const msg = data.message || "اطلاعات ورود نامعتبر است.";
        setServerError(msg);
        toast.error(msg);
        return;
      }

      completeAuthSession(data.token, data.record, Boolean(data.isAdmin));
    } catch {
      const msg = "خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.";
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // ارسال کد پیامکی (مشترک برای ورود پیامکی و فراموشی رمز عبور)
  const requestSmsCode = async (
    targetPhone: string,
    purpose: "login" | "reset_password",
  ): Promise<boolean> => {
    setServerError("");
    setServerSuccess("");
    const cleanPhone = normalizeIranPhoneClient(targetPhone);

    if (!/^09\d{9}$/.test(cleanPhone)) {
      setServerError("لطفاً شماره موبایل معتبر ۱۱ رقمی با شروع ۰۹ وارد کنید.");
      return false;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/auth-api/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, purpose }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.retryAfterSec) {
          setResendCooldown(Number(data.retryAfterSec));
        }
        const msg = data.message || "ارسال کد تایید پیامکی انجام نشد.";
        setServerError(msg);
        toast.error(msg);
        return false;
      }

      setResendCooldown(Number(data.cooldownSeconds) || 60);
      setServerSuccess(
        data.message || "کد تایید ۵ رقمی به شماره شما پیامک شد.",
      );
      toast.success("کد تایید پیامکی ارسال شد.");
      return true;
    } catch {
      const msg = "خطا در ارتباط با سامانه پیامکی. لطفاً مجدداً تلاش کنید.";
      setServerError(msg);
      toast.error(msg);
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  // ۲. ارسال و تایید کد پیامکی برای ورود
  const handleSendLoginSms = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await requestSmsCode(smsPhone, "login");
    if (ok) {
      setSmsStep("code");
    }
  };

  const handleVerifyLoginSms = async (e: FormEvent) => {
    e.preventDefault();
    setServerError("");
    const cleanPhone = normalizeDigitsClient(smsPhone).trim();
    const cleanCode = normalizeDigitsClient(smsCode).replace(/\s/g, "").trim();

    if (!/^\d{5}$/.test(cleanCode)) {
      setServerError("لطفاً کد تایید پیامکی ۵ رقمی را به درستی وارد کنید.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/auth-api/sms/verify-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, code: cleanCode }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        const msg = data.message || "کد تایید پیامکی نامعتبر است.";
        setServerError(msg);
        toast.error(msg);
        return;
      }

      completeAuthSession(data.token, data.record, Boolean(data.isAdmin));
    } catch {
      const msg = "خطا در تایید کد پیامکی.";
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // ۳. ارسال کد و تغییر رمز عبور در فراموشی رمز
  const handleSendForgotSms = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await requestSmsCode(forgotPhone, "reset_password");
    if (ok) {
      setForgotStep("reset");
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setServerError("");
    setServerSuccess("");

    const cleanPhone = normalizeDigitsClient(forgotPhone).trim();
    const cleanCode = normalizeDigitsClient(forgotCode)
      .replace(/\s/g, "")
      .trim();

    if (!/^\d{5}$/.test(cleanCode)) {
      setServerError("کد تایید پیامکی باید دقیقاً ۵ رقم باشد.");
      return;
    }
    if (newPassword.length < 8) {
      setServerError("رمز عبور جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      setServerError("تکرار رمز عبور جدید با رمز اصلی مطابقت ندارد.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/auth-api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          code: cleanCode,
          newPassword,
          newPasswordConfirm,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        const msg = data.message || "تغییر رمز عبور انجام نشد.";
        setServerError(msg);
        toast.error(msg);
        return;
      }

      toast.success("رمز عبور جدید با موفقیت ثبت شد. اکنون وارد شوید.");
      setIdentifier(cleanPhone);
      setPassword("");
      setMode("password");
      setForgotStep("phone");
      setServerSuccess(
        "رمز عبور شما با موفقیت تغییر یافت. اکنون با رمز جدید وارد حساب خود شوید.",
      );
    } catch {
      const msg = "خطا در بازیابی رمز عبور.";
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center pt-28 sm:pt-32 pb-16 px-4 bg-[#FAF8F5] dark:bg-[#120306] font-sans transition-colors duration-300 relative overflow-hidden"
      dir="rtl"
    >
      {/* پس‌زمینه تزئینی لوکس */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-[#DFB76C]/15 dark:bg-[#DFB76C]/8 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-72 w-72 rounded-full bg-[#6E1226]/10 dark:bg-[#6E1226]/20 blur-3xl" />
      </div>

      <div className="max-w-md w-full p-7 sm:p-9 rounded-[2rem] sm:rounded-[2.5rem] border border-[#3B0B14]/15 dark:border-[#DFB76C]/30 bg-white/95 dark:bg-[#1C080E]/95 backdrop-blur-md shadow-[0_20px_50px_rgba(59,11,20,0.08)] dark:shadow-[0_25px_60px_rgba(0,0,0,0.55)] relative overflow-hidden z-10">
        {/* نوار طلایی بالای کارت */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-[#DFB76C] to-transparent" />
        {/* المان تزئینی پس‌زمینه کارت */}
        <div className="absolute -top-12 -left-12 w-36 h-36 bg-[#6E1226]/5 dark:bg-[#DFB76C]/10 rounded-full blur-2xl pointer-events-none" />

        {/* Logo & Header */}
        <div className="flex flex-col items-center mb-6 relative z-10">
          <div className="w-16 h-16 rounded-2xl bg-[#FAF5EE] dark:bg-[#140508] border border-[#3B0B14]/15 dark:border-[#DFB76C]/35 flex items-center justify-center mb-3.5 shadow-xs">
            <SarvIcon />
          </div>
          <h1 className="text-2xl font-extrabold text-center text-[#3B0B14] dark:text-white font-heading">
            {mode === "password"
              ? "ورود به گالری طلا پرنا زر"
              : mode === "sms_login"
                ? "ورود سریع با کد پیامکی"
                : "بازیابی و تغییر رمز عبور"}
          </h1>
          <p className="text-xs mt-1.5 text-[#6E1226] dark:text-[#DFB76C] font-bold flex items-center gap-1">
            <Sparkles size={13} />
            <span>مثل زر بدرخش</span>
          </p>
        </div>

        {/* تب سوییچر روش ورود (رمز عبور / کد پیامکی) */}
        {mode !== "forgot_password" && (
          <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#FAF5EE] dark:bg-[#140508] border border-[#3B0B14]/15 dark:border-white/10 mb-6 relative z-10">
            <button
              type="button"
              onClick={() => switchMode("password")}
              className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "password"
                  ? "bg-[#3B0B14] dark:bg-[#DFB76C] text-white dark:text-[#140508] shadow-xs"
                  : "text-[#6E3A44] dark:text-zinc-300 hover:text-[#3B0B14]"
              }`}
            >
              <KeyRound size={14} />
              <span>ورود با رمز عبور</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode("sms_login")}
              className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "sms_login"
                  ? "bg-[#3B0B14] dark:bg-[#DFB76C] text-white dark:text-[#140508] shadow-xs"
                  : "text-[#6E3A44] dark:text-zinc-300 hover:text-[#3B0B14]"
              }`}
            >
              <MessageSquare size={14} />
              <span>ورود با کد پیامکی</span>
            </button>
          </div>
        )}

        {serverError && (
          <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-3.5 rounded-2xl mb-5 text-xs text-center border border-red-200 dark:border-red-900/50 font-bold shadow-xs relative z-10">
            {serverError}
          </div>
        )}

        {serverSuccess && (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 p-3.5 rounded-2xl mb-5 text-xs text-center border border-emerald-200 dark:border-emerald-900/50 font-bold shadow-xs flex items-center justify-center gap-2 relative z-10">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{serverSuccess}</span>
          </div>
        )}

        {/* =====================================================
            حالت ۱: ورود با رمز عبور
        ===================================================== */}
        {mode === "password" && (
          <form
            onSubmit={handlePasswordLogin}
            className="space-y-4 relative z-10"
          >
            <div>
              <label className="block text-xs font-bold mb-2 text-[#3B0B14] dark:text-zinc-200">
                ایمیل یا شماره موبایل
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full p-3.5 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-medium"
                placeholder="09123456789 یا email@example.com"
                dir="ltr"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-bold text-[#3B0B14] dark:text-zinc-200">
                  رمز عبور
                </label>
                <button
                  type="button"
                  onClick={() => switchMode("forgot_password")}
                  className="text-[11px] font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline cursor-pointer"
                >
                  فراموشی رمز عبور؟
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full p-3.5 pl-11 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-medium"
                  placeholder="••••••••"
                  dir="ltr"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E3A44] dark:text-zinc-400 hover:text-[#3B0B14] dark:hover:text-white transition-colors cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full text-white dark:text-[#140508] font-black py-4 flex justify-center items-center gap-2 rounded-2xl transition-all shadow-md bg-[#3B0B14] dark:bg-[#DFB76C] hover:bg-[#6E1226] dark:hover:bg-[#E6CA7A] disabled:opacity-70 text-sm cursor-pointer mt-2"
            >
              {isLoading && <Loader2 size={18} className="animate-spin" />}
              <span>
                {isLoading ? "در حال ورود..." : "ورود به حساب کاربری"}
              </span>
            </button>
          </form>
        )}

        {/* =====================================================
            حالت ۲: ورود سریع با کد اس‌ام‌اس
        ===================================================== */}
        {mode === "sms_login" && (
          <div className="relative z-10">
            {smsStep === "phone" ? (
              <form onSubmit={handleSendLoginSms} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-2 text-[#3B0B14] dark:text-zinc-200">
                    شماره موبایل ثبت‌نام شده
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      inputMode="tel"
                      maxLength={11}
                      value={smsPhone}
                      onChange={(e) =>
                        setSmsPhone(
                          normalizeDigitsClient(e.target.value).replace(
                            /[^\d]/g,
                            "",
                          ),
                        )
                      }
                      className="w-full p-3.5 pl-11 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-mono font-bold tracking-wider"
                      placeholder="09123456789"
                      dir="ltr"
                      required
                    />
                    <Smartphone
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E1226] dark:text-[#DFB76C]"
                    />
                  </div>
                  <p className="text-[11px] text-[#6E3A44] dark:text-zinc-400 mt-2">
                    کد تایید ۵ رقمی بدون نیاز به رمز عبور به شماره موبایل شما
                    پیامک می‌شود.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full text-white dark:text-[#140508] font-black py-4 flex justify-center items-center gap-2 rounded-2xl transition-all shadow-md bg-[#3B0B14] dark:bg-[#DFB76C] hover:bg-[#6E1226] dark:hover:bg-[#E6CA7A] disabled:opacity-70 text-sm cursor-pointer"
                >
                  {isLoading && <Loader2 size={18} className="animate-spin" />}
                  <span>ارسال کد تایید پیامکی</span>
                  <ArrowLeft size={16} />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyLoginSms} className="space-y-4">
                <div className="bg-[#FAF5EE] dark:bg-[#140508] p-3.5 rounded-2xl border border-[#3B0B14]/10 dark:border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-[#6E3A44] dark:text-zinc-400 block">
                      کد تایید پیامک شده به:
                    </span>
                    <span
                      className="text-sm font-mono font-black text-[#3B0B14] dark:text-white"
                      dir="ltr"
                    >
                      {smsPhone}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSmsStep("phone");
                      setServerError("");
                      setServerSuccess("");
                    }}
                    className="text-[11px] font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline cursor-pointer"
                  >
                    ویرایش شماره
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-2 text-[#3B0B14] dark:text-zinc-200">
                    کد تایید ۵ رقمی پیامکی
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={5}
                    value={smsCode}
                    onChange={(e) =>
                      setSmsCode(
                        normalizeDigitsClient(e.target.value).replace(
                          /[^\d]/g,
                          "",
                        ),
                      )
                    }
                    placeholder="-----"
                    className="w-full p-4 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-center text-xl tracking-[0.75em] font-mono font-black"
                    dir="ltr"
                    required
                  />
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  {resendCooldown > 0 ? (
                    <span className="text-[#6E3A44] dark:text-zinc-400 font-medium">
                      ارسال مجدد کد تا {resendCooldown.toLocaleString("fa-IR")}{" "}
                      ثانیه دیگر
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => void requestSmsCode(smsPhone, "login")}
                      className="inline-flex items-center gap-1 font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      <span>ارسال مجدد کد پیامکی</span>
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full text-white dark:text-[#140508] font-black py-4 flex justify-center items-center gap-2 rounded-2xl transition-all shadow-md bg-[#3B0B14] dark:bg-[#DFB76C] hover:bg-[#6E1226] dark:hover:bg-[#E6CA7A] disabled:opacity-70 text-sm cursor-pointer"
                >
                  {isLoading && <Loader2 size={18} className="animate-spin" />}
                  <span>
                    {isLoading ? "در حال بررسی..." : "تایید کد و ورود"}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* =====================================================
            حالت ۳: فراموشی و بازیابی رمز عبور با کد اس‌ام‌اس
        ===================================================== */}
        {mode === "forgot_password" && (
          <div className="relative z-10 space-y-4">
            <button
              type="button"
              onClick={() => switchMode("password")}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline cursor-pointer"
            >
              <ArrowRight size={14} />
              <span>بازگشت به صفحه ورود</span>
            </button>

            {forgotStep === "phone" ? (
              <form onSubmit={handleSendForgotSms} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-2 text-[#3B0B14] dark:text-zinc-200">
                    شماره موبایل حساب کاربری
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={11}
                    value={forgotPhone}
                    onChange={(e) =>
                      setForgotPhone(
                        normalizeDigitsClient(e.target.value).replace(
                          /[^\d]/g,
                          "",
                        ),
                      )
                    }
                    className="w-full p-3.5 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-mono font-bold tracking-wider"
                    placeholder="09123456789"
                    dir="ltr"
                    required
                  />
                  <p className="text-[11px] text-[#6E3A44] dark:text-zinc-400 mt-2">
                    کد بازیابی رمز عبور به شماره موبایل ثبت‌شده شما پیامک خواهد
                    شد.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full text-white dark:text-[#140508] font-black py-4 flex justify-center items-center gap-2 rounded-2xl transition-all shadow-md bg-[#3B0B14] dark:bg-[#DFB76C] hover:bg-[#6E1226] dark:hover:bg-[#E6CA7A] disabled:opacity-70 text-sm cursor-pointer"
                >
                  {isLoading && <Loader2 size={18} className="animate-spin" />}
                  <span>ارسال کد بازیابی رمز عبور</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="bg-[#FAF5EE] dark:bg-[#140508] p-3.5 rounded-2xl border border-[#3B0B14]/10 dark:border-white/10 flex items-center justify-between">
                  <span
                    className="text-xs font-mono font-bold text-[#3B0B14] dark:text-white"
                    dir="ltr"
                  >
                    {forgotPhone}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep("phone");
                      setServerError("");
                    }}
                    className="text-[11px] font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline cursor-pointer"
                  >
                    تغییر شماره
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
                    کد تایید ۵ رقمی پیامکی
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={5}
                    value={forgotCode}
                    onChange={(e) =>
                      setForgotCode(
                        normalizeDigitsClient(e.target.value).replace(
                          /[^\d]/g,
                          "",
                        ),
                      )
                    }
                    placeholder="-----"
                    className="w-full p-3.5 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-center text-lg tracking-[0.75em] font-mono font-black"
                    dir="ltr"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
                    رمز عبور جدید (حداقل ۸ کاراکتر)
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full p-3.5 pl-11 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-medium"
                      placeholder="حداقل ۸ کاراکتر"
                      dir="ltr"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E3A44] dark:text-zinc-400 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showNewPassword ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
                    تکرار رمز عبور جدید
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPasswordConfirm ? "text" : "password"}
                      value={newPasswordConfirm}
                      onChange={(e) => setNewPasswordConfirm(e.target.value)}
                      className="w-full p-3.5 pl-11 border border-[#3B0B14]/20 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-medium"
                      placeholder="تکرار رمز عبور"
                      dir="ltr"
                      required
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowNewPasswordConfirm(!showNewPasswordConfirm)
                      }
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E3A44] dark:text-zinc-400 cursor-pointer"
                      tabIndex={-1}
                    >
                      {showNewPasswordConfirm ? (
                        <EyeOff size={18} />
                      ) : (
                        <Eye size={18} />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-[11px]">
                  {resendCooldown > 0 ? (
                    <span className="text-[#6E3A44] dark:text-zinc-400">
                      ارسال مجدد کد تا {resendCooldown.toLocaleString("fa-IR")}{" "}
                      ثانیه دیگر
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() =>
                        void requestSmsCode(forgotPhone, "reset_password")
                      }
                      className="inline-flex items-center gap-1 font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      <span>ارسال مجدد کد بازیابی</span>
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full text-white dark:text-[#140508] font-black py-4 flex justify-center items-center gap-2 rounded-2xl transition-all shadow-md bg-[#3B0B14] dark:bg-[#DFB76C] hover:bg-[#6E1226] dark:hover:bg-[#E6CA7A] disabled:opacity-70 text-sm cursor-pointer"
                >
                  {isLoading && <Loader2 size={18} className="animate-spin" />}
                  <span>ثبت رمز عبور جدید و ورود</span>
                </button>
              </form>
            )}
          </div>
        )}

        <p className="text-center text-xs mt-6 text-[#6E3A44] dark:text-zinc-400 relative z-10 font-medium">
          هنوز به جمع ما نپیوسته‌اید؟{" "}
          <Link
            href={
              searchParams.get("redirect")?.startsWith("/") &&
              !searchParams.get("redirect")?.startsWith("//")
                ? `/register?redirect=${encodeURIComponent(searchParams.get("redirect") || "")}`
                : "/register"
            }
            className="font-bold text-[#6E1226] dark:text-[#DFB76C] hover:text-[#3B0B14] dark:hover:text-white transition-colors underline underline-offset-4"
          >
            ثبت‌نام در پرنا زر
          </Link>
        </p>

        <div className="mt-5 pt-4 border-t border-[#3B0B14]/10 dark:border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-[#6E3A44]/80 dark:text-zinc-400 relative z-10">
          <ShieldCheck
            size={14}
            className="text-emerald-600 dark:text-emerald-400"
          />
          <span>ورود امن با رمز عبور یا کد تایید یک‌بارمصرف پیامکی</span>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#120306] flex items-center justify-center">
          <Loader2
            className="animate-spin text-[#3B0B14] dark:text-[#DFB76C]"
            size={32}
          />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
