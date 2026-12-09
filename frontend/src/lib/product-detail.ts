import { cache } from "react";
import pb from "@/lib/pocketbase";
import { roundPrice } from "@/lib/format";

export function formatProductPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) {
    return "تماس بگیرید";
  }
  
  return `${roundPrice(price).toLocaleString("fa-IR")} تومان`;
}

export type ProductColorType = "زرد" | "سفید" | "رزگلد" | "دو رنگ" | string;

export type ProductVariantType = {
  id: string;
  collectionId?: string;
  collectionName?: string;
  product: string;
  weight: number;
  stock: number;
  sku: string;
  is_default: boolean;
  created?: string;
  updated?: string;
};

export type ProductType = {
  id: string;
  title: string;
  description: string;
  colour: ProductColorType;
  metal?: "gold" | "silver" | string | null;
  fixed_price?: number | null;
  short_detail: string;
  images: string[];
  isactive: boolean;
  stock: number | null;
  sku: string;
  weight: number | null;
  karat: number | null;
  price: number | null;
  wage_percent: number | null;
  profit_percent: number | null;
  tax_percent: number | null;
  lead_time_days: number | null; // فیلد روزهای زمان ساخت
  category: string | null; // فیلد دسته‌بندی (ریلیشن پاکت‌بیس)
  category_slugs?: string[] | null;
  category_names?: string[] | null;
  variants: ProductVariantType[];
  created: string;
  updated: string;
};

export type PriceInfo = {
  raw: number;
  wage: number;
  profit: number;
  tax: number;
  total: number;
  baseGramPrice: number;
  isFixedPrice?: boolean;
};

type GoldRateRecord = {
  id: string;
  symbol?: string;
  name?: string;
  price?: number | string | null;
  change_percent?: number | string | null;
  unit?: string;
  updated?: string;
};

function toText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * تبدیل و یکپارچه‌سازی رنگ به مقادیر: "زرد" | "سفید" | "رزگلد" | "دو رنگ"
 */
function normalizeProductColor(value: unknown): ProductColorType {
  const raw = toText(value).trim().toLowerCase();

  if (!raw) return "زرد";

  if (raw === "سفید" || raw.includes("white")) {
    return "سفید";
  }
  if (raw === "رزگلد" || raw === "رز گلد" || raw.includes("rose")) {
    return "رزگلد";
  }
  if (
    raw === "دو رنگ" ||
    raw === "دورنگ" ||
    raw.includes("bicolor") ||
    raw.includes("two-tone") ||
    raw.includes("twotone")
  ) {
    return "دو رنگ";
  }
  if (raw === "زرد" || raw.includes("yellow") || raw.includes("gold")) {
    return "زرد";
  }

  // اگر متن سفارشی دیگری ثبت شده بود عیناً حفظ می‌شود
  return toText(value).trim();
}

function toNumber(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const normalizedValue =
    typeof value === "string"
      ? value
          .replace(/,/g, "")
          .replace(/،/g, "")
          .trim()
      : value;

  const numberValue = Number(normalizedValue);

  if (!Number.isFinite(numberValue)) {
    return null;
  }

  return numberValue;
}

function toPositiveNumber(value: unknown): number {
  const numberValue = toNumber(value);

  if (
    numberValue === null ||
    numberValue < 0
  ) {
    return 0;
  }

  return numberValue;
}

function toBoolean(value: unknown): boolean {
  return value === true;
}

function escapePocketBaseFilterValue(
  value: string,
): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
}

function normalizeProductVariant(
  record: Record<string, unknown>,
): ProductVariantType {
  return {
    id: toText(record.id),
    collectionId: toText(record.collectionId) || undefined,
    collectionName: toText(record.collectionName) || undefined,
    product: toText(record.product),
    weight: toPositiveNumber(record.weight),
    stock: Math.floor(
      toPositiveNumber(record.stock),
    ),
    sku: toText(record.sku).trim(),
    is_default: toBoolean(record.is_default),
    created: toText(record.created) || undefined,
    updated: toText(record.updated) || undefined,
  };
}

async function getProductVariants(
  productId: string,
): Promise<ProductVariantType[]> {
  try {
    const safeProductId =
      escapePocketBaseFilterValue(productId);

    const records = await pb
      .collection("product_variants")
      .getFullList({
        filter: `product = "${safeProductId}"`,
        sort: "-is_default,weight",
        requestKey: null,
      });

    return records
      .map((record) =>
        normalizeProductVariant(
          record as unknown as Record<
            string,
            unknown
          >,
        ),
      )
      .filter(
        (variant) =>
          variant.id.length > 0 &&
          variant.weight > 0,
      );
  } catch (error) {
    console.error(
      "خطا در دریافت ورییشن‌های محصول از PocketBase:",
      error,
    );

    return [];
  }
}

