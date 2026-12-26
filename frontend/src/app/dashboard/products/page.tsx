"use client";

import {
  AlertCircle,
  Archive,
  ArrowUpDown,
  Boxes,
  Check,
  CircleDot,
  Coins,
  Copy,
  Crown,
  Edit3,
  Eye,
  Filter,
  Gem,
  PackageCheck,
  Percent,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import DashboardStatCard from "@/components/dashboard/DashboardStatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { recordAuditLogClient } from "@/lib/audit-client";
import pb from "@/lib/pocketbase";
import { getMetalGramPrices } from "@/lib/product-detail";
import { calculateDynamicGoldPrice, isSilverProduct } from "@/lib/products";
import { cn } from "@/lib/utils";

/* =========================================================
   Types
========================================================= */

interface CategoryRecord {
  id: string;
  name?: string;
  title?: string;
  label?: string;
  category_name?: string;
}

interface ProductExpand {
  category?: CategoryRecord | CategoryRecord[] | null;
}

interface ProductRecord {
  id: string;
  title?: string;
  metal?: string;
  fixed_price?: number | string;
  images?: string | string[];
  weight?: number | string;
  karat?: number | string;
  wage_percent?: number | string;
  profit_percent?: number | string;
  category?: string | string[];
  tax_percent?: number | string;
  isactive?: boolean;
  description?: string;
  short_detail?: string;
  sku?: string;
  stock?: number | string;
  colour?: string;
  lead_time_days?: number | string;
  created?: string;
  updated?: string;
  expand?: ProductExpand;
}

interface ProductItem {
  id: string;
  sku: string;
  name: string;
  metal: "gold" | "silver";
  categories: string[];
  categoryLabel: string;
  weight: number;
  wage: number;
  profit: number;
  tax: number;
  karat: string;
  karatNumber: number;
  stock: number;
  isActive: boolean;
  firstImage?: string;
  livePrice: number;
  status: "available" | "low_stock" | "out_of_stock";
  raw: ProductRecord;
}

/* =========================================================
   Helpers
========================================================= */

function numberValue(value: unknown): number {
  const normalizedValue =
    typeof value === "string"
      ? value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
      : value;

  const number = Number(normalizedValue);
  return Number.isFinite(number) ? number : 0;
}

function formatKarat(value: unknown): string {
  const karat = numberValue(value);
  if (!karat) return "۱۸ عیار";
  return `${karat} عیار`;
}

function normalizeText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

function normalizeCategories(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .filter((item): item is string => typeof item === "string")
          .flatMap((item) => item.split(/[،,]/))
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    );
  }

  if (typeof value === "string") {
    return Array.from(
      new Set(
        value
          .split(/[،,]/)
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    );
  }

  return [];
}

function getExpandedCategories(record: ProductRecord): string[] {
  const expandedCategory = record.expand?.category;
  if (!expandedCategory) return [];

  const expandedCategories = Array.isArray(expandedCategory)
    ? expandedCategory
    : [expandedCategory];

  return Array.from(
    new Set(
      expandedCategories
        .map((category) => {
          return (
            normalizeText(category.name) ||
            normalizeText(category.title) ||
            normalizeText(category.label) ||
            normalizeText(category.category_name)
          );
        })
        .filter(Boolean),
    ),
  );
}

function getProductCategories(record: ProductRecord): string[] {
  const expandedCategories = getExpandedCategories(record);
  if (expandedCategories.length > 0) return expandedCategories;

  const rawCategory = record.category;
  const rawCategories = normalizeCategories(rawCategory);

  const relationIds = new Set(
    Array.isArray(rawCategory)
      ? rawCategory
      : typeof rawCategory === "string"
        ? [rawCategory]
        : [],
  );

  const containsOnlyRelationIds =
    rawCategories.length > 0 &&
    rawCategories.every((category) => relationIds.has(category));

  if (containsOnlyRelationIds) return [];
  return rawCategories;
}

function getFirstImage(images: ProductRecord["images"]): string | undefined {
  if (Array.isArray(images)) {
    return images.find(
      (image): image is string =>
        typeof image === "string" && image.trim().length > 0,
    );
  }
  if (typeof images === "string" && images.trim()) {
    return images.trim();
  }
  return undefined;
}

