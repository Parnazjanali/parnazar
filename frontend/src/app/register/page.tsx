"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Cookies from "js-cookie";
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";
import { pb } from "@/lib/pocketbase";

function normalizeDigitsClient(val: string): string {
  const persian = "۰۱۲۳۴۵۶۷۸۹";
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  return val
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)));
}

function normalizePhoneInput(val: string): string {
  const digits = normalizeDigitsClient(val).replace(/[\s\-()]/g, "");
  if (digits.startsWith("+98")) return `0${digits.slice(3)}`;
  if (digits.startsWith("0098")) return `0${digits.slice(4)}`;
  if (digits.startsWith("98") && digits.length === 12)
    return `0${digits.slice(2)}`;
  if (digits.startsWith("9") && digits.length === 10) return `0${digits}`;
  return digits;
}

const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, { message: "نام و نام خانوادگی باید حداقل ۲ حرف باشد" }),
    email: z
      .string()
      .trim()
      .transform((v) => normalizeDigitsClient(v).toLowerCase())
      .pipe(z.string().email({ message: "ایمیل وارد شده نامعتبر است" })),
    phone: z
      .string()
      .trim()
      .transform((v) => normalizePhoneInput(v))
      .refine((v) => /^09\d{9}$/.test(v), {
        message:
          "شماره موبایل باید ۱۱ رقم بوده و با ۰۹ آغاز شود (مثال: 09123456789)",
      }),
    password: z
      .string()
      .min(8, { message: "رمز عبور باید حداقل ۸ کاراکتر باشد" }),
    passwordConfirm: z
      .string()
      .min(1, { message: "تکرار رمز عبور الزامی است" }),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: "تکرار رمز عبور با رمز اصلی همخوانی ندارد",
    path: ["passwordConfirm"],
  });

type RegisterFormData = z.infer<typeof registerSchema>;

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