export const getProductById = cache(async (
  id: string,
): Promise<ProductType | null> => {
  try {
    const record = await pb
      .collection("products")
      .getOne(id, {
        expand: "category",
        requestKey: null,
      });

    if (record.isactive === false) {
      return null;
    }

    const imageNames = Array.isArray(record.images)
      ? record.images.filter(
          (image): image is string =>
            typeof image === "string" &&
            image.trim().length > 0,
        )
      : [];

    const imageUrls = imageNames.map((imageName) =>
      pb.files.getURL(record, imageName),
    );

    const variants = await getProductVariants(
      record.id,
    );

    const productWeight = toNumber(
      record.weight,
    );

    const productStock = Math.floor(
      toPositiveNumber(record.stock),
    );

    // خواندن مقدار از فیلد color یا colour و نرمال‌سازی به چهار رنگ استاندارد
    const normalizedColor = normalizeProductColor(
      record.color ?? record.colour,
    );

    const expandObj = (record.expand as Record<string, unknown>) || {};
    const expandCats = Array.isArray(expandObj.category)
      ? (expandObj.category as Array<{ id?: string; name?: string; slug?: string }>)
      : [];
    const categorySlugs = expandCats
      .map((c) => (c && typeof c.slug === "string" ? c.slug.toLowerCase().trim() : ""))
      .filter(Boolean);
    const categoryNames = expandCats
      .map((c) => (c && typeof c.name === "string" ? c.name.trim() : ""))
      .filter(Boolean);

    const productTitle = toText(record.title).trim() || "محصول بدون نام";
    const productKarat = toNumber(record.karat);
    const productSku = toText(record.sku).trim();
    const rawMetal = toText(record.metal).trim().toLowerCase();
    const resolvedMetal: "gold" | "silver" =
      rawMetal === "silver" ||
      categorySlugs.includes("silver") ||
      categoryNames.some((n) => n.includes("نقره")) ||
      (productKarat !== null && productKarat >= 900) ||
      productSku.toUpperCase().startsWith("SLV") ||
      productTitle.includes("نقره")
        ? "silver"
        : "gold";

    const fixedPrice = toNumber(record.fixed_price);

    const product: ProductType = {
      id: record.id,
      title: productTitle,
      description: toText(
        record.description,
      ),
      short_detail: toText(
        record.short_detail,
      ),
      images: imageUrls,
      isactive: toBoolean(
        record.isactive,
      ),
      stock: productStock,
      sku: productSku,
      weight: productWeight,
      karat: productKarat,
      metal: resolvedMetal,
      fixed_price: fixedPrice,
      price: fixedPrice && fixedPrice > 0 ? fixedPrice : null,
      wage_percent: toNumber(
        record.wage_percent,
      ),
      profit_percent: toNumber(
        record.profit_percent,
      ),
      tax_percent: toNumber(
        record.tax_percent,
      ),
      colour: normalizedColor,
      lead_time_days: toNumber(record.lead_time_days),
      category: Array.isArray(record.category)
        ? record.category.join(",")
        : toText(record.category) || null,
      category_slugs: categorySlugs,
      category_names: categoryNames,
      variants,
      created: toText(
        record.created,
      ),
      updated: toText(
        record.updated,
      ),
    };

    return product;
  } catch (error) {
    console.error(
      "خطا در دریافت محصول از PocketBase:",
      error,
    );

    return null;
  }
});

export function getProductTitle(
  product: ProductType | null | undefined,
): string {
  return (
    product?.title?.trim() ||
    "محصول بدون نام"
  );
}

const FALLBACK_GOLD_RATE = 25658600;
const FALLBACK_SILVER_RATE = 350000;

async function fetchRateRecords(): Promise<GoldRateRecord[]> {
  try {
    return await pb.collection("gold_rates").getFullList<GoldRateRecord>({
      requestKey: null,
    });
  } catch {
    return [];
  }
}

export async function getGoldGramPrice(): Promise<number> {
  try {
    const records = await fetchRateRecords();
    const target =
      records.find((r) => r.symbol === "IR_GOLD_18K") ||
      records.find((r) => r.symbol === "geram18") ||
      records.find((r) => r.name?.includes("18") || r.name?.includes("۱۸")) ||
      records[0];

    const parsedPrice = target ? toNumber(target.price) : null;
    if (parsedPrice !== null && parsedPrice > 0 && Number.isFinite(parsedPrice)) {
      return parsedPrice;
    }
    return FALLBACK_GOLD_RATE;
  } catch (error: unknown) {
    console.error("خطا در دریافت قیمت طلای ۱۸ عیار از gold_rates، استفاده از نرخ پیش‌فرض:", error);
    return FALLBACK_GOLD_RATE;
  }
}