function mapProduct(
  record: ProductRecord,
  goldRate: number,
  silverRate: number = 350000,
): ProductItem {
  const stock = numberValue(record.stock);
  const categories = getProductCategories(record);
  const weight = numberValue(record.weight);
  const wage = numberValue(record.wage_percent);
  const profit =
    record.profit_percent !== undefined && record.profit_percent !== null
      ? numberValue(record.profit_percent)
      : 7;
  const tax =
    record.tax_percent !== undefined && record.tax_percent !== null
      ? numberValue(record.tax_percent)
      : 9;
  const isSilver = isSilverProduct(
    record as unknown as Record<string, unknown>,
  );
  const karatNum = numberValue(record.karat) || (isSilver ? 925 : 18);

  const priceCalc = calculateDynamicGoldPrice(
    {
      weight,
      karat: karatNum,
      wage_percent: wage,
      profit_percent: profit,
      tax_percent: tax,
      metal: isSilver ? "silver" : "gold",
      fixed_price: record.fixed_price,
    },
    goldRate,
    silverRate,
  );

  return {
    id: record.id,
    sku: record.sku?.trim() || `#${record.id.slice(0, 6)}`,
    name: record.title?.trim() || "محصول بدون نام",
    metal: isSilver ? "silver" : "gold",
    categories,
    categoryLabel:
      categories.length > 0 ? categories.join("، ") : "بدون دسته‌بندی",
    weight,
    wage,
    profit,
    tax,
    karat: karatNum ? `${karatNum} عیار` : formatKarat(record.karat),
    karatNumber: karatNum,
    stock,
    isActive: record.isactive !== false,
    firstImage: getFirstImage(record.images),
    livePrice: priceCalc?.total ?? 0,
    status:
      stock <= 0 ? "out_of_stock" : stock <= 2 ? "low_stock" : "available",
    raw: record,
  };
}

function ProductFallbackIcon({
  name,
  category,
}: {
  name: string;
  category: string;
}) {
  const text = `${name} ${category}`.toLowerCase();

  if (
    text.includes("انگشتر") ||
    text.includes("حلقه") ||
    text.includes("ring")
  ) {
    return <CircleDot className="h-6 w-6 text-[#8B142D] dark:text-[#DFB76C]" />;
  }

  if (
    text.includes("گردنبند") ||
    text.includes("پلاک") ||
    text.includes("necklace") ||
    text.includes("تاج")
  ) {
    return <Crown className="h-6 w-6 text-[#8B142D] dark:text-[#DFB76C]" />;
  }

  if (
    text.includes("سکه") ||
    text.includes("شمش") ||
    text.includes("coin") ||
    text.includes("bar")
  ) {
    return <Coins className="h-6 w-6 text-[#8B142D] dark:text-[#DFB76C]" />;
  }

  if (
    text.includes("دستبند") ||
    text.includes("النگو") ||
    text.includes("پابند") ||
    text.includes("bracelet")
  ) {
    return <Sparkles className="h-6 w-6 text-[#8B142D] dark:text-[#DFB76C]" />;
  }

  return <Gem className="h-6 w-6 text-[#8B142D] dark:text-[#DFB76C]" />;
}

/* =========================================================
   Component
========================================================= */

