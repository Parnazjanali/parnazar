"use client";

import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Coins,
  Layers,
  Loader2,
  Package,
  Plus,
  Save,
  Scale,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type React from "react";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { recordAuditLogClient } from "@/lib/audit-client";
import pb from "@/lib/pocketbase";
import { getMetalGramPrices } from "@/lib/product-detail";
import { calculateDynamicGoldPrice } from "@/lib/products";
import { cn } from "@/lib/utils";

/* =========================================================
   Types
========================================================= */

interface CategoryRecord {
  id: string;
  name: string;
  title?: string;
}

interface CategoryItem {
  id: string;
  name: string;
}

interface LocalVariant {
  id: string;
  weight: string;
  stock: string;
  sku: string;
  is_default: boolean;
}

interface ProductForm {
  title: string;
  metal: "gold" | "silver";
  fixed_price: string;
  sku: string;
  weight: string;
  stock: string;
  karat: string;
  wage_percent: string;
  profit_percent: string;
  tax_percent: string;
  colors: string[];
  lead_time_days: string;
  available_sizes: string;
  description: string;
  short_detail: string;
  isactive: boolean;
}

interface PBError extends Error {
  response?: {
    message: string;
    code: number;
    data: any;
  };
}

const emptyProductForm: ProductForm = {
  title: "",
  metal: "gold",
  fixed_price: "",
  sku: "SRV-",
  weight: "0",
  stock: "1",
  karat: "18",
  wage_percent: "12",
  profit_percent: "7",
  tax_percent: "9",
  colors: ["yellow"],
  lead_time_days: "3",
  available_sizes: "",
  description: "",
  short_detail: "",
  isactive: true,
};

const GOLD_COLORS = [
  { id: "yellow", label: "طلای زرد" },
  { id: "white", label: "طلای سفید" },
  { id: "rose", label: "رزگلد" },
  { id: "mixed", label: "دو رنگ / ترکیبی" },
];

const SILVER_COLORS = [
  { id: "white", label: "نقره‌ای (رودیوم)" },
  { id: "yellow", label: "آبکاری طلایی" },
  { id: "rose", label: "آبکاری رزگلد" },
  { id: "mixed", label: "دو رنگ / ترکیبی" },
];

