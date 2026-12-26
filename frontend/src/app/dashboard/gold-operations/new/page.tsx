"use client";

import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Loader2,
  Scale,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { recordAuditLogClient } from "@/lib/audit-client";
import { getGoldGramPrice } from "@/lib/product-detail";

export default function NewGoldOperationPage() {
  const router = useRouter();
  const [goldRate18K, setGoldRate18K] = useState<number>(25658600);
  const [saving, setSaving] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [weight, setWeight] = useState("");
  const [karat750, setKarat750] = useState("750");
  const [deductionPercent, setDeductionPercent] = useState("1.5");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    void getGoldGramPrice().then((rate) => {
      if (rate > 0) setGoldRate18K(rate);
    });
  }, []);

  const calc = useMemo(() => {
    const rawWeight = Number(weight) || 0;
    const assay = Number(karat750) || 750;
    const fee = Math.max(0, Number(deductionPercent) || 0);

    const equivalentWeight750 = rawWeight > 0 ? (rawWeight * assay) / 750 : 0;
    const netWeight750 = equivalentWeight750 * (1 - fee / 100);
    const totalPayable = Math.round(netWeight750 * goldRate18K);

    return {
      equivalentWeight750,
      netWeight750,
      totalPayable,
    };
  }, [weight, karat750, deductionPercent, goldRate18K]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || calc.netWeight750 <= 0) {
      toast.error("لطفاً نام فروشنده و وزن معتبر طلا را وارد کنید.");
      return;
    }

    setSaving(true);
    try {
      await recordAuditLogClient({
        category: "price",
        title: `خرید طلای متفرقه از ${customerName.trim()}`,
        description: `خرید ${Number(weight).toFixed(2)} گرم طلا با عیار ${karat750} (معادل خالص ${calc.netWeight750.toFixed(2)} گرم ۱۸ عیار) به مبلغ ${calc.totalPayable.toLocaleString("fa-IR")} تومان.`,
        level: "info",
        targetType: "gold_operation",
        metadata: {
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          rawWeight: Number(weight),
          karat: Number(karat750),
          equivalentWeight750: Number(calc.equivalentWeight750.toFixed(3)),
          netWeight750: Number(calc.netWeight750.toFixed(3)),
          goldRate18K,
          totalPayable: calc.totalPayable,
          notes: notes.trim(),
        },
      });

      toast.success("عملیات خرید و سنجش طلای متفرقه با موفقیت ثبت شد.");
      router.push("/dashboard");
    } catch {
      toast.error("ثبت عملیات با خطا مواجه شد.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir="rtl" className="mx-auto max-w-3xl space-y-6 font-sans">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="icon" className="rounded-2xl">
          <Link href="/dashboard">
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-black text-[#3B0B14] sm:text-2xl dark:text-zinc-100">
            خرید طلای متفرقه و سنجش عیار
          </h1>
          <p className="text-xs text-[#6E3A44] dark:text-zinc-400">
            محاسبه وزن معادل ۷۵۰، کسر کارمزد خرید و ثبت سند تسویه در گزارش‌های
            گالری
          </p>
        </div>
      </div>

      <Card className="rounded-3xl border-[#3B0B14]/15 dark:border-white/10 dark:bg-[#1C080E]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-black text-[#3B0B14] dark:text-zinc-100">
            <Scale className="h-5 w-5 text-[#8B142D] dark:text-[#DFB76C]" />
            <span>فرم سنجش و تسویه طلای متفرقه</span>
          </CardTitle>
          <CardDescription className="text-xs">
            مظنه لحظه‌ای طلای ۱۸ عیار: {goldRate18K.toLocaleString("fa-IR")}{" "}
            تومان
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  نام فروشنده / مشتری *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="نام و نام خانوادگی"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  شماره تماس فروشنده
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  وزن توزین‌شده (گرم) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  dir="ltr"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder="12.50"
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  عیار سنجش (مبنای ۷۵۰)
                </label>
                <input
                  type="number"
                  min="300"
                  max="999"
                  dir="ltr"
                  value={karat750}
                  onChange={(e) => setKarat750(e.target.value)}
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  درصد کسر معامله / آبکاری (٪)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  dir="ltr"
                  value={deductionPercent}
                  onChange={(e) => setDeductionPercent(e.target.value)}
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-left font-mono outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="font-bold text-[#3B0B14] dark:text-zinc-200">
                  توضیحات فاکتور خرید متفرقه
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="جزئیات آزمایش عیار، شماره کارت تسویه یا توضیحات تکمیلی..."
                  className="w-full rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 outline-none focus:border-[#8B142D] dark:border-white/15 dark:bg-[#140508]"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#DFB76C]/40 bg-[#FAF8F5] p-4 space-y-2 dark:border-white/10 dark:bg-[#140508]">
              <div className="flex items-center gap-2 font-black text-[#8B142D] dark:text-[#DFB76C]">
                <Calculator className="h-4 w-4" />
                <span>محاسبه خودکار تسویه طلا</span>
              </div>
              <div className="flex justify-between">
                <span>وزن معادل ۱۸ عیار (۷۵۰):</span>
                <strong className="font-mono">
                  {calc.equivalentWeight750.toFixed(2)} گرم
                </strong>
              </div>
              <div className="flex justify-between">
                <span>وزن خالص پس از کسر درصد معامله:</span>
                <strong className="font-mono">
                  {calc.netWeight750.toFixed(2)} گرم
                </strong>
              </div>
              <div className="flex justify-between border-t border-[#3B0B14]/10 pt-2 text-sm dark:border-white/10">
                <span className="font-black">مبلغ قابل پرداخت به فروشنده:</span>
                <strong className="font-mono text-[#8B142D] dark:text-[#DFB76C]">
                  {calc.totalPayable.toLocaleString("fa-IR")} تومان
                </strong>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button asChild type="button" variant="outline">
                <Link href="/dashboard">انصراف</Link>
              </Button>
              <Button
                type="submit"
                disabled={saving || calc.netWeight750 <= 0}
                className="gap-2 bg-[#3B0B14] text-white hover:bg-[#8B142D] dark:bg-[#DFB76C] dark:text-[#140508]"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>{saving ? "در حال ثبت..." : "ثبت نهایی عملیات طلا"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
