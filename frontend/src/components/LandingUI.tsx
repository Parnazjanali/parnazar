"use client";

import {
  ArrowLeft,
  Check,
  FileText,
  Gem,
  Gift,
  Plus,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { type ComponentType, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { createCartItemId, useCart } from "@/context/CartContext";
import { roundPrice } from "@/lib/format";
import pb from "@/lib/pocketbase";
import { calcProductPrice } from "@/lib/product-detail";
import { isSilverProduct } from "@/lib/products";

type ProductIconComponent = ComponentType<{ className?: string }>;

type DisplayProduct = {
  id: string;
  metal: "gold" | "silver";
  cat: string;
  tag: string | null;
  name: string;
  desc: string;
  weight: number;
  karat: number;
  price: string;
  rawPrice: number;
  image: string;
  Icon: ProductIconComponent;
  rawProduct: any;
};

export interface DynamicCollectionItem {
  id: string;
  title: string;
  slug: string;
  subtitle?: string;
  description?: string;
  image?: string;
  featured?: boolean;
  sort_order?: number;
}

const HERO_IMAGES = ["/banner.webp", "/couple-rings.jpg", "/header.webp"];

const VISUAL_CATEGORIES = [
  { label: "انگشتر", href: "/products?category=ring", image: "/gold.webp" },
  {
    label: "گردنبند",
    href: "/products?category=necklace",
    image: "/banner.webp",
  },
  {
    label: "دستبند",
    href: "/products?category=bracelet",
    image: "/header.webp",
  },
  {
    label: "گوشواره",
    href: "/products?category=earring",
    image: "/candle.webp",
  },
];

const CUSTOMER_REVIEWS = [
  {
    name: "غزل هاشمی",
    text: "بسته‌بندی بسیار شیک و مرتب بود. برای استفاده شخصی سفارش دادم و واقعاً از تحویل کار لذت بردم.",
  },
  {
    name: "نگین جلالی",
    text: "گردنبند با ظرافت بالایی ساخته شده و جزئیاتش دقیقاً مطابق عکس‌های سایت است.",
  },
  {
    name: "رؤیا فرهادی",
    text: "پاسخ‌گویی پشتیبانی خوب بود و بسته با ارسال بیمه‌شده سر وقت به دستم رسید.",
  },
  {
    name: "مریم حسینی",
    text: "وزن و فاکتور رسمی کاملاً با مشخصات ثبت‌شده در سایت مطابقت داشت و خرید مطمئنی بود.",
  },
  {
    name: "آتنا بهرامی",
    text: "برای هدیه تولد انتخاب کردم؛ کیفیت ساخت و تمیزی پرداخت کار فوق‌العاده بود.",
  },
];

const GIFT_BUDGETS = [
  {
    key: "under5",
    title: "زیر ۵ میلیون",
    sub: "مینیمال و ظریف",
    href: "/products?maxPrice=5000000",
  },
  {
    key: "5to15",
    title: "۵ تا ۱۵ میلیون",
    sub: "محبوب‌ترین انتخاب‌ها",
    href: "/products?minPrice=5000000&maxPrice=15000000",
  },
  {
    key: "over15",
    title: "بالای ۱۵ میلیون",
    sub: "آثار شاخص و سرمایه‌ای",
    href: "/products?minPrice=15000000",
  },
  {
    key: "silver",
    title: "نقره",
    sub: "شیک و اقتصادی",
    href: "/products?metal=silver",
  },
];

const FILTERS = [
  { key: "all", label: "همه آثار" },
  { key: "ring", label: "انگشتر" },
  { key: "necklace", label: "گردنبند" },
  { key: "bracelet", label: "دستبند" },
  { key: "earring", label: "گوشواره" },
];

const DEFAULT_COLLECTIONS: DynamicCollectionItem[] = [
  {
    id: "1",
    slug: "nasima",
    title: "کالکشن نسیما",
    subtitle: "لطافت باد و انحناهای طلایی",
    image: "/banner.webp",
  },
  {
    id: "2",
    slug: "sahra",
    title: "کالکشن صحرا",
    subtitle: "گرما و وسعت بیکران افق",
    image: "/header.webp",
  },
  {
    id: "3",
    slug: "delbar",
    title: "کالکشن دلبر",
    subtitle: "طراحی‌های ظریف و مینیمال",
    image: "/gold.webp",
  },
  {
    id: "4",
    slug: "arona",
    title: "کالکشن آرونا",
    subtitle: "شکوه سنگ‌های اصیل",
    image: "/candle.webp",
  },
  {
    id: "5",
    slug: "sarv",
    title: "کالکشن سرو",
    subtitle: "نماد استواری و جاودانگی",
    image: "/header.webp",
  },
  {
    id: "6",
    slug: "baran",
    title: "باران",
    subtitle: "نظم هندسی و لطافت باران",
    image: "/gold.webp",
  },
];

function normalizeCategory(
  value: unknown,
  name = "",
  expandedCats: Array<{ slug?: string; name?: string }> = [],
): string {
  const catText = expandedCats
    .map((c) => `${c?.slug ?? ""} ${c?.name ?? ""}`)
    .join(" ");
  const text = `${String(value ?? "")} ${catText} ${name}`
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک");
  if (text.includes("ring") || text.includes("انگشتر")) return "ring";
  if (
    text.includes("necklace") ||
    text.includes("گردنبند") ||
    text.includes("آویز")
  )
    return "necklace";
  if (
    text.includes("bracelet") ||
    text.includes("دستبند") ||
    text.includes("النگو")
  )
    return "bracelet";
  if (text.includes("earring") || text.includes("گوشواره")) return "earring";
  return "all";
}

const getProductImage = (p: any): string => {
  const raw =
    p?.image || p?.photo || (Array.isArray(p?.images) ? p.images[0] : "");
  if (!raw) return "";
  const filename = String(raw).trim();
  if (/^https?:\/\/|^data:|^[./]/.test(filename)) return filename;
  try {
    return p?.id && p?.collectionName ? pb.files.getURL(p, filename) : "";
  } catch {
    return "";
  }
};

const getCollectionImage = (c: DynamicCollectionItem): string => {
  const raw = c.image || "";
  if (!raw) return "/banner.webp";
  if (/^https?:\/\/|^data:|^[./]/.test(raw)) return raw;
  try {
    return pb.files.getURL(c as any, raw);
  } catch {
    return "/banner.webp";
  }
};

const ProductPlaceholderIcon = () => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    className="w-12 h-12 opacity-25 text-[#3B0B14] dark:text-[#DFB76C]"
  >
    <circle cx="60" cy="60" r="30" stroke="currentColor" strokeWidth="2" />
    <circle cx="60" cy="60" r="4" fill="#6E1226" />
  </svg>
);

export default function LandingUI({
  initialProducts = [],
  initialCollections = [],
  initialGoldRate = 0,
  initialSilverRate = 350000,
}: {
  initialProducts?: any[];
  initialCollections?: DynamicCollectionItem[];
  initialGoldRate?: number;
  initialSilverRate?: number;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [giftTab, setGiftTab] = useState<string>("under5");
  const [heroIdx, setHeroIdx] = useState<number>(0);
  const [addedItems, setAddedItems] = useState<string[]>([]);
  const [goldRate, setGoldRate] = useState<number>(initialGoldRate);
  const [silverRate, setSilverRate] = useState<number>(initialSilverRate);
  const [collections, setCollections] = useState<DynamicCollectionItem[]>(
    initialCollections.length > 0 ? initialCollections : DEFAULT_COLLECTIONS,
  );
  const { addItem } = useCart();

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % HERO_IMAGES.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const fetchCollections = async () => {
      try {
        const records = await pb
          .collection("exclusive_collections")
          .getFullList<DynamicCollectionItem>({
            sort: "sort_order",
            filter: "featured = true",
            requestKey: null,
          });
        if (records && records.length > 0) {
          setCollections(records);
        }
      } catch {
        // fallback
      }
    };

    fetchCollections();

    try {
      pb.collection("exclusive_collections").subscribe("*", (e) => {
        if (
          e.action === "update" ||
          e.action === "create" ||
          e.action === "delete"
        ) {
          fetchCollections();
        }
      });
      return () => {
        pb.collection("exclusive_collections").unsubscribe("*");
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    pb.collection("gold_rates")
      .getFullList({ requestKey: null })
      .then((rates: any[]) => {
        const gold =
          rates.find((r) => r.symbol === "IR_GOLD_18K") ||
          rates.find((r) => r.symbol === "geram18") ||
          rates.find(
            (r) => r.name?.includes("18") || r.name?.includes("۱۸"),
          );
        if (gold && Number(gold.price) > 0) {
          setGoldRate(Number(gold.price));
        }
        const silver =
          rates.find((r) => r.symbol === "IR_SILVER_925") ||
          rates.find((r) => r.symbol === "IR_SILVER_999") ||
          rates.find(
            (r) =>
              String(r.symbol || "")
                .toUpperCase()
                .includes("SILVER") || String(r.name || "").includes("نقره"),
          );
        if (silver && Number(silver.price) > 0) {
          setSilverRate(Number(silver.price));
        }
      })
      .catch(() => {});

    try {
      pb.collection("gold_rates").subscribe("*", (e) => {
        if (e.action === "update" || e.action === "create") {
          const rec = e.record as any;
          if (
            rec.symbol === "IR_GOLD_18K" ||
            rec.symbol === "geram18" ||
            rec.name?.includes("18")
          ) {
            const parsed = Number(rec.price);
            if (parsed > 0) setGoldRate(parsed);
          } else if (
            String(rec.symbol || "")
              .toUpperCase()
              .includes("SILVER") ||
            String(rec.name || "").includes("نقره")
          ) {
            const parsed = Number(rec.price);
            if (parsed > 0) setSilverRate(parsed);
          }
        }
      });
      return () => {
        pb.collection("gold_rates").unsubscribe("*");
      };
    } catch {
      return undefined;
    }
  }, []);

  const scrollToProducts = () => {
    document.getElementById("vitrine")?.scrollIntoView({ behavior: "smooth" });
  };

  const displayProducts: DisplayProduct[] = useMemo(() => {
    if (!initialProducts || initialProducts.length === 0) return [];

    return initialProducts.map((p, index) => {
      const weight =
        typeof p.weight === "number" && p.weight > 0 ? p.weight : 0;
      const karat = typeof p.karat === "number" && p.karat > 0 ? p.karat : 18;

      const isSilver = isSilverProduct(p);
      let finalPrice = 0;
      const priceCalc = calcProductPrice(
        {
          weight,
          karat,
          wage_percent: p.wage_percent ?? 0,
          profit_percent: p.profit_percent ?? 7,
          tax_percent: p.tax_percent ?? 9,
          metal: isSilver ? "silver" : "gold",
          fixed_price:
            typeof p.fixed_price === "number" && p.fixed_price > 0
              ? p.fixed_price
              : null,
        },
        goldRate,
        silverRate,
      );

      if (priceCalc && priceCalc.total > 0) {
        finalPrice = roundPrice(priceCalc.total);
      } else {
        const rawFallback = p?.fixed_price ?? p?.price ?? p?.selling_price;
        if (typeof rawFallback === "number" && rawFallback > 0) {
          finalPrice = roundPrice(rawFallback);
        }
      }

      return {
        id: String(p?.id ?? `product-${index}`),
        metal: isSilver ? "silver" : "gold",
        cat: normalizeCategory(
          p?.category || p?.type,
          String(p?.title || p?.name || ""),
          Array.isArray(p?.expand?.category) ? p.expand.category : [],
        ),
        tag: p?.tag ? String(p.tag) : null,
        name: p?.title || p?.name || "اثر زرگری پرنا زر",
        desc:
          p?.short_detail ||
          p?.description ||
          "طلای ۱۸ عیار دست‌ساز با کد استاندارد اتحادیه",
        weight,
        karat,
        price:
          finalPrice > 0
            ? `${finalPrice.toLocaleString("fa-IR")} تومان`
            : "تماس بگیرید",
        rawPrice: finalPrice,
        image: getProductImage(p),
        Icon: ProductPlaceholderIcon,
        rawProduct: p,
      };
    });
  }, [initialProducts, goldRate, silverRate]);

  const filteredProducts = useMemo(() => {
    const list =
      filter === "all"
        ? displayProducts
        : displayProducts.filter((p) => p.cat === filter);
    return list.slice(0, 8);
  }, [displayProducts, filter]);

  const giftProducts = useMemo(() => {
    const matched = displayProducts.filter((p) => {
      if (giftTab === "silver") return isSilverProduct(p.rawProduct);
      if (giftTab === "under5") return p.rawPrice > 0 && p.rawPrice <= 5000000;
      if (giftTab === "5to15")
        return p.rawPrice > 5000000 && p.rawPrice <= 15000000;
      if (giftTab === "over15") return p.rawPrice > 15000000;
      return true;
    });
    return matched.slice(0, 4);
  }, [displayProducts, giftTab]);

  const handleQuickAdd = (p: DisplayProduct) => {
    if (!p.rawPrice || p.rawPrice <= 0) {
      toast.error("قیمت این محصول در حال به‌روزرسانی است.");
      return;
    }
    const cartItemId = createCartItemId(p.id);
    addItem({
      id: cartItemId,
      product: {
        ...(p.rawProduct || {}),
        id: p.id,
        title: p.name,
        name: p.name,
        price: p.rawPrice,
        image: p.image || "/banner.webp",
        weight: p.weight,
        karat: p.karat,
      },
      price: p.rawPrice,
      quantity: 1,
    });
    setAddedItems((prev) => [...prev, p.id]);
    toast.success(`«${p.name}» به سبد خرید اضافه شد.`);
    setTimeout(() => {
      setAddedItems((prev) => prev.filter((id) => id !== p.id));
    }, 1800);
  };

  const marqueeCollections = useMemo(
    () => [...collections, ...collections],
    [collections],
  );

  return (
    <main
      className="w-full overflow-x-hidden bg-[#FAF5EE] dark:bg-[#140508] transition-colors"
      dir="rtl"
    >
      {/* 1. CINEMATIC HERO (Fixed Copy + Rotating Background) */}
      <section className="relative min-h-[62vh] sm:min-h-[68vh] flex items-center justify-center overflow-hidden bg-[#140508] text-white">
        {HERO_IMAGES.map((img, idx) => (
          <img
            key={img}
            src={img}
            alt="گالری طلا و نقره پرنا زر"
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${
              idx === heroIdx
                ? "opacity-45 scale-105"
                : "opacity-0 pointer-events-none"
            }`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-[#140508]/90 via-[#2B0810]/65 to-[#140508]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(223,183,108,0.14)_0%,transparent_65%)] pointer-events-none" />

        <div className="relative z-10 max-w-3xl mx-auto px-5 sm:px-8 pt-36 sm:pt-40 pb-14 text-center flex flex-col items-center">
          {goldRate > 0 && (
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#DFB76C]/35 bg-black/40 backdrop-blur-md px-4 py-1.5 text-[11px] sm:text-xs font-bold text-[#DFB76C]">
              <TrendingUp size={13} className="text-emerald-400" />
              <span>نرخ لحظه‌ای طلای ۱۸ عیار:</span>
              <span className="font-mono font-black text-white">
                {goldRate.toLocaleString("fa-IR")} تومان
              </span>
            </div>
          )}

          <span className="text-[10px] sm:text-xs font-mono tracking-[0.35em] text-[#DFB76C] uppercase mb-2.5">
            PARNA ZAR FINE JEWELRY
          </span>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black leading-[1.3] tracking-tight text-white mb-4 font-heading">
            طلای دست‌ساز،{" "}
            <span className="bg-gradient-to-l from-[#DFB76C] via-[#F5E0A8] to-[#DFB76C] bg-clip-text text-transparent">
              هم‌تراز درخشش شما
            </span>
          </h1>

          <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed max-w-xl mb-7">
            زیورآلات طلای ۱۸ عیار (۷۵۰) و نقره ۹۲۵ پرنا زر؛ ساخت مستقیم کارگاهی
            با اجرت شفاف و فاکتور رسمی معتبر.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={scrollToProducts}
              className="w-full sm:w-auto px-7 py-3.5 bg-[#DFB76C] hover:bg-[#E6CA7A] text-[#140508] text-xs sm:text-sm font-black rounded-full transition-all hover:scale-[1.03] shadow-[0_10px_30px_rgba(223,183,108,0.3)] flex items-center justify-center gap-2 cursor-pointer"
            >
              مشاهدۀ ویترین طلا <ArrowLeft size={16} />
            </button>
            <Link
              href="/customer-order"
              className="w-full sm:w-auto px-6 py-3.5 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold rounded-full border border-[#DFB76C]/35 backdrop-blur-md transition flex items-center justify-center gap-2"
            >
              <Sparkles size={15} className="text-[#DFB76C]" /> سفارش ساخت
              اختصاصی
            </Link>
          </div>
        </div>
      </section>

      {/* 2. SHOP BY CATEGORY (4-Column 1:1 Editorial Grid) */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
        <div className="flex items-end justify-between mb-6">
          <div>
            <span className="text-xs font-mono tracking-[0.2em] text-[#3B0B14] dark:text-[#DFB76C] uppercase font-black block">
              SHOP BY CATEGORY
            </span>
            <h2 className="text-sm sm:text-base font-bold text-[#6E3A44] dark:text-zinc-300 mt-0.5">
              دسته‌بندی محصولات
            </h2>
          </div>
          <Link
            href="/products"
            className="text-xs font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline flex items-center gap-1"
          >
            همه محصولات <ArrowLeft size={14} />
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
          {VISUAL_CATEGORIES.map((cat) => (
            <Link key={cat.label} href={cat.href} className="group block">
              <div className="aspect-square w-full overflow-hidden rounded-xl bg-[#FAF6F0] dark:bg-[#1C080E]">
                <img
                  src={cat.image}
                  alt={cat.label}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
              <p className="mt-2.5 text-xs sm:text-sm font-black text-[#3B0B14] dark:text-zinc-100 group-hover:text-[#6E1226] dark:group-hover:text-[#DFB76C] transition">
                {cat.label}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* 2. EDITORIAL COUPLE RINGS (حلقه ست - بدون کادر اضافه) */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-center">
          <div className="relative aspect-square w-full max-w-[460px] mx-auto overflow-hidden rounded-3xl bg-[#140508] shadow-xl">
            <img
              src="/couple-rings.jpg"
              alt="حلقه ست طلای ۱۸ عیار پرنا زر"
              className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
            />
          </div>
          <div className="space-y-5 text-right max-w-xl mx-auto lg:mx-0">
            <span className="text-[11px] font-mono tracking-[0.25em] text-[#6E1226] dark:text-[#DFB76C] uppercase font-bold block">
              COUPLE RINGS
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-[#3B0B14] dark:text-white font-heading">
              حلقه ست
            </h2>
            <p className="text-xs sm:text-base text-[#6E3A44] dark:text-zinc-300 leading-relaxed">
              حلقه‌های ست دست‌ساز پرنا زر با طلای ۱۸ عیار استاندارد ۷۵۰، حکاکی
              اختصاصی تاریخ و نام، و تنظیم دقیق سایز برای ماندگارترین لحظه‌های
              زندگی شما.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/products?category=ring"
                className="inline-flex items-center gap-2 rounded-full bg-[#3B0B14] hover:bg-[#6E1226] text-white dark:bg-[#DFB76C] dark:text-[#140508] px-7 py-3.5 text-xs font-black transition"
              >
                مشاهده حلقه‌های ست <ArrowLeft size={15} />
              </Link>
              <Link
                href="/customer-order"
                className="inline-flex items-center gap-2 rounded-full border border-[#3B0B14]/20 dark:border-white/20 px-6 py-3.5 text-xs font-bold text-[#3B0B14] dark:text-zinc-200 hover:border-[#6E1226] transition"
              >
                سفارش حکاکی اختصاصی
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. NEW ARRIVALS (کارت‌های مینیمال گالری) */}
      {displayProducts.length > 0 && (
        <section className="max-w-[1320px] mx-auto px-5 sm:px-8 pb-16">
          <div className="flex items-end justify-between mb-8 pb-3 border-b border-[#3B0B14]/10 dark:border-white/10">
            <div>
              <span className="text-[10px] font-mono tracking-[0.25em] text-[#6E1226] dark:text-[#DFB76C] uppercase font-bold block mb-1">
                NEW ARRIVALS
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#3B0B14] dark:text-white font-heading">
                جدیدترین آثار گالری
              </h2>
            </div>
            <Link
              href="/products"
              className="text-xs font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline flex items-center gap-1"
            >
              مشاهده همه <ArrowLeft size={14} />
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5 sm:gap-7">
            {displayProducts.slice(0, 4).map((p) => (
              <Link
                key={`new-${p.id}`}
                href={`/products/${p.id}`}
                className="group block"
              >
                <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#FAF6F0] dark:bg-[#1C080E] flex items-center justify-center">
                  {p.image ? (
                    <img
                      src={p.image}
                      alt={p.name}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  ) : (
                    <p.Icon />
                  )}
                </div>
                <div className="pt-3 space-y-1">
                  <h3 className="text-xs sm:text-sm font-black text-[#3B0B14] dark:text-white line-clamp-1 group-hover:text-[#6E1226] dark:group-hover:text-[#DFB76C] transition">
                    {p.name}
                  </h3>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#6E3A44] dark:text-zinc-400">
                      {p.weight} گرم
                    </span>
                    <span className="font-mono font-black text-[#6E1226] dark:text-[#DFB76C]">
                      {p.price}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 4. EXCLUSIVE COLLECTIONS MARQUEE */}
      <section className="w-full py-10 sm:py-14 overflow-hidden">
        <style>{`
          @keyframes scrollLeftContinuous {
            from { transform: translateX(0); }
            to { transform: translateX(-50%); }
          }
          .marquee-track {
            display: flex;
            width: max-content;
            animation: scrollLeftContinuous 75s linear infinite;
          }
          .marquee-track:hover {
            animation-play-state: paused;
          }
        `}</style>

        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 flex items-end justify-between mb-6 pb-3 border-b border-[#3B0B14]/10 dark:border-white/10">
          <div>
            <span className="text-[10px] font-mono tracking-[0.25em] text-[#6E1226] dark:text-[#DFB76C] uppercase font-bold block mb-1">
              EXCLUSIVE COLLECTIONS
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-[#3B0B14] dark:text-white font-heading">
              کالکشن‌های اختصاصی
            </h2>
          </div>
          <Link
            href="/collections"
            className="text-xs font-bold text-[#6E1226] dark:text-[#DFB76C] hover:underline flex items-center gap-1"
          >
            همه کالکشن‌ها <ArrowLeft size={14} />
          </Link>
        </div>

        <div className="relative overflow-hidden" dir="ltr">
          <div className="marquee-track gap-5 px-4">
            {marqueeCollections.map((c, idx) => (
              <Link
                key={`${c.id}-${idx}`}
                href={`/collections/${c.slug || c.id}`}
                dir="rtl"
                className="group relative w-[220px] sm:w-[270px] aspect-square shrink-0 overflow-hidden rounded-2xl bg-[#140508]"
              >
                <img
                  src={getCollectionImage(c)}
                  alt={c.title}
                  className="h-full w-full object-cover opacity-80 transition-transform duration-700 group-hover:scale-108"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <h3 className="text-base font-black font-heading">
                    {c.title}
                  </h3>
                  {c.subtitle && (
                    <p className="text-[11px] text-zinc-300 mt-1 line-clamp-1">
                      {c.subtitle}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. VITRINE SHOWCASE (کارت‌های خلوت و لوکس) */}
      <section
        id="vitrine"
        className="max-w-[1320px] mx-auto px-5 sm:px-8 py-14 sm:py-18"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-3 border-b border-[#3B0B14]/10 dark:border-white/10">
          <div>
            <span className="text-[10px] font-mono tracking-[0.25em] text-[#6E1226] dark:text-[#DFB76C] uppercase font-bold block mb-1">
              SIGNATURE SHOWCASE
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#3B0B14] dark:text-white font-heading">
              ویترین دست‌ساخته‌های منتخب
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  filter === f.key
                    ? "bg-[#3B0B14] text-white dark:bg-[#DFB76C] dark:text-[#140508]"
                    : "text-[#6E3A44] dark:text-zinc-300 hover:text-[#6E1226] dark:hover:text-[#DFB76C]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-7">
            {filteredProducts.map((p) => {
              const isAdded = addedItems.includes(p.id);
              return (
                <div key={p.id} className="group flex flex-col">
                  <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#FAF6F0] dark:bg-[#1C080E] flex items-center justify-center">
                    <Link
                      href={`/products/${p.id}`}
                      className="h-full w-full flex items-center justify-center"
                    >
                      {p.image ? (
                        <img
                          src={p.image}
                          alt={p.name}
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      ) : (
                        <p.Icon />
                      )}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleQuickAdd(p)}
                      aria-label={`افزودن ${p.name} به سبد خرید`}
                      className={`absolute bottom-3 left-3 h-9 w-9 rounded-full flex items-center justify-center shadow-md transition-all cursor-pointer ${
                        isAdded
                          ? "bg-emerald-600 text-white opacity-100"
                          : "bg-white/95 dark:bg-[#140508]/90 text-[#3B0B14] dark:text-[#DFB76C] opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:scale-110"
                      }`}
                    >
                      {isAdded ? <Check size={15} /> : <Plus size={16} />}
                    </button>
                  </div>

                  <div className="pt-3 space-y-1">
                    <Link href={`/products/${p.id}`}>
                      <h3 className="text-xs sm:text-sm font-black text-[#3B0B14] dark:text-white line-clamp-1 group-hover:text-[#6E1226] dark:group-hover:text-[#DFB76C] transition">
                        {p.name}
                      </h3>
                    </Link>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#6E3A44] dark:text-zinc-400">
                        {p.weight > 0 ? `${p.weight} گرم` : `عیار ${p.karat}`}
                      </span>
                      <span className="font-mono font-black text-[#6E1226] dark:text-[#DFB76C]">
                        {p.price}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#3B0B14]/10 dark:border-white/10 bg-white/70 dark:bg-[#1C080E]/60 py-10 text-center text-xs sm:text-sm font-bold text-[#6E3A44] dark:text-zinc-400">
            در این دسته‌بندی فعلاً محصولی ثبت نشده است.
          </div>
        )}

        <div className="mt-12 text-center">
          <Link
            href="/products"
            className="inline-flex items-center gap-2 rounded-full border border-[#3B0B14]/30 dark:border-[#DFB76C]/40 px-8 py-3 text-xs sm:text-sm font-black text-[#3B0B14] dark:text-[#DFB76C] hover:bg-[#3B0B14] hover:text-white dark:hover:bg-[#DFB76C] dark:hover:text-[#140508] transition"
          >
            مشاهده تمام آثار در فروشگاه <ArrowLeft size={16} />
          </Link>
        </div>
      </section>

      {/* 5.5 GIFT BY BUDGET (Interactive Product Row) */}
      <section className="max-w-[1320px] mx-auto px-5 sm:px-8 pb-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 pb-3 border-b border-[#3B0B14]/10 dark:border-white/10">
          <div>
            <span className="text-[10px] font-mono tracking-[0.25em] text-[#6E1226] dark:text-[#DFB76C] uppercase font-bold block mb-1">
              GIFT GUIDE
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-[#3B0B14] dark:text-white font-heading flex items-center gap-2">
              <Gift size={20} className="text-[#6E1226] dark:text-[#DFB76C]" />
              پیشنهاد هدیه بر اساس بودجه
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {GIFT_BUDGETS.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => setGiftTab(g.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  giftTab === g.key
                    ? "bg-[#3B0B14] text-white dark:bg-[#DFB76C] dark:text-[#140508]"
                    : "bg-white dark:bg-[#1C080E] text-[#6E3A44] dark:text-zinc-300 border border-[#3B0B14]/10 dark:border-white/10"
                }`}
              >
                {g.title}
              </button>
            ))}
          </div>
        </div>
        {giftProducts.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5 sm:gap-7">
            {giftProducts.map((p) => (
              <Link
                key={`gift-${p.id}`}
                href={`/products/${p.id}`}
                className="group block"
              >
                <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#FAF6F0] dark:bg-[#1C080E] flex items-center justify-center">
                  {p.image ? (
                    <img
                      src={p.image}
                      alt={p.name}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                  ) : (
                    <p.Icon />
                  )}
                </div>
                <div className="pt-3 space-y-1">
                  <h3 className="text-xs sm:text-sm font-black text-[#3B0B14] dark:text-white line-clamp-1 group-hover:text-[#6E1226] dark:group-hover:text-[#DFB76C] transition">
                    {p.name}
                  </h3>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#6E3A44] dark:text-zinc-400">
                      {p.weight} گرم
                    </span>
                    <span className="font-mono font-black text-[#6E1226] dark:text-[#DFB76C]">
                      {p.price}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#3B0B14]/10 dark:border-white/10 bg-white/70 dark:bg-[#1C080E]/60 py-10 text-center text-xs sm:text-sm font-bold text-[#6E3A44] dark:text-zinc-400">
            در این بازه بودجه فعلاً محصولی موجود نیست.
          </div>
        )}
      </section>

      {/* 5.8 CUSTOMER REVIEWS CAROUSEL */}
      <section className="w-full py-12 sm:py-16 overflow-hidden bg-[#F4EDE3] dark:bg-[#19060B]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 text-center mb-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-[#1C080E] px-4 py-1.5 text-[11px] font-bold text-[#3B0B14] dark:text-zinc-200 shadow-xs border border-[#DFB76C]/30 mb-3">
            <span className="flex items-center gap-0.5 text-amber-500">
              <Star size={12} fill="currentColor" />
              <Star size={12} fill="currentColor" />
              <Star size={12} fill="currentColor" />
              <Star size={12} fill="currentColor" />
              <Star size={12} fill="currentColor" />
            </span>
            <span>۴.۹ از ۵ — بیش از ۵۵ نظر</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#3B0B14] dark:text-white font-heading">
            تجربه خرید مشتریان پرنا زر
          </h2>
        </div>

        <div className="relative overflow-hidden" dir="ltr">
          <div className="marquee-track gap-4 sm:gap-5 px-4">
            {[...CUSTOMER_REVIEWS, ...CUSTOMER_REVIEWS].map((rev, idx) => (
              <div
                key={`${rev.name}-${idx}`}
                dir="rtl"
                className="w-[270px] sm:w-[310px] shrink-0 rounded-2xl bg-white dark:bg-[#1C080E] p-5 shadow-xs border border-[#3B0B14]/5 dark:border-white/10 flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-0.5 text-amber-500">
                    <Star size={13} fill="currentColor" />
                    <Star size={13} fill="currentColor" />
                    <Star size={13} fill="currentColor" />
                    <Star size={13} fill="currentColor" />
                    <Star size={13} fill="currentColor" />
                  </span>
                  <Quote
                    size={16}
                    className="text-[#3B0B14]/20 dark:text-white/20"
                  />
                </div>
                <p className="text-xs text-[#3B0B14] dark:text-zinc-200 leading-relaxed min-h-[48px]">
                  {rev.text}
                </p>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#3B0B14]/5 dark:border-white/10">
                  <span className="text-xs font-black text-[#3B0B14] dark:text-zinc-100">
                    {rev.name}
                  </span>
                  <span className="h-7 w-7 rounded-full bg-[#3B0B14]/10 dark:bg-white/10 flex items-center justify-center text-[11px] font-black text-[#6E1226] dark:text-[#DFB76C]">
                    {rev.name.charAt(0)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. UNIFIED LUXURY VIP CLUB & GUARANTEE SECTION */}
      <section className="w-full bg-gradient-to-b from-[#2B0810] to-[#1D050A] text-white py-14 sm:py-20 border-b border-[#DFB76C]/20">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <span className="text-[10px] font-mono tracking-[0.25em] text-[#DFB76C] uppercase font-bold block">
                PARNA ZAR VIP CLUB & GUARANTEE
              </span>
              <h2 className="text-2xl sm:text-3xl font-black font-heading">
                باشگاه مشتریان و ضمانت اصالت پرنا زر
              </h2>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                با عضویت در باشگاه مشتریان پرنا زر، از تخفیف‌های ویژه اجرت ساخت،
                اولویت در کالکشن‌های محدود و خدمات رایگان پولیش و آبکاری سالانه
                بهره‌مند شوید.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-[#DFB76C] hover:bg-[#E6CA7A] px-7 py-3.5 text-xs font-black text-[#140508] transition"
              >
                عضویت در باشگاه مشتریان <ArrowLeft size={15} />
              </Link>
              <Link
                href="/story"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 hover:border-[#DFB76C] px-6 py-3.5 text-xs font-bold text-white transition"
              >
                درباره کارگاه پرنا زر
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 pt-8 border-t border-[#DFB76C]/20">
            <div className="flex items-start gap-3">
              <ShieldCheck
                size={20}
                className="text-[#DFB76C] shrink-0 mt-0.5"
              />
              <div>
                <h3 className="text-xs sm:text-sm font-black">
                  کد استاندارد ۷۵۰ / ۹۲۵
                </h3>
                <p className="text-[11px] text-zinc-400 mt-1">
                  تضمین قطعی عیار طلا و نقره
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <FileText size={20} className="text-[#DFB76C] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs sm:text-sm font-black">
                  فاکتور رسمی معتبر
                </h3>
                <p className="text-[11px] text-zinc-400 mt-1">
                  تفکیک دقیق وزن، اجرت و مالیات
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Gem size={20} className="text-[#DFB76C] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs sm:text-sm font-black">
                  اجرت شفاف کارگاهی
                </h3>
                <p className="text-[11px] text-zinc-400 mt-1">
                  ساخت مستقیم بدون واسطه
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Truck size={20} className="text-[#DFB76C] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs sm:text-sm font-black">
                  ارسال بیمه‌شده سراسری
                </h3>
                <p className="text-[11px] text-zinc-400 mt-1">
                  بسته‌بندی هدیه لوکس و امن
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