function parseNumericInput(
  val: string | number | undefined | null,
  fallback = 0,
): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  const raw = String(val ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/,/g, "")
    .replace(/٬/g, "")
    .replace(/٫/g, ".")
    .trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export default function NewProductPage() {
  const router = useRouter();
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<ProductForm>(emptyProductForm);
  const [goldRate, setGoldRate] = useState<number>(25658600);
  const [silverRate, setSilverRate] = useState<number>(350000);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [_isCategoryLoading, setIsCategoryLoading] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [variants, setVariants] = useState<LocalVariant[]>([]);
  const [images, setImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = async () => {
    setIsCategoryLoading(true);
    setError("");
    try {
      const [rates, records] = await Promise.all([
        getMetalGramPrices(),
        pb.collection("categories").getFullList<CategoryRecord>({
          requestKey: null,
          sort: "name",
        }),
      ]);

      if (rates.goldRate > 0) setGoldRate(rates.goldRate);
      if (rates.silverRate > 0) setSilverRate(rates.silverRate);

      const mapped = records
        .map((record) => ({
          id: record.id,
          name: record.name ?? record.title ?? "",
        }))
        .filter((item) => item.name.trim().length > 0)
        .sort((a, b) => a.name.localeCompare(b.name, "fa"));

      setCategories(mapped);
    } catch (err) {
      console.error("Categories load failed:", err);
    } finally {
      setIsCategoryLoading(false);
    }
  };

  const generateSku = async (metalOverride?: "gold" | "silver") => {
    const activeMetal = metalOverride ?? form.metal;
    const prefix = activeMetal === "silver" ? "SLV" : "GLD";
    try {
      const existing = await pb
        .collection("products")
        .getFullList({ fields: "sku" });
      let maxNum = 1000;
      const pattern = new RegExp(`^${prefix}-(\\d+)$`, "i");
      for (const item of existing) {
        const match = String(item.sku || "").match(pattern);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
      setForm((current) => ({ ...current, sku: `${prefix}-${maxNum + 1}` }));
    } catch {
      const fallback = Math.floor(1001 + Math.random() * 8999);
      setForm((current) => ({ ...current, sku: `${prefix}-${fallback}` }));
    }
  };

  useEffect(() => {
    void loadData();
    void generateSku();
  }, []);

  const updateForm = <K extends keyof ProductForm>(
    key: K,
    value: ProductForm[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleColor = (colorId: string) => {
    setForm((current) => {
      const exists = current.colors.includes(colorId);
      if (exists) {
        if (current.colors.length === 1) return current;
        return {
          ...current,
          colors: current.colors.filter((c) => c !== colorId),
        };
      } else {
        return { ...current, colors: [...current.colors, colorId] };
      }
    });
  };

  const handleMetalSwitch = (nextMetal: "gold" | "silver") => {
    setForm((current) => ({
      ...current,
      metal: nextMetal,
      karat: nextMetal === "silver" ? "925" : "18",
      wage_percent: nextMetal === "silver" ? "25" : "12",
      colors: nextMetal === "silver" ? ["white"] : ["yellow"],
      sku: current.sku
        ? current.sku.replace(/^(GLD|SLV|Pr)-/i, nextMetal === "silver" ? "SLV-" : "GLD-")
        : nextMetal === "silver"
          ? "SLV-1001"
          : "GLD-1001",
    }));
    void generateSku(nextMetal);
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      setError("نام دسته‌بندی نمی‌تواند خالی باشد.");
      return;
    }

    setIsAddingCategory(true);
    setError("");
    try {
      const created = await pb.collection("categories").create({
        name: newCategoryName.trim(),
      });

      await loadData();
      setCategoryIds((prev) => [...prev, created.id]);
      setNewCategoryName("");
      setIsCategoryModalOpen(false);
      setSuccess("دسته‌بندی جدید با موفقیت افزوده شد.");
    } catch (err) {
      console.error("Add category failed:", err);
      setError("خطا در ثبت دسته‌بندی جدید.");
    } finally {
      setIsAddingCategory(false);
    }
  };

  const removeCategory = (catId: string) => {
    setCategoryIds((prev) => prev.filter((id) => id !== catId));
  };

  const addVariant = () => {
    setVariants((prev) => {
      const nextIndex = prev.length + 1;
      const baseSku = form.sku.trim() || "SRV-001";
      const newVariant: LocalVariant = {
        id: Math.random().toString(36).substring(2, 9),
        weight: form.weight ? String(form.weight) : "",
        stock: form.stock ? String(form.stock) : "1",
        sku: `${baseSku}-V${nextIndex}`,
        is_default: prev.length === 0,
      };
      return [...prev, newVariant];
    });
  };

  const updateVariant = <K extends keyof LocalVariant>(
    id: string,
    key: K,
    value: LocalVariant[K],
  ) => {
    setVariants((prev) =>
      prev.map((v) => {
        if (key === "is_default" && value === true) {
          return { ...v, is_default: v.id === id };
        }
        if (v.id === id) {
          return { ...v, [key]: value };
        }
        return v;
      }),
    );
  };

  const removeVariant = (id: string) => {
    setVariants((prev) => {
      const filtered = prev.filter((v) => v.id !== id);
      if (filtered.length > 0 && !filtered.some((v) => v.is_default)) {
        filtered[0] = { ...filtered[0], is_default: true };
      }
      return filtered;
    });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      setImages((prev) => [...prev, ...selectedFiles]);

      const newPreviews = selectedFiles.map((file) =>
        URL.createObjectURL(file),
      );
      setImagePreviews((prev) => [...prev, ...newPreviews]);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => {
      const targetUrl = prev[index];
      if (targetUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(targetUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  // Live Price Calculation Preview
  const livePricePreview = useMemo(() => {
    const fixedVal = parseNumericInput(form.fixed_price, 0);
    const w = parseNumericInput(form.weight, 0);
    const activeRate = form.metal === "silver" ? silverRate : goldRate;
    if (fixedVal <= 0 && (w <= 0 || !activeRate || activeRate <= 0))
      return null;

    return calculateDynamicGoldPrice(
      {
        weight: w,
        karat: parseNumericInput(
          form.karat,
          form.metal === "silver" ? 925 : 18,
        ),
        wage_percent: parseNumericInput(form.wage_percent, 0),
        profit_percent:
          form.profit_percent.trim() === ""
            ? 7
            : parseNumericInput(form.profit_percent, 7),
        tax_percent:
          form.tax_percent.trim() === ""
            ? 9
            : parseNumericInput(form.tax_percent, 9),
        metal: form.metal,
        fixed_price: fixedVal > 0 ? fixedVal : null,
      },
      goldRate,
      silverRate,
    );
  }, [
    form.weight,
    form.karat,
    form.wage_percent,
    form.profit_percent,
    form.tax_percent,
    form.metal,
    form.fixed_price,
    goldRate,
    silverRate,
  ]);

  const triggerSubmit = () => {
    const formElement = document.getElementById("product-form");
    if (formElement) {
      (formElement as HTMLFormElement).requestSubmit();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.title.trim()) {
      setError("لطفاً نام محصول را وارد کنید.");
      return;
    }

    const fixedVal = parseNumericInput(form.fixed_price, 0);
    let mainWeight = parseNumericInput(form.weight, 0);
    let mainStock = parseNumericInput(form.stock, 0);
    const prefix = form.metal === "silver" ? "SLV" : "SRV";
    let mainSku =
      form.sku.trim() || `${prefix}-${Math.floor(100 + Math.random() * 900)}`;

    if (variants.length > 0) {
      for (const v of variants) {
        if (parseNumericInput(v.weight, 0) <= 0) {
          setError(
            "وزن تمامی تنوع‌های وزنی (Variants) باید بزرگ‌تر از صفر باشد.",
          );
          return;
        }
      }
      const defaultVariant = variants.find((v) => v.is_default) || variants[0];
      mainWeight = parseNumericInput(defaultVariant.weight, 0);
      mainStock = parseNumericInput(defaultVariant.stock, 0);
      if (defaultVariant.sku.trim()) {
        mainSku = defaultVariant.sku.trim();
      }
    }

    if (fixedVal <= 0 && mainWeight <= 0) {
      setError(
        "برای محاسبه قیمت بر اساس نرخ لحظه‌ای، وزن محصول باید بزرگ‌تر از صفر باشد؛ یا مبلغ «قیمت مقطوع / دستی» را به تومان وارد کنید.",
      );
      return;
    }

    setIsSaving(true);

    try {
      const productPayload: Record<string, unknown> = {
        title: form.title.trim(),
        metal: form.metal,
        fixed_price: Math.max(fixedVal, 0),
        sku: mainSku,
        weight: mainWeight,
        stock: mainStock,
        karat: parseNumericInput(
          form.karat,
          form.metal === "silver" ? 925 : 18,
        ),
        wage_percent:
          form.wage_percent.trim() === ""
            ? 0
            : parseNumericInput(form.wage_percent, 0),
        profit_percent:
          form.profit_percent.trim() === ""
            ? 7
            : parseNumericInput(form.profit_percent, 7),
        tax_percent:
          form.tax_percent.trim() === ""
            ? 9
            : parseNumericInput(form.tax_percent, 9),
        colour: form.colors.join(","),
        lead_time_days: parseNumericInput(form.lead_time_days, 3),
        available_sizes: form.available_sizes.trim(),
        description: form.description.trim(),
        short_detail: form.short_detail.trim(),
        isactive: form.isactive,
      };

      if (categoryIds.length > 0) {
        productPayload.category = categoryIds;
      }

      const createdProduct = await pb
        .collection("products")
        .create(productPayload);

      // ثبت خودکار لاگ رویداد
      void recordAuditLogClient({
        category: "stock",
        title: `افزودن محصول جدید: ${form.title.trim()}`,
        description: `محصول جدید «${form.title.trim()}» با وزن پایه ${mainWeight} گرم و اجرت ${productPayload.wage_percent}٪ در سامانه ثبت گردید.`,
        level: "info",
        targetId: createdProduct.id,
        targetType: "product",
        metadata: {
          title: form.title.trim(),
          weight: mainWeight,
          wage_percent: productPayload.wage_percent,
          stock: mainStock,
        },
      });

      const variantsToSave =
        variants.length > 0
          ? variants
              .map((v) => ({
                product: createdProduct.id,
                weight: parseNumericInput(v.weight, 0),
                stock: parseNumericInput(v.stock, 0),
                sku: v.sku.trim() || mainSku,
                is_default: Boolean(v.is_default),
              }))
              .filter((v) => v.weight > 0)
          : mainWeight > 0
            ? [
                {
                  product: createdProduct.id,
                  weight: mainWeight,
                  stock: mainStock,
                  sku: mainSku,
                  is_default: true,
                },
              ]
            : [];

      for (const variantData of variantsToSave) {
        await pb.collection("product_variants").create(variantData);
      }

      if (images.length > 0) {
        const fd = new FormData();
        images.forEach((file) => {
          fd.append("images", file);
        });
        await pb.collection("products").update(createdProduct.id, fd);
      }

      setSuccess("محصول و تنوع‌های وزنی با موفقیت ذخیره شدند.");

      setForm(emptyProductForm);
      setVariants([]);
      setCategoryIds([]);
      setImages([]);
      setImagePreviews([]);
      if (imageInputRef.current) imageInputRef.current.value = "";

      window.setTimeout(() => {
        router.push("/dashboard/products");
      }, 1000);
    } catch (err) {
      console.error("PocketBase create product error:", err);
      const typedErr = err as PBError;
      const responseMessage =
        typedErr?.response?.message ||
        typedErr?.message ||
        "خطای ناشناخته در ارتباط با سرور";
      setError(`خطا در ثبت اطلاعات: ${responseMessage}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#FDF8F9] px-4 py-6 font-sans text-[#3B0B14] sm:px-6 lg:px-8 dark:bg-[#140508] dark:text-zinc-100"
    >
      {/* Top Bar Navigation */}
      <div className="mx-auto mb-8 flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
          <Button
            asChild
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-2xl dark:border-white/10 dark:bg-[#1C080E]"
          >
            <Link href="/dashboard/products">
              <ArrowRight className="h-5 w-5" />
            </Link>
          </Button>

          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-xl sm:text-3xl font-black tracking-tight text-[#3B0B14] dark:text-zinc-100">
              <span>ثبت محصول جدید</span>
              <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded-xl bg-[#8B142D]/10 px-2.5 py-1 text-xs font-black text-[#8B142D] border border-[#8B142D]/20 dark:bg-[#DFB76C]/10 dark:text-[#DFB76C] dark:border-[#DFB76C]/20">
                پرنا زر
              </span>
            </h1>
            <p className="mt-1 text-xs text-[#6E3A44] dark:text-zinc-400 leading-relaxed">
              مشخصات فلز، زیرساخت وزنی، عیار، درصد اجرت، رنگ‌ها و دسته‌بندی کالا
              را تنظیم کنید.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <Button
            variant="default"
            size="default"
            onClick={triggerSubmit}
            disabled={isSaving}
            className="gap-2"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>ذخیره نهایی محصول</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-auto mb-6 flex max-w-7xl items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-rose-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="mx-auto mb-6 flex max-w-7xl items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-700 dark:border-emerald-800/40 dark:bg-emerald-950/40 dark:text-emerald-300">
          <span>{success}</span>
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        </div>
      )}

      <form
        id="product-form"
        onSubmit={handleSubmit}
        className="mx-auto grid max-w-7xl grid-cols-1 gap-8 lg:grid-cols-12"
      >
        {/* Left Column (8 cols): Main Inputs */}
        <div className="space-y-6 lg:col-span-8">
          {/* Section 1: Title & Identity */}
          <Card className="border-[#3B0B14]/12 bg-white/80 p-6 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-black/5 dark:border-white/5">
              <Package className="h-5 w-5 text-[#8B142D] dark:text-[#DFB76C]" />
              <h2 className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
                اطلاعات شناسنامه‌ای کالا
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* نوع فلز (طلا یا نقره) */}
              <div className="sm:col-span-2">
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  جنس فلز محصول{" "}
                  <span className="text-[#8B142D] dark:text-rose-400">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleMetalSwitch("gold")}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-2xl border p-3.5 text-xs font-black transition cursor-pointer",
                      form.metal === "gold"
                        ? "border-[#DFB76C] bg-[#3B0B14] text-[#DFB76C] shadow-sm"
                        : "border-[#3B0B14]/15 bg-[#FDF8F9] text-[#6E3A44] dark:border-white/10 dark:bg-zinc-900/60 dark:text-zinc-300",
                    )}
                  >
                    <Coins className="h-4 w-4" />
                    <span>طلای ۱۸ عیار (۷۵۰)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMetalSwitch("silver")}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-2xl border p-3.5 text-xs font-black transition cursor-pointer",
                      form.metal === "silver"
                        ? "border-slate-300 bg-slate-800 text-white shadow-sm dark:bg-slate-200 dark:text-slate-900"
                        : "border-[#3B0B14]/15 bg-[#FDF8F9] text-[#6E3A44] dark:border-white/10 dark:bg-zinc-900/60 dark:text-zinc-300",
                    )}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>نقره ۹۲۵ استرلینگ</span>
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  نام محصول{" "}
                  <span className="text-[#8B142D] dark:text-rose-400">*</span>
                </label>
                <Input
                  type="text"
                  value={form.title}
                  onChange={(e) => updateForm("title", e.target.value)}
                  placeholder={
                    form.metal === "silver"
                      ? "مثال: انگشتر نقره ۹۲۵ فیروزه نیشابور"
                      : "مثال: گردنبند کارتیه کلاسیک ۱۸ عیار"
                  }
                  className="text-xs font-bold"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  کد کالا (SKU)
                </label>
                <div className="flex items-stretch gap-2">
                  <Input
                    type="text"
                    value={form.sku}
                    onChange={(e) => updateForm("sku", e.target.value)}
                    placeholder={
                      form.metal === "silver" ? "SLV-001" : "SRV-001"
                    }
                    className="font-mono text-xs font-bold"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => generateSku()}
                    className="gap-1 px-3 text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    تولید
                  </Button>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  زمان ساخت و تحویل (روز کاری)
                </label>
                <Input
                  type="number"
                  min="0"
                  value={form.lead_time_days}
                  onChange={(e) => updateForm("lead_time_days", e.target.value)}
                  className="font-mono text-xs font-bold"
                />
              </div>

              {/* سایزها / طول‌های مجاز */}
              <div className="sm:col-span-2">
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  سایزها / طول‌های مجاز (اختیاری — با ویرگول جدا کنید)
                </label>
                <Input
                  type="text"
                  value={form.available_sizes}
                  onChange={(e) =>
                    updateForm("available_sizes", e.target.value)
                  }
                  placeholder="مثال: 40 سانت, 45 سانت, 50 سانت یا 52, 54, 56"
                  className="text-xs font-bold"
                />
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-bold text-[#6E3A44] dark:text-zinc-400">
                    پیشنهاد سریع:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateForm(
                        "available_sizes",
                        "50, 52, 54, 56, 58, 60",
                      )
                    }
                    className="rounded-lg border border-[#3B0B14]/15 bg-[#FAF5EE] px-2.5 py-1 text-[10.5px] font-bold text-[#3B0B14] hover:border-[#8B142D] dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer"
                  >
                    سایز انگشتر
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateForm(
                        "available_sizes",
                        "15 سانت, 16 سانت, 17 سانت, 18 سانت, 19 سانت",
                      )
                    }
                    className="rounded-lg border border-[#3B0B14]/15 bg-[#FAF5EE] px-2.5 py-1 text-[10.5px] font-bold text-[#3B0B14] hover:border-[#8B142D] dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer"
                  >
                    طول دستبند
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateForm(
                        "available_sizes",
                        "40 سانت, 45 سانت, 50 سانت, 55 سانت",
                      )
                    }
                    className="rounded-lg border border-[#3B0B14]/15 bg-[#FAF5EE] px-2.5 py-1 text-[10.5px] font-bold text-[#3B0B14] hover:border-[#8B142D] dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 cursor-pointer"
                  >
                    طول گردنبند
                  </button>
                </div>
              </div>

              {/* Colors Multi-Select */}
              <div className="sm:col-span-2">
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  {form.metal === "silver"
                    ? "رنگ و آبکاری نقره"
                    : "رنگ‌های قابل ساخت طلا"}
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(form.metal === "silver" ? SILVER_COLORS : GOLD_COLORS).map(
                    (color) => {
                      const isSelected = form.colors.includes(color.id);
                      return (
                        <button
                          key={color.id}
                          type="button"
                          onClick={() => toggleColor(color.id)}
                          className={cn(
                            "flex items-center justify-between rounded-2xl border p-3 text-xs font-bold transition cursor-pointer",
                            isSelected
                              ? "border-[#8B142D] bg-[#8B142D]/5 text-[#8B142D] dark:border-[#DFB76C] dark:bg-[#DFB76C]/10 dark:text-[#DFB76C]"
                              : "border-[#3B0B14]/12 bg-[#FDF8F9] text-[#6E3A44] hover:border-[#8B142D]/40 dark:border-white/10 dark:bg-zinc-900/60 dark:text-zinc-300",
                          )}
                        >
                          <span>{color.label}</span>
                          {isSelected && <Check className="h-4 w-4" />}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Section 2: Weight, Karat, Wage & Guild Parameters */}
          <Card className="border-[#3B0B14]/12 bg-white/80 p-6 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-black/5 dark:border-white/5">
              <Scale className="h-5 w-5 text-[#8B142D] dark:text-[#DFB76C]" />
              <h2 className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
                مشخصات وزنی، عیار و درصدهای قیمت‌گذاری
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  {form.metal === "silver"
                    ? "وزن پایه نقره (گرم)"
                    : "وزن پایه طلا (گرم)"}
                </label>
                <Input
                  type="number"
                  step="0.001"
                  min="0"
                  value={form.weight}
                  onChange={(e) => updateForm("weight", e.target.value)}
                  placeholder="0.000"
                  className="font-mono text-xs font-bold"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  {form.metal === "silver"
                    ? "عیار نقره (پیش‌فرض ۹۲۵)"
                    : "عیار طلا (پیش‌فرض ۱۸)"}
                </label>
                <select
                  value={form.karat}
                  onChange={(e) => updateForm("karat", e.target.value)}
                  className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FDF8F9] px-4 py-2.5 text-xs font-bold text-[#3B0B14] outline-none dark:border-white/10 dark:bg-zinc-900/60 dark:text-zinc-100"
                >
                  {form.metal === "silver" ? (
                    <option value="925">۹۲۵ عیار (استرلینگ استاندارد)</option>
                  ) : (
                    <option value="18">۱۸ عیار (۷۵۰)</option>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  تعداد موجود در انبار
                </label>
                <Input
                  type="number"
                  min="0"
                  value={form.stock}
                  onChange={(e) => updateForm("stock", e.target.value)}
                  className="font-mono text-xs font-bold"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  اجرت ساخت کارگاه (درصد ٪)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.wage_percent}
                  onChange={(e) => updateForm("wage_percent", e.target.value)}
                  placeholder="مثال: ۱۲"
                  className="font-mono text-xs font-bold"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  سود گالری (درصد ٪ - مصوب ۷٪)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.profit_percent}
                  onChange={(e) => updateForm("profit_percent", e.target.value)}
                  placeholder="7"
                  className="font-mono text-xs font-bold"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  مالیات ارزش افزوده (درصد ٪)
                </label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  value={form.tax_percent}
                  onChange={(e) => updateForm("tax_percent", e.target.value)}
                  placeholder="9"
                  className="font-mono text-xs font-bold"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                  قیمت مقطوع / دستی (تومان — اختیاری، مخصوص آثار نقره یا قیمت
                  ثابت)
                </label>
                <Input
                  type="number"
                  min="0"
                  value={form.fixed_price}
                  onChange={(e) => updateForm("fixed_price", e.target.value)}
                  placeholder="خالی بگذارید تا قیمت بر اساس نرخ لحظه‌ای و وزن محاسبه شود"
                  className="font-mono text-xs font-bold"
                />
              </div>
            </div>
          </Card>

          {/* Section 3: Variants (تنوع وزنی) */}
          <Card className="border-[#3B0B14]/12 bg-white/80 p-6 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/5">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-[#8B142D] dark:text-[#DFB76C]" />
                <h2 className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
                  تنوع‌های وزنی محصول (Variants)
                </h2>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addVariant}
                className="gap-1.5"
              >
                <Plus className="h-4 w-4" />
                <span>افزودن تنوع وزنی</span>
              </Button>
            </div>

            {variants.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#3B0B14]/20 p-6 text-center dark:border-white/20">
                <p className="text-xs text-[#6E3A44] dark:text-zinc-400">
                  محصول با وزن اصلی تعریف شده در بالا ذخیره خواهد شد. در صورت
                  وجود سایزها یا وزن‌های گوناگون دکمه بالا را بزنید.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {variants.map((v, _idx) => (
                  <div
                    key={v.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#3B0B14]/10 bg-[#FDF8F9] p-4 sm:flex-row sm:items-center dark:border-white/10 dark:bg-zinc-900/40"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        id={`default-${v.id}`}
                        name="default_variant"
                        checked={v.is_default}
                        onChange={() => updateVariant(v.id, "is_default", true)}
                        className="h-4 w-4 text-[#8B142D] cursor-pointer"
                      />
                      <label
                        htmlFor={`default-${v.id}`}
                        className="text-xs font-bold text-[#3B0B14] dark:text-zinc-200"
                      >
                        سایز پیش‌فرض
                      </label>
                    </div>

                    <div className="flex-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <Input
                        type="number"
                        step="0.001"
                        placeholder="وزن (گرم)"
                        value={v.weight}
                        onChange={(e) =>
                          updateVariant(v.id, "weight", e.target.value)
                        }
                        className="font-mono text-xs font-bold"
                      />
                      <Input
                        type="number"
                        placeholder="موجودی"
                        value={v.stock}
                        onChange={(e) =>
                          updateVariant(v.id, "stock", e.target.value)
                        }
                        className="font-mono text-xs font-bold"
                      />
                      <Input
                        type="text"
                        placeholder="کد کالا SKU"
                        value={v.sku}
                        onChange={(e) =>
                          updateVariant(v.id, "sku", e.target.value)
                        }
                        className="font-mono text-xs font-bold"
                      />
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeVariant(v.id)}
                      className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Section 4: Descriptions */}
          <Card className="border-[#3B0B14]/12 bg-white/80 p-6 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80 space-y-4">
            <h2 className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
              توضیحات و معرفی محصول
            </h2>

            <div>
              <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                خلاصه مشخصات (نمایش در کارت محصول)
              </label>
              <Input
                type="text"
                value={form.short_detail}
                onChange={(e) => updateForm("short_detail", e.target.value)}
                placeholder="مثال: طراحی مدرن و درخشان مناسب هدیه"
                className="text-xs"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                توضیحات کامل کالا و ویژگی‌های طلا
              </label>
              <textarea
                rows={5}
                value={form.description}
                onChange={(e) => updateForm("description", e.target.value)}
                placeholder="توضیحات تکمیلی، مشخصات دست‌ساز بودن، عیارسنجی اتحادیه و..."
                className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FDF8F9] p-4 text-xs font-medium text-[#3B0B14] outline-none transition focus:border-[#3B0B14] dark:border-white/10 dark:bg-zinc-900/60 dark:text-zinc-100"
              />
            </div>
          </Card>
        </div>

        {/* Right Column (4 cols): Sticky Price Calculator Preview + Vitrine & Images */}
        <div className="space-y-6 lg:col-span-4">
          {/* Live Gold Price Calculator Preview */}
          <Card className="border-[#3B0B14]/12 bg-gradient-to-br from-white to-amber-50/40 p-5 backdrop-blur-md dark:border-white/10 dark:from-[#1C080E] dark:to-emerald-950/30 space-y-4 sticky top-6">
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/5">
              <div className="flex items-center gap-2">
                <CircleDollarSign className="h-5 w-5 text-[#8B142D] dark:text-[#DFB76C]" />
                <h3 className="text-xs font-black text-[#3B0B14] dark:text-zinc-100">
                  پیش‌نمایش زنده قیمت فروش
                </h3>
              </div>
              <Badge variant="gold" className="text-[10px] font-bold">
                مظنه {form.metal === "silver" ? "نقره" : "طلا"}:{" "}
                {(form.metal === "silver"
                  ? silverRate
                  : goldRate
                ).toLocaleString("fa-IR")}
              </Badge>
            </div>

            {livePricePreview ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#8B142D]/5 p-4 border border-[#8B142D]/15 text-center dark:bg-[#DFB76C]/10 dark:border-[#DFB76C]/20">
                  <span className="text-[11px] font-bold text-[#8B142D] dark:text-[#DFB76C]">
                    قیمت نهایی مصرف‌کننده
                  </span>
                  <div className="mt-1 font-mono text-2xl font-black text-[#8B142D] dark:text-[#DFB76C]">
                    {livePricePreview.total.toLocaleString("fa-IR")} تومان
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-black/5 dark:border-white/5">
                    <span className="text-[#6E3A44] dark:text-zinc-400">
                      {Number(form.fixed_price) > 0
                        ? "قیمت مقطوع:"
                        : form.metal === "silver"
                          ? "ارزش نقره خام:"
                          : "ارزش طلای خام:"}
                    </span>
                    <span className="font-mono font-bold">
                      {livePricePreview.raw.toLocaleString("fa-IR")} تومان
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-black/5 dark:border-white/5">
                    <span className="text-[#6E3A44] dark:text-zinc-400">
                      مبلغ اجرت ساخت:
                    </span>
                    <span className="font-mono font-bold">
                      {livePricePreview.wage.toLocaleString("fa-IR")} تومان
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-black/5 dark:border-white/5">
                    <span className="text-[#6E3A44] dark:text-zinc-400">
                      مبلغ سود گالری:
                    </span>
                    <span className="font-mono font-bold">
                      {livePricePreview.profit.toLocaleString("fa-IR")} تومان
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[#6E3A44] dark:text-zinc-400">
                      مالیات ارزش افزوده:
                    </span>
                    <span className="font-mono font-bold">
                      {livePricePreview.tax.toLocaleString("fa-IR")} تومان
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-4 text-center text-xs text-[#6E3A44] dark:text-zinc-400">
                با وارد کردن وزن طلا در کادر سمت چپ، قیمت زنده در اینجا محاسبه و
                نمایش داده می‌شود.
              </div>
            )}
          </Card>

          {/* Vitrine Status & Publication */}
          <Card className="border-[#3B0B14]/12 bg-white/80 p-5 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80 space-y-4">
            <h3 className="text-xs font-black text-[#3B0B14] dark:text-zinc-100">
              تنظیمات انتشار در ویترین آنلاین
            </h3>

            <div className="flex items-center justify-between rounded-2xl bg-[#FDF8F9] p-4 border border-[#3B0B14]/10 dark:bg-zinc-900/60 dark:border-white/10">
              <div>
                <span className="text-xs font-bold text-[#3B0B14] dark:text-zinc-200">
                  نمایش در ویترین فروشگاه
                </span>
                <p className="mt-0.5 text-[10px] text-[#6E3A44] dark:text-zinc-400">
                  انتشار فوری در کاتالوگ آنلاین و آماده خرید مشتری
                </p>
              </div>

              <input
                type="checkbox"
                checked={form.isactive}
                onChange={(e) => updateForm("isactive", e.target.checked)}
                className="h-5 w-5 accent-[#3B0B14] cursor-pointer"
              />
            </div>
          </Card>

          {/* Categories Assignment */}
          <Card className="border-[#3B0B14]/12 bg-white/80 p-5 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-[#3B0B14] dark:text-zinc-100">
                دسته‌بندی کالا
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsCategoryModalOpen(true)}
                className="h-7 text-[11px] font-bold text-[#8B142D] dark:text-[#DFB76C]"
              >
                + دسته جدید
              </Button>
            </div>

            <div className="space-y-2">
              <select
                onChange={(e) => {
                  const val = e.target.value;
                  if (val && !categoryIds.includes(val)) {
                    setCategoryIds((prev) => [...prev, val]);
                  }
                  e.target.value = "";
                }}
                className="w-full rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-4 py-3 text-right text-xs font-bold text-[#3B0B14] outline-none dark:border-white/10 dark:bg-zinc-900/60 dark:text-zinc-100"
              >
                <option value="">انتخاب دسته برای افزودن...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap gap-1.5 pt-2">
                {categoryIds.map((catId) => {
                  const cat = categories.find((c) => c.id === catId);
                  const name = cat?.name || catId;
                  return (
                    <Badge
                      key={catId}
                      variant="secondary"
                      className="gap-1 px-2.5 py-1 text-xs font-bold"
                    >
                      <span>{name}</span>
                      <button
                        type="button"
                        onClick={() => removeCategory(catId)}
                        className="text-zinc-400 hover:text-rose-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* Images Upload */}
          <Card className="border-[#3B0B14]/12 bg-white/80 p-5 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80 space-y-4">
            <h3 className="text-xs font-black text-[#3B0B14] dark:text-zinc-100">
              تصاویر و گالری ویترین
            </h3>

            {/* Previews */}
            {imagePreviews.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {imagePreviews.map((preview, idx) => (
                  <div
                    key={preview}
                    className="relative aspect-square overflow-hidden rounded-xl border border-black/10 dark:border-white/10 group"
                  >
                    <img
                      src={preview}
                      alt="New"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-lg bg-rose-600 text-white shadow-xs cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* File Input trigger */}
            <input
              ref={imageInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleImageChange}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={() => imageInputRef.current?.click()}
              className="w-full gap-2 border-dashed"
            >
              <Upload className="h-4 w-4" />
              <span>انتخاب و بارگذاری تصاویر ویترین</span>
            </Button>
          </Card>

          <div className="mt-2 sm:hidden rounded-2xl border border-[#3B0B14]/15 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-[#1C080E]">
            <Button
              type="button"
              variant="default"
              size="default"
              onClick={triggerSubmit}
              disabled={isSaving}
              className="w-full gap-2"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>ذخیره نهایی محصول</span>
            </Button>
          </div>
        </div>
      </form>

      {/* New Category Modal */}
      <Dialog open={isCategoryModalOpen} onOpenChange={setIsCategoryModalOpen}>
        <DialogContent className="max-w-md dark:border-white/10 dark:bg-[#1C080E]">
          <DialogHeader>
            <DialogTitle className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
              افزودن دسته‌بندی جدید
            </DialogTitle>
            <DialogDescription className="text-xs text-[#6E3A44] dark:text-zinc-400">
              دسته‌بندی جدید در پاکت‌بیس ثبت و به این محصول متصل می‌گردد.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <label className="mb-2 block text-xs font-bold text-[#6E3A44] dark:text-zinc-300">
              نام دسته‌بندی
            </label>
            <Input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="مثال: پابند طلا"
              className="text-xs font-bold"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setNewCategoryName("");
                setIsCategoryModalOpen(false);
              }}
              disabled={isAddingCategory}
            >
              انصراف
            </Button>
            <Button
              variant="default"
              onClick={handleAddCategory}
              disabled={isAddingCategory || !newCategoryName.trim()}
              className="gap-2"
            >
              {isAddingCategory ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>ثبت دسته‌بندی</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