export default function DashboardProducts() {
  const router = useRouter();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [goldRate, setGoldRate] = useState<number>(25658600);
  const [silverRate, setSilverRate] = useState<number>(350000);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("search");
    if (q) setSearchTerm(q);
  }, []);
  const [metalFilter, setMetalFilter] = useState<"all" | "gold" | "silver">(
    "all",
  );
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [vitrineFilter, setVitrineFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<ProductItem | null>(null);
  const [deleteHasSalesHistory, setDeleteHasSalesHistory] = useState(false);
  const [deleteFeedbackMsg, setDeleteFeedbackMsg] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [copiedSku, setCopiedSku] = useState<string | null>(null);

  const loadProducts = useCallback(async (refresh = false) => {
    setError("");
    if (refresh) setIsRefreshing(true);
    else setIsLoading(true);

    try {
      const [rates, records] = await Promise.all([
        getMetalGramPrices(),
        pb.collection("products").getFullList<ProductRecord>({
          sort: "-created",
          expand: "category",
          requestKey: null,
        }),
      ]);

      const activeGoldRate = rates.goldRate > 0 ? rates.goldRate : 25658600;
      const activeSilverRate = rates.silverRate > 0 ? rates.silverRate : 350000;
      setGoldRate(activeGoldRate);
      setSilverRate(activeSilverRate);
      setProducts(
        records.map((r) => mapProduct(r, activeGoldRate, activeSilverRate)),
      );
    } catch (err) {
      console.error("PocketBase products error:", err);
      setError("دریافت اطلاعات محصولات از دیتابیس با خطا مواجه شد.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const categories = useMemo(() => {
    const categorySet = new Set<string>();
    products.forEach((product) => {
      product.categories.forEach((category) => {
        const normalized = category.trim();
        if (normalized) categorySet.add(normalized);
      });
    });
    return Array.from(categorySet).sort((a, b) => a.localeCompare(b, "fa"));
  }, [products]);

  // Enhanced Stat Cards Calculations (تفکیک دقیق صندوق طلا و صندوق نقره)
  const stats = useMemo(() => {
    const goldProducts = products.filter((p) => p.metal !== "silver");
    const silverProducts = products.filter((p) => p.metal === "silver");

    const goldWeight = goldProducts.reduce(
      (sum, p) => sum + p.weight * Math.max(p.stock, 0),
      0,
    );
    const silverWeight = silverProducts.reduce(
      (sum, p) => sum + p.weight * Math.max(p.stock, 0),
      0,
    );

    const totalGoldValue = Math.round(goldWeight * goldRate);
    const totalSilverValue = Math.round(silverWeight * silverRate);

    const avgGoldWage =
      goldProducts.length > 0
        ? goldProducts.reduce((sum, p) => sum + p.wage, 0) / goldProducts.length
        : 0;
    const avgSilverWage =
      silverProducts.length > 0
        ? silverProducts.reduce((sum, p) => sum + p.wage, 0) /
          silverProducts.length
        : 0;

    return {
      total: products.length,
      goldCount: goldProducts.length,
      silverCount: silverProducts.length,
      available: products.filter((p) => p.status === "available").length,
      lowStock: products.filter((p) => p.status === "low_stock").length,
      outOfStock: products.filter((p) => p.status === "out_of_stock").length,
      vitrineActive: products.filter((p) => p.isActive).length,
      goldWeight,
      silverWeight,
      totalGoldValue,
      totalSilverValue,
      avgGoldWage,
      avgSilverWage,
    };
  }, [products, goldRate, silverRate]);

  const filteredProducts = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("fa");

    let result = products.filter((product) => {
      const searchableCategories = product.categories
        .join(" ")
        .toLocaleLowerCase("fa");

      const matchesSearch =
        !query ||
        product.name.toLocaleLowerCase("fa").includes(query) ||
        product.sku.toLocaleLowerCase("fa").includes(query) ||
        product.id.toLocaleLowerCase("fa").includes(query) ||
        searchableCategories.includes(query);

      const matchesMetal =
        metalFilter === "all" || product.metal === metalFilter;

      const matchesCategory =
        categoryFilter === "all" || product.categories.includes(categoryFilter);

      const matchesStatus =
        statusFilter === "all" || product.status === statusFilter;

      const matchesVitrine =
        vitrineFilter === "all" ||
        (vitrineFilter === "active" && product.isActive) ||
        (vitrineFilter === "inactive" && !product.isActive);

      return (
        matchesSearch &&
        matchesMetal &&
        matchesCategory &&
        matchesStatus &&
        matchesVitrine
      );
    });

    // Sorting
    result = [...result].sort((a, b) => {
      if (sortBy === "price_desc") return b.livePrice - a.livePrice;
      if (sortBy === "price_asc") return a.livePrice - b.livePrice;
      if (sortBy === "weight_desc") return b.weight - a.weight;
      if (sortBy === "weight_asc") return a.weight - b.weight;
      if (sortBy === "stock_desc") return b.stock - a.stock;
      if (sortBy === "wage_desc") return b.wage - a.wage;
      return 0; // default newest
    });

    return result;
  }, [
    products,
    searchTerm,
    metalFilter,
    categoryFilter,
    statusFilter,
    vitrineFilter,
    sortBy,
  ]);

  // Instant toggle for vitrine status
  const handleToggleVitrine = async (
    product: ProductItem,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    const nextStatus = !product.isActive;

    try {
      await pb.collection("products").update(product.raw.id, {
        isactive: nextStatus,
      });

      setProducts((current) =>
        current.map((p) =>
          p.id === product.id ? { ...p, isActive: nextStatus } : p,
        ),
      );

      void recordAuditLogClient({
        category: "stock",
        title: `تغییر وضعیت ویترین: ${product.name}`,
        description: `کالای «${product.name}» در ویترین آنلاین ${nextStatus ? "فعال و نمایان" : "غیرفعال"} گردید.`,
        level: "info",
        targetId: product.raw.id,
        targetType: "product",
      });
    } catch (err) {
      console.error("Error toggling product status:", err);
    }
  };

  const handleDelete = async (archiveOnly = false) => {
    if (!deleteTarget) return;

    setIsDeleting(true);
    setError("");

    try {
      const targetTitle =
        deleteTarget.raw.title || deleteTarget.name || "محصول";
      const targetId = deleteTarget.raw.id;
      const headers: Record<string, string> = {};
      if (pb.authStore.token) {
        headers.Authorization = `Bearer ${pb.authStore.token}`;
      }

      const url = archiveOnly
        ? `/api/admin/products/${targetId}?archive=true`
        : `/api/admin/products/${targetId}`;

      const res = await fetch(url, {
        method: archiveOnly ? "PATCH" : "DELETE",
        headers,
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && data?.hasSalesHistory) {
        const msg =
          data.message ||
          "این محصول دارای سابقه فروش است و قابل حذف فیزیکی نیست؛ می‌توانید آن را آرشیو (غیرفعال) کنید.";
        setDeleteHasSalesHistory(true);
        setDeleteFeedbackMsg(msg);
        toast.warning(msg);
        return;
      }

      if (!res.ok || !data?.success) {
        throw new Error(
          data?.message || "خطا در عملیات حذف یا آرشیو محصول رخ داد.",
        );
      }

      if (data.archived) {
        setProducts((current) =>
          current.map((p) =>
            p.raw.id === targetId
              ? { ...p, isActive: false, stock: 0, status: "out_of_stock" }
              : p,
          ),
        );
        toast.success(
          data.message ||
            `محصول «${targetTitle}» با موفقیت آرشیو و غیرفعال شد.`,
        );
      } else {
        setProducts((current) => current.filter((p) => p.raw.id !== targetId));
        toast.success(
          data.message || `محصول «${targetTitle}» با موفقیت حذف شد.`,
        );
      }

      setDeleteTarget(null);
      setDeleteHasSalesHistory(false);
      setDeleteFeedbackMsg("");
    } catch (err: unknown) {
      console.error("Safe product delete/archive error:", err);
      const msg =
        err instanceof Error ? err.message : "خطا در حذف قطعی محصول رخ داد.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const getPocketBaseImageUrl = (
    recordId: string,
    filename: string,
  ): string => {
    return `${pb.baseUrl}/api/files/products/${recordId}/${encodeURIComponent(
      filename,
    )}`;
  };

  const handleCopySku = (sku: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(sku).then(() => {
      setCopiedSku(sku);
      setTimeout(() => setCopiedSku(null), 2000);
    });
  };

  return (
    <div className="space-y-6 sm:space-y-8 font-sans" dir="rtl">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 rounded-3xl border border-[#3B0B14]/12 bg-white/80 p-5 shadow-xs backdrop-blur-md transition-colors lg:flex-row lg:items-center lg:p-6 dark:border-white/10 dark:bg-[#1C080E]/80">
        <div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              <span className="text-xs font-black text-[#8B142D] dark:text-[#DFB76C]">
                کاتالوگ طلا و نقره · ویترین آنلاین
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-xl border border-[#DFB76C]/30 bg-[#FAF5EE] px-2.5 py-1 text-[11px] font-mono font-bold text-[#6E3A44] dark:border-[#DFB76C]/20 dark:bg-zinc-900/60 dark:text-[#DFB76C]">
                طلای ۱۸: {goldRate.toLocaleString("fa-IR")} ت
              </span>
              <span className="inline-flex items-center gap-1 rounded-xl border border-slate-300/60 bg-slate-50 px-2.5 py-1 text-[11px] font-mono font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
                نقره ۹۲۵: {silverRate.toLocaleString("fa-IR")} ت
              </span>
            </div>
          </div>

          <h1 className="mt-2 text-2xl font-black text-[#3B0B14] sm:text-3xl dark:text-zinc-100">
            محصولات و ویترین طلا
          </h1>
          <p className="mt-1 text-xs text-[#6E3A44] dark:text-zinc-400">
            مدیریت موجودی انبار، عیار و وزن، اجرت ساخت، قیمت‌گذاری خودکار لحظه‌ای
            و کنترل ویترین آنلاین
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="default"
            onClick={() => void loadProducts(true)}
            disabled={isRefreshing}
            className="gap-2"
          >
            <RefreshCw
              className={cn(
                "h-4 w-4",
                isRefreshing &&
                  "animate-spin text-[#8B142D] dark:text-[#DFB76C]",
              )}
            />
            <span>
              {isRefreshing ? "در حال دریافت..." : "بروزرسانی مظنه و لیست"}
            </span>
          </Button>

          <Button asChild variant="default" size="default" className="gap-2">
            <Link href="/dashboard/products/new">
              <Plus className="h-4 w-4" />
              <span>ثبت محصول جدید</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Enhanced Stat Cards (DashboardStatCard with full dark mode support) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DashboardStatCard
          title="کل محصولات در کاتالوگ"
          value={stats.total.toLocaleString("fa-IR")}
          unit="قلم کالا"
          accent="gold"
          icon={Boxes}
          description="تنوع اقلام طلا و نقره"
          secondaryInfo={{
            label:
              stats.goldWeight > 0 && stats.silverWeight > 0
                ? "صندوق طلا / نقره"
                : stats.silverWeight > 0
                  ? "ارزش تقریبی صندوق نقره"
                  : "ارزش تقریبی صندوق طلا",
            value:
              stats.goldWeight > 0 && stats.silverWeight > 0
                ? `${(stats.totalGoldValue / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}م طلا · ${(stats.totalSilverValue / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })}م نقره`
                : stats.silverWeight > 0
                  ? `${(stats.totalSilverValue / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} میلیون تومان`
                  : `${(stats.totalGoldValue / 1_000_000).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} میلیون تومان`,
          }}
          isLoading={isLoading}
        />

        <DashboardStatCard
          title="موجود در ویترین فروشگاه"
          value={stats.available.toLocaleString("fa-IR")}
          unit="کالا"
          accent="emerald"
          icon={PackageCheck}
          trend={`${Math.round((stats.available / Math.max(stats.total, 1)) * 100)}٪`}
          trendType="positive"
          description="آماده تحویل و خرید آنلاین مشتریان"
          secondaryInfo={{
            label:
              stats.goldWeight > 0 && stats.silverWeight > 0
                ? "وزن طلا / نقره"
                : stats.silverWeight > 0
                  ? "مجموع وزن نقره موجود"
                  : "مجموع وزن طلای موجود",
            value:
              stats.goldWeight > 0 && stats.silverWeight > 0
                ? `${stats.goldWeight.toFixed(2)} گرم طلا · ${stats.silverWeight.toFixed(2)} گرم نقره`
                : stats.silverWeight > 0
                  ? `${stats.silverWeight.toFixed(2)} گرم`
                  : `${stats.goldWeight.toFixed(2)} گرم`,
          }}
          isLoading={isLoading}
        />

        <DashboardStatCard
          title="موجودی رو به اتمام"
          value={stats.lowStock.toLocaleString("fa-IR")}
          unit="کالا (۱ یا ۲ عدد)"
          accent="crimson"
          icon={AlertCircle}
          description="نیازمند سفارش ساخت یا شارژ کارگاه"
          secondaryInfo={{
            label: "وضعیت ویترین",
            value: stats.lowStock > 0 ? "نیازمند اقدام" : "موجودی کافی",
            highlight: stats.lowStock > 0,
          }}
          isLoading={isLoading}
        />

        <DashboardStatCard
          title={
            stats.goldCount > 0 && stats.silverCount === 0
              ? "میانگین اجرت ساخت طلا"
              : stats.silverCount > 0 && stats.goldCount === 0
                ? "میانگین اجرت ساخت نقره"
                : "میانگین اجرت ساخت"
          }
          value={
            stats.goldCount > 0 && stats.silverCount > 0
              ? `${stats.avgGoldWage.toFixed(1)}٪`
              : stats.silverCount > 0
                ? `${stats.avgSilverWage.toFixed(1)}٪`
                : `${stats.avgGoldWage.toFixed(1)}٪`
          }
          unit={
            stats.goldCount > 0 && stats.silverCount > 0
              ? `طلا (نقره: ${stats.avgSilverWage.toFixed(1)}٪)`
              : "کارمزد ساخت"
          }
          accent="default"
          icon={Percent}
          description={`تعداد ${stats.outOfStock.toLocaleString("fa-IR")} کالا اتمام موجودی`}
          secondaryInfo={{
            label: "منتشر در ویترین",
            value: `${stats.vitrineActive} از ${stats.total}`,
          }}
          isLoading={isLoading}
        />
      </section>

      {/* Error alert */}
      {error && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-xs font-bold text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle size={17} className="text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-rose-500"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Filters Card */}
      <Card className="border-[#3B0B14]/12 bg-white/80 p-4 backdrop-blur-md dark:border-white/10 dark:bg-[#1C080E]/80">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {/* Search input */}
          <div className="relative flex-1">
            <Search className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E3A44] dark:text-zinc-400" />
            <Input
              type="text"
              placeholder="جست‌وجوی نام طلا، کد کالا (SKU)، دسته‌بندی..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-9 text-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6E3A44] hover:text-[#3B0B14] dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Filters row */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
            {/* Metal Filter */}
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#3B0B14]/12 bg-[#FDF8F9] px-3 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-zinc-900/60">
              <Sparkles className="h-3.5 w-3.5 text-[#8B142D] dark:text-[#DFB76C]" />
              <select
                value={metalFilter}
                onChange={(e) =>
                  setMetalFilter(e.target.value as "all" | "gold" | "silver")
                }
                className="bg-transparent text-xs font-bold text-[#3B0B14] outline-none cursor-pointer dark:text-zinc-200 dark:[&>option]:bg-zinc-900"
              >
                <option value="all">همه فلزات (طلا و نقره)</option>
                <option value="gold">فقط محصولات طلا</option>
                <option value="silver">فقط محصولات نقره</option>
              </select>
            </div>

            {/* Category Filter */}
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#3B0B14]/12 bg-[#FDF8F9] px-3 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-zinc-900/60">
              <Filter className="h-3.5 w-3.5 text-[#6E3A44] dark:text-zinc-400" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#3B0B14] outline-none cursor-pointer dark:text-zinc-200 dark:[&>option]:bg-zinc-900"
              >
                <option value="all">همه دسته‌ها</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Vitrine Status Filter */}
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#3B0B14]/12 bg-[#FDF8F9] px-3 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-zinc-900/60">
              <Eye className="h-3.5 w-3.5 text-[#6E3A44] dark:text-zinc-400" />
              <select
                value={vitrineFilter}
                onChange={(e) => setVitrineFilter(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#3B0B14] outline-none cursor-pointer dark:text-zinc-200 dark:[&>option]:bg-zinc-900"
              >
                <option value="all">همه وضعیت‌های ویترین</option>
                <option value="active">نمایان در ویترین سایت</option>
                <option value="inactive">مخفی شده در ویترین</option>
              </select>
            </div>

            {/* Stock Status Filter */}
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#3B0B14]/12 bg-[#FDF8F9] px-3 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-zinc-900/60">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#3B0B14] outline-none cursor-pointer dark:text-zinc-200 dark:[&>option]:bg-zinc-900"
              >
                <option value="all">همه موجودی‌ها</option>
                <option value="available">موجود در انبار</option>
                <option value="low_stock">موجودی کم (۱ یا ۲ عدد)</option>
                <option value="out_of_stock">اتمام موجودی</option>
              </select>
            </div>

            {/* Sort Filter */}
            <div className="flex items-center gap-1.5 rounded-2xl border border-[#3B0B14]/12 bg-[#FDF8F9] px-3 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-zinc-900/60">
              <ArrowUpDown className="h-3.5 w-3.5 text-[#6E3A44] dark:text-zinc-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#3B0B14] outline-none cursor-pointer dark:text-zinc-200 dark:[&>option]:bg-zinc-900"
              >
                <option value="newest">جدیدترین محصولات</option>
                <option value="price_desc">بیشترین قیمت روز</option>
                <option value="price_asc">کمترین قیمت روز</option>
                <option value="weight_desc">بیشترین وزن طلا</option>
                <option value="weight_asc">کمترین وزن طلا</option>
                <option value="stock_desc">بیشترین موجودی</option>
                <option value="wage_desc">بالاترین اجرت ساخت</option>
              </select>
            </div>

            {/* Reset Filters */}
            {(searchTerm ||
              metalFilter !== "all" ||
              categoryFilter !== "all" ||
              statusFilter !== "all" ||
              vitrineFilter !== "all" ||
              sortBy !== "newest") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchTerm("");
                  setMetalFilter("all");
                  setCategoryFilter("all");
                  setStatusFilter("all");
                  setVitrineFilter("all");
                  setSortBy("newest");
                }}
                className="text-xs"
              >
                پاک کردن فیلترها
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Products Table (Shadcn Table with Price & Showcase Controls) */}
      <Card className="border-[#3B0B14]/12 bg-white/80 p-6 dark:border-white/10 dark:bg-[#1C080E]/80">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-extrabold text-[#3B0B14] dark:text-zinc-100">
              کاتالوگ و لیست محصولات
            </CardTitle>
            <CardDescription className="text-xs">
              نمایش {filteredProducts.length.toLocaleString("fa-IR")} محصول از
              مجموع {products.length.toLocaleString("fa-IR")} کالا در پایگاه
              داده
            </CardDescription>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[280px]">محصول و تصویر</TableHead>
                <TableHead>شناسه / SKU</TableHead>
                <TableHead>دسته‌بندی</TableHead>
                <TableHead>وزن طلا</TableHead>
                <TableHead>عیار</TableHead>
                <TableHead>اجرت ساخت</TableHead>
                <TableHead>قیمت روز (مظنه لحظه‌ای)</TableHead>
                <TableHead>موجودی</TableHead>
                <TableHead>ویترین آنلاین</TableHead>
                <TableHead className="text-left">عملیات</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <RefreshCw className="h-6 w-6 animate-spin text-[#8B142D] dark:text-[#DFB76C]" />
                      <span className="text-xs font-bold text-[#6E3A44] dark:text-zinc-400">
                        در حال بارگذاری اطلاعات محصولات و محاسبه مظنه طلا...
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="py-16 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF8F9] border border-[#3B0B14]/10 dark:bg-zinc-800 dark:border-white/10">
                        <Search className="h-6 w-6 text-[#6E3A44] dark:text-zinc-400" />
                      </div>
                      <p className="mt-3 text-sm font-black text-[#3B0B14] dark:text-zinc-100">
                        محصولی یافت نشد
                      </p>
                      <p className="mt-1 text-xs text-[#6E3A44] dark:text-zinc-400">
                        معیارهای جست‌وجو یا فیلتر دسته‌بندی را تغییر دهید.
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filteredProducts.map((product) => {
                  const hasValidImage =
                    Boolean(product.firstImage) &&
                    !brokenImages[product.raw.id];
                  const imageUrl = product.firstImage
                    ? getPocketBaseImageUrl(product.raw.id, product.firstImage)
                    : null;

                  return (
                    <TableRow
                      key={product.raw.id}
                      className="cursor-pointer transition hover:bg-[#FDF8F9] dark:hover:bg-white/5"
                      onClick={() =>
                        router.push(`/dashboard/products/${product.raw.id}`)
                      }
                    >
                      {/* Image & Title */}
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-[#3B0B14]/12 bg-[#FDF8F9] shadow-2xs dark:border-white/10 dark:bg-zinc-800">
                            {hasValidImage && imageUrl ? (
                              <img
                                src={imageUrl}
                                alt={product.name}
                                className="h-full w-full object-cover"
                                onError={() =>
                                  setBrokenImages((prev) => ({
                                    ...prev,
                                    [product.raw.id]: true,
                                  }))
                                }
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <ProductFallbackIcon
                                  name={product.name}
                                  category={product.categoryLabel}
                                />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-xs font-black text-[#3B0B14] dark:text-zinc-100">
                              {product.name}
                            </p>
                            <span className="text-[10px] text-[#6E3A44] dark:text-zinc-400">
                              مشاهده شناسنامه ↗
                            </span>
                          </div>
                        </div>
                      </TableCell>

                      {/* SKU */}
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#8B142D] dark:text-[#DFB76C]">
                            {product.sku}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopySku(product.sku, e)}
                            title="کپی شناسه کالا"
                            className="rounded-md p-1 text-zinc-400 hover:bg-black/5 hover:text-zinc-600 dark:hover:bg-white/5"
                          >
                            {copiedSku === product.sku ? (
                              <Check size={12} className="text-emerald-600" />
                            ) : (
                              <Copy size={12} />
                            )}
                          </button>
                        </div>
                      </TableCell>

                      {/* Categories */}
                      <TableCell>
                        <div className="flex flex-wrap gap-1 max-w-[150px]">
                          {product.categories.length > 0 ? (
                            product.categories.slice(0, 2).map((cat) => (
                              <Badge
                                key={cat}
                                variant="secondary"
                                className="text-[10px] py-0 px-2 font-bold"
                              >
                                {cat}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-[10px] text-zinc-400">
                              بدون دسته
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Weight */}
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Scale
                            size={13}
                            className="text-[#8B142D] dark:text-[#DFB76C]"
                          />
                          <span className="font-mono font-black text-xs text-[#3B0B14] dark:text-zinc-100">
                            {product.weight.toFixed(3)}
                          </span>
                          <span className="text-[10px] text-[#6E3A44] dark:text-zinc-400">
                            گرم
                          </span>
                        </div>
                      </TableCell>

                      {/* Karat */}
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="text-[10px] font-bold"
                        >
                          {product.karat}
                        </Badge>
                      </TableCell>

                      {/* Wage */}
                      <TableCell>
                        <span className="font-mono font-bold text-xs text-[#3B0B14] dark:text-zinc-200">
                          {product.wage}٪
                        </span>
                      </TableCell>

                      {/* Live Price (NEW COLUMN) */}
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-mono font-black text-xs text-[#8B142D] dark:text-[#DFB76C]">
                            {product.livePrice > 0
                              ? `${product.livePrice.toLocaleString("fa-IR")} تومان`
                              : "تماس بگیرید"}
                          </span>
                          {product.livePrice > 0 && (
                            <span className="text-[9px] text-[#6E3A44] dark:text-zinc-400">
                              با سود و مالیات
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Stock */}
                      <TableCell>
                        <span
                          className={cn(
                            "font-mono font-black text-xs",
                            product.status === "out_of_stock"
                              ? "text-rose-600"
                              : product.status === "low_stock"
                                ? "text-amber-600"
                                : "text-emerald-700 dark:text-emerald-400",
                          )}
                        >
                          {product.stock.toLocaleString("fa-IR")} عدد
                        </span>
                      </TableCell>

                      {/* Showcase Status Toggle */}
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => handleToggleVitrine(product, e)}
                          title="کلیک برای تغییر وضعیت در ویترین آنلاین"
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition",
                            product.isActive
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : "bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400",
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              product.isActive
                                ? "bg-emerald-500"
                                : "bg-zinc-400",
                            )}
                          />
                          <span>
                            {product.isActive ? "فعال در ویترین" : "مخفی"}
                          </span>
                        </button>
                      </TableCell>

                      {/* Action buttons */}
                      <TableCell
                        className="text-left"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            asChild
                            variant="ghost"
                            size="icon-sm"
                            title="مشاهده شناسنامه محصول"
                          >
                            <Link
                              href={`/dashboard/products/${product.raw.id}`}
                            >
                              <Eye size={14} />
                            </Link>
                          </Button>

                          <Button
                            asChild
                            variant="ghost"
                            size="icon-sm"
                            title="ویرایش مشخصات"
                          >
                            <Link
                              href={`/dashboard/products/${product.raw.id}/edit`}
                            >
                              <Edit3 size={14} />
                            </Link>
                          </Button>

                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="حذف از ویترین"
                            onClick={() => {
                              setDeleteHasSalesHistory(false);
                              setDeleteFeedbackMsg("");
                              setDeleteTarget(product);
                            }}
                            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Delete / Archive Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteHasSalesHistory(false);
            setDeleteFeedbackMsg("");
          }
        }}
      >
        <DialogContent className="max-w-md dark:border-white/10 dark:bg-[#1C080E]">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                  deleteHasSalesHistory
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400"
                    : "bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400",
                )}
              >
                {deleteHasSalesHistory ? (
                  <Archive size={22} />
                ) : (
                  <Trash2 size={22} />
                )}
              </div>
              <div>
                <DialogTitle className="text-base font-black text-[#3B0B14] dark:text-zinc-100">
                  {deleteHasSalesHistory
                    ? "امکان آرشیو محصول دارای سابقه فروش"
                    : "تأیید حذف یا آرشیو محصول"}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs text-[#6E3A44] dark:text-zinc-400">
                  {deleteHasSalesHistory
                    ? `محصول «${deleteTarget?.name}» در فاکتورها یا سفارش‌ها ثبت شده است.`
                    : `آیا از حذف محصول «${deleteTarget?.name}» اطمینان دارید؟`}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {deleteHasSalesHistory ? (
            <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-3.5 text-xs leading-6 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
              {deleteFeedbackMsg}
            </div>
          ) : (
            <p className="text-xs leading-6 text-[#6E3A44] dark:text-zinc-300">
              اگر محصول فاقد سابقه فروش باشد به صورت کامل (همراه با تنوع‌های
              وزنی) حذف می‌شود؛ و اگر در سفارش‌ها یا فاکتورها استفاده شده باشد
              امکان آرشیو و غیرفعال‌سازی آن برای شما فعال می‌گردد.
            </p>
          )}

          <DialogFooter className="mt-4 flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteHasSalesHistory(false);
                setDeleteFeedbackMsg("");
              }}
              disabled={isDeleting}
            >
              انصراف
            </Button>

            {deleteHasSalesHistory ? (
              <Button
                onClick={() => handleDelete(true)}
                disabled={isDeleting}
                className="gap-2 bg-amber-600 text-white hover:bg-amber-700"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>در حال آرشیو...</span>
                  </>
                ) : (
                  <>
                    <Archive size={14} />
                    <span>آرشیو / غیرفعال کردن محصول</span>
                  </>
                )}
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={() => handleDelete(false)}
                disabled={isDeleting}
                className="gap-2"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>در حال بررسی و حذف...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    <span>تایید حذف محصول</span>
                  </>
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
