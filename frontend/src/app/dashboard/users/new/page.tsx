"use client";

import { ArrowRight, Loader2, Save, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { pb } from "@/lib/pocketbase";

export default function NewDashboardUserPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    nationalId: "",
    password: "",
    role: "user" as "user" | "admin",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || form.password.length < 8) {
      toast.error("نام، ایمیل معتبر و رمز عبور حداقل ۸ کاراکتری الزامی است.");
      return;
    }

    setSaving(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (pb.authStore.token) {
        headers.Authorization = `Bearer ${pb.authStore.token}`;
      }

      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers,
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "ثبت مشتری جدید انجام نشد.");
      }

      toast.success(data.message || "مشتری جدید با موفقیت ثبت شد.");
      router.push("/dashboard/users");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "خطا در ثبت مشتری جدید.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir="rtl" className="mx-auto max-w-3xl space-y-6 font-sans">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon" className="rounded-2xl">
            <Link href="/dashboard/users">
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-black text-[#3B0B14] sm:text-2xl dark:text-zinc-100">
              ثبت مشتری جدید
            </h1>
            <p className="text-xs text-[#6E3A44] dark:text-zinc-400">
              ایجاد پرونده خریدار جدید در سیستم مشتریان گالری طلا پرنا زر
            </p>
          </div>
        </div>
      </div>

      <Card className="rounded-3xl border-[#3B0B14]/15 dark:border-white/10 dark:bg-[#1C080E]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-black text-[#3B0B14] dark:text-zinc-100">
            <UserPlus className="h-5 w-5 text-[#8B142D] dark:text-[#DFB76C]" />
            <span>مشخصات حساب کاربری</span>
          </CardTitle>
          <CardDescription className="text-xs">
            تمامی فیلدهای ضروری را با دقت تکمیل کنید.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  نام و نام خانوادگی *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="مثال: سارا محمدی"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  شماره موبایل
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="09123456789"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  ایمیل *
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="customer@example.com"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  کد ملی (۱۰ رقم)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={10}
                  value={form.nationalId}
                  onChange={(e) =>
                    setForm({ ...form, nationalId: e.target.value })
                  }
                  placeholder="0012345678"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  رمز عبور اولیه (حداقل ۸ کاراکتر) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  dir="ltr"
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  نقش کاربری
                </label>
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      role: e.target.value === "admin" ? "admin" : "user",
                    })
                  }
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                >
                  <option value="user">مشتری عادی</option>
                  <option value="admin">مدیر سیستم</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-[#3B0B14]/10 dark:border-white/10">
              <Button asChild type="button" variant="outline">
                <Link href="/dashboard/users">بازگشت</Link>
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="gap-2 bg-[#3B0B14] text-white hover:bg-[#8B142D] dark:bg-[#DFB76C] dark:text-[#140508]"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{saving ? "در حال ثبت..." : "ثبت پرونده مشتری"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