function getPasswordStrength(pw: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
  color: string;
  width: string;
} {
  if (!pw) return { level: 0, label: "", color: "", width: "0%" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) score++;
  if (pw.length >= 10 && /[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 1) {
    return { level: 1, label: "ضعیف", color: "bg-rose-500", width: "33%" };
  }
  if (score === 2) {
    return { level: 2, label: "متوسط", color: "bg-amber-500", width: "66%" };
  }
  return { level: 3, label: "قوی", color: "bg-emerald-500", width: "100%" };
}

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");

  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const watchedPassword = watch("password") || "";
  const strength = getPasswordStrength(watchedPassword);

  const onSubmit = async (data: RegisterFormData) => {
    setIsLoading(true);
    setServerError("");

    try {
      const res = await fetch("/auth-api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name.trim(),
          email: data.email,
          phone: data.phone,
          password: data.password,
          passwordConfirm: data.passwordConfirm,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.success) {
        const msg =
          payload?.message || "خطا در ثبت‌نام. لطفاً اطلاعات را بررسی کنید.";
        setServerError(msg);
        toast.error(msg);
        return;
      }

      pb.authStore.save(payload.token, payload.record);
      const cookieString = pb.authStore.exportToCookie({ httpOnly: false });
      Cookies.set("pb_auth", cookieString, {
        expires: 7,
        path: "/",
        sameSite: "lax",
        secure:
          typeof window !== "undefined" &&
          window.location.protocol === "https:",
      });

      toast.success("ثبت‌نام با موفقیت انجام شد! به گالری پرنا زر خوش آمدید.");

      if (redirectParam?.startsWith("/") && !redirectParam.startsWith("//")) {
        router.replace(redirectParam);
      } else {
        router.replace("/");
      }
      router.refresh();
    } catch {
      const msg = "خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.";
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const loginHref =
    redirectParam?.startsWith("/") && !redirectParam.startsWith("//")
      ? `/login?redirect=${encodeURIComponent(redirectParam)}`
      : "/login";

  return (
    <div
      className="min-h-screen flex items-center justify-center pt-28 sm:pt-32 pb-16 px-4 bg-[#FAF8F5] dark:bg-[#120306] text-[#3B0B14] dark:text-white font-sans transition-colors duration-300 relative overflow-hidden"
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

        {/* Logo & Header */}
        <div className="flex flex-col items-center mb-7 relative z-10">
          <div className="w-16 h-16 rounded-2xl bg-[#FAF5EE] dark:bg-[#140508] border border-[#3B0B14]/15 dark:border-[#DFB76C]/35 flex items-center justify-center mb-3.5 shadow-xs">
            <SarvIcon />
          </div>
          <h1 className="text-2xl font-extrabold text-center text-[#3B0B14] dark:text-white font-heading">
            عضویت در گالری طلا پرنا زر
          </h1>
          <p className="text-xs mt-1.5 text-[#6E1226] dark:text-[#DFB76C] font-bold flex items-center gap-1">
            <Sparkles size={13} />
            <span>مثل زر بدرخش</span>
          </p>
        </div>

        {/* Error Box */}
        {serverError && (
          <div className="p-3.5 rounded-2xl mb-5 text-xs text-center border font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900/50 shadow-xs relative z-10">
            {serverError}
          </div>
        )}

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 relative z-10"
        >
          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
              نام و نام خانوادگی
            </label>
            <div className="relative">
              <input
                {...register("name")}
                type="text"
                autoComplete="name"
                className="w-full p-3.5 pr-11 border border-[#3B0B14]/15 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-sm font-medium"
                placeholder="مثال: سارا محمدی"
              />
              <User
                size={17}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E1226]/70 dark:text-[#DFB76C]/80"
              />
            </div>
            {errors.name && (
              <p className="text-rose-600 dark:text-rose-400 text-[11px] mt-1 font-medium">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
              ایمیل
            </label>
            <div className="relative">
              <input
                {...register("email")}
                type="email"
                autoComplete="email"
                className="w-full p-3.5 pl-11 border border-[#3B0B14]/15 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-medium"
                placeholder="yourmail@example.com"
                dir="ltr"
              />
              <Mail
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E1226]/70 dark:text-[#DFB76C]/80"
              />
            </div>
            {errors.email && (
              <p className="text-rose-600 dark:text-rose-400 text-[11px] mt-1 font-medium">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
              شماره موبایل
            </label>
            <div className="relative">
              <input
                {...register("phone")}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className="w-full p-3.5 pl-11 border border-[#3B0B14]/15 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-mono font-bold tracking-wider"
                placeholder="09123456789"
                dir="ltr"
              />
              <Phone
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E1226]/70 dark:text-[#DFB76C]/80"
              />
            </div>
            {errors.phone && (
              <p className="text-rose-600 dark:text-rose-400 text-[11px] mt-1 font-medium">
                {errors.phone.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
              رمز عبور
            </label>
            <div className="relative">
              <input
                {...register("password")}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                className="w-full p-3.5 pl-11 pr-11 border border-[#3B0B14]/15 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-medium"
                placeholder="حداقل ۸ کاراکتر"
                dir="ltr"
              />
              <Lock
                size={16}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E1226]/70 dark:text-[#DFB76C]/80"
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
            {watchedPassword.length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="h-1.5 w-full rounded-full bg-[#3B0B14]/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${strength.color}`}
                    style={{ width: strength.width }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-bold text-[#6E3A44] dark:text-zinc-400">
                  <span>قدرت رمز عبور:</span>
                  <span>{strength.label}</span>
                </div>
              </div>
            )}
            {errors.password && (
              <p className="text-rose-600 dark:text-rose-400 text-[11px] mt-1 font-medium">
                {errors.password.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5 text-[#3B0B14] dark:text-zinc-200">
              تکرار رمز عبور
            </label>
            <div className="relative">
              <input
                {...register("passwordConfirm")}
                type={showPasswordConfirm ? "text" : "password"}
                autoComplete="new-password"
                className="w-full p-3.5 pl-11 pr-11 border border-[#3B0B14]/15 dark:border-white/15 bg-[#FAF5EE] dark:bg-[#140508] text-[#3B0B14] dark:text-white rounded-2xl focus:border-[#6E1226] dark:focus:border-[#DFB76C] outline-none transition text-left text-sm font-medium"
                placeholder="تکرار رمز عبور"
                dir="ltr"
              />
              <Lock
                size={16}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6E1226]/70 dark:text-[#DFB76C]/80"
              />
              <button
                type="button"
                onClick={() => setShowPasswordConfirm(!showPasswordConfirm)}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E3A44] dark:text-zinc-400 hover:text-[#3B0B14] dark:hover:text-white transition-colors cursor-pointer"
                tabIndex={-1}
              >
                {showPasswordConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.passwordConfirm && (
              <p className="text-rose-600 dark:text-rose-400 text-[11px] mt-1 font-medium">
                {errors.passwordConfirm.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full text-white dark:text-[#140508] font-black py-4 rounded-2xl flex justify-center items-center gap-2 transition-all shadow-md bg-[#3B0B14] dark:bg-[#DFB76C] hover:bg-[#6E1226] dark:hover:bg-[#E6CA7A] disabled:opacity-70 disabled:cursor-not-allowed text-sm mt-2 cursor-pointer"
          >
            {isLoading && <Loader2 size={18} className="animate-spin" />}
            {isLoading ? "در حال ثبت اطلاعات..." : "ثبت‌نام و عضویت در پرنا زر"}
          </button>
        </form>

        <p className="text-center text-xs mt-6 text-[#6E3A44] dark:text-zinc-400 relative z-10 font-medium">
          قبلاً ثبت‌نام کرده‌اید؟{" "}
          <Link
            href={loginHref}
            className="font-bold text-[#6E1226] dark:text-[#DFB76C] hover:text-[#3B0B14] dark:hover:text-white transition-colors underline underline-offset-4"
          >
            وارد شوید
          </Link>
        </p>

        <div className="mt-5 pt-4 border-t border-[#3B0B14]/10 dark:border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-[#6E3A44]/80 dark:text-zinc-400">
          <ShieldCheck
            size={14}
            className="text-emerald-600 dark:text-emerald-400"
          />
          <span>اطلاعات شما به‌صورت رمزنگاری‌شده در پرنا زر نگهداری می‌شود</span>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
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
      <RegisterFormContent />
    </Suspense>
  );
}