export async function getSilverGramPrice(): Promise<number> {
  try {
    const records = await fetchRateRecords();
    const target =
      records.find((r) => r.symbol === "IR_SILVER_925") ||
      records.find((r) => r.symbol === "IR_SILVER_999") ||
      records.find((r) => r.name?.includes("نقره") || r.symbol?.toLowerCase().includes("silver"));

    const parsedPrice = target ? toNumber(target.price) : null;
    if (parsedPrice !== null && parsedPrice > 0 && Number.isFinite(parsedPrice)) {
      return parsedPrice;
    }
    return FALLBACK_SILVER_RATE;
  } catch {
    return FALLBACK_SILVER_RATE;
  }
}

export async function getMetalGramPrices(): Promise<{ goldRate: number; silverRate: number }> {
  const records = await fetchRateRecords();
  const goldTarget =
    records.find((r) => r.symbol === "IR_GOLD_18K") ||
    records.find((r) => r.symbol === "geram18") ||
    records.find((r) => r.name?.includes("18") || r.name?.includes("۱۸"));
  const silverTarget =
    records.find((r) => r.symbol === "IR_SILVER_925") ||
    records.find((r) => r.symbol === "IR_SILVER_999") ||
    records.find((r) => r.name?.includes("نقره") || r.symbol?.toLowerCase().includes("silver"));

  const parsedGold = goldTarget ? toNumber(goldTarget.price) : null;
  const parsedSilver = silverTarget ? toNumber(silverTarget.price) : null;

  return {
    goldRate: parsedGold !== null && parsedGold > 0 ? parsedGold : FALLBACK_GOLD_RATE,
    silverRate: parsedSilver !== null && parsedSilver > 0 ? parsedSilver : FALLBACK_SILVER_RATE,
  };
}

export function calcProductPrice(
  product: Partial<
    Pick<
      ProductType,
      | "weight"
      | "karat"
      | "wage_percent"
      | "profit_percent"
      | "tax_percent"
      | "metal"
      | "fixed_price"
      | "sku"
      | "title"
      | "category_slugs"
      | "category_names"
    >
  >,
  goldGramPrice: number,
  silverGramPrice: number = FALLBACK_SILVER_RATE,
): PriceInfo | null {
  const fixedPrice = product.fixed_price ?? null;
  if (fixedPrice !== null && fixedPrice > 0 && Number.isFinite(fixedPrice)) {
    return {
      raw: Math.round(fixedPrice),
      wage: 0,
      profit: 0,
      tax: 0,
      total: Math.round(fixedPrice),
      baseGramPrice: 0,
      isFixedPrice: true,
    };
  }

  const weight = product.weight ?? 0;
  const isSilver =
    product.metal === "silver" ||
    product.metal === "نقره" ||
    (Array.isArray(product.category_slugs) && product.category_slugs.includes("silver")) ||
    (Array.isArray(product.category_names) && product.category_names.some((n) => n.includes("نقره"))) ||
    (product.karat !== null && product.karat !== undefined && product.karat >= 900) ||
    String(product.sku || "").toUpperCase().startsWith("SLV");

  const effectiveGramPrice = isSilver ? silverGramPrice : goldGramPrice;

  if (
    weight <= 0 ||
    !Number.isFinite(weight) ||
    effectiveGramPrice <= 0 ||
    !Number.isFinite(effectiveGramPrice)
  ) {
    return null;
  }

  const karat =
    product.karat !== null &&
    product.karat !== undefined &&
    product.karat > 0
      ? product.karat
      : isSilver
      ? 925
      : 18;

  const wagePercent = product.wage_percent ?? 0;
  const profitPercent = product.profit_percent ?? 7;
  const taxPercent = product.tax_percent ?? 9;

  const purityFactor = isSilver
    ? karat >= 900
      ? karat / 925
      : 1
    : karat / 18;

  // ۱. ارزش فلز خام
  const raw = weight * effectiveGramPrice * purityFactor;

  // ۲. اجرت ساخت کارگاه
  const wage = raw * (wagePercent / 100);

  // ۳. سود مصوب اتحادیه
  const profit = (raw + wage) * (profitPercent / 100);

  // ۴. مالیات بر ارزش افزوده قانونی
  const tax = (wage + profit) * (taxPercent / 100);

  // ۵. قیمت کل نهایی
  const total = raw + wage + profit + tax;

  return {
    raw: Math.round(raw),
    wage: Math.round(wage),
    profit: Math.round(profit),
    tax: Math.round(tax),
    total: Math.round(total),
    baseGramPrice: effectiveGramPrice,
    isFixedPrice: false,
  };
}