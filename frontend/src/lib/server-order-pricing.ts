import type PocketBase from "pocketbase";
import { roundPrice } from "@/lib/format";
import { syncGoldRatesWithPb } from "@/lib/gold-sync";
import { calcProductPrice, type PriceInfo } from "@/lib/product-detail";
import { isSilverProduct } from "@/lib/products";
import { escapePbFilterValue } from "@/lib/sms-auth-store";

export const GOLD_RATE_MAX_AGE_MS = 30 * 60 * 1000; // حداکثر ۳۰ دقیقه اعتبار نرخ طلا
export const INSURED_SHIPPING_FEE = 120000; // هزینه ارسال بیمه‌شده به تومان

export interface CheckoutCartInputItem {
  productId: string;
  selectedVariantId?: string | null;
  quantity: number;
  isInstallment?: boolean;
  installmentCount?: number;
}

export interface PricedOrderItem {
  productId: string;
  selectedVariantId?: string | null;
  productTitle: string;
  metal: "gold" | "silver";
  quantity: number;
  weight: number;
  totalWeight: number;
  installmentWeight?: number;
  colour: string;
  goldPricePerGram: number;
  unitFullPrice: number;
  unitPrice: number;
  totalPrice: number;
  isInstallment: boolean;
  installmentNumber?: number;
  installmentTotalCount?: number;
}

export interface ServerOrderCalculationResult {
  items: PricedOrderItem[];
  subtotalAmount: number;
  shippingCost: number;
  discountPercent: number;
  discountRecordId: string | null;
  totalAmount: number;
}

export interface ServerProductPricingResult {
  product: Record<string, unknown>;
  baseTitle: string;
  metal: "gold" | "silver";
  effectiveWeight: number;
  selectedVariantId: string | null;
  priceInfo: PriceInfo;
}

function toFinite(val: unknown): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
}

export async function fetchLiveMetalRates(
  adminPb: PocketBase,
): Promise<{ goldRate: number; silverRate: number }> {
  let goldRate = 25658600;
  let silverRate = 350000;

  try {
    const records = await adminPb.collection("gold_rates").getFullList({
      requestKey: null,
    });
    const goldTarget =
      records.find((r) => r.symbol === "IR_GOLD_18K") ||
      records.find((r) => r.symbol === "geram18");
    const silverTarget =
      records.find((r) => r.symbol === "IR_SILVER_925") ||
      records.find((r) => r.symbol === "IR_SILVER_999");

    if (goldTarget && toFinite(goldTarget.price) > 0) {
      goldRate = toFinite(goldTarget.price);
    }
    if (silverTarget && toFinite(silverTarget.price) > 0) {
      silverRate = toFinite(silverTarget.price);
    }
  } catch {
    // Fallback to baseline rates if gold_rates table is temporarily empty
  }

  return { goldRate, silverRate };
}

export async function calculateServerProductPricing(
  adminPb: PocketBase,
  params: {
    productId: string;
    selectedVariantId?: string | null;
    goldRate: number;
    silverRate: number;
    requireActive?: boolean;
  },
): Promise<ServerProductPricingResult> {
  const productId = String(params.productId || "").trim();
  if (!productId || !/^[a-zA-Z0-9_-]{5,30}$/.test(productId)) {
    throw new Error("شناسه محصول نامعتبر است.");
  }

  const product = await adminPb
    .collection("products")
    .getOne(productId, { expand: "category", requestKey: null })
    .catch(() => null);

  if (
    !product ||
    (params.requireActive !== false && product.isactive === false)
  ) {
    throw new Error("یکی از محصولات سبد خرید یافت نشد یا غیرفعال است.");
  }

  const expandObj = (product.expand as Record<string, unknown>) || {};
  const expandCats = Array.isArray(expandObj.category)
    ? (expandObj.category as Array<{ name?: string; slug?: string }>)
    : [];
  const categorySlugs = expandCats
    .map((c) => (c?.slug ? String(c.slug).toLowerCase().trim() : ""))
    .filter(Boolean);
  const categoryNames = expandCats
    .map((c) => (c?.name ? String(c.name).trim() : ""))
    .filter(Boolean);

  let effectiveWeight = toFinite(product.weight);
  const selectedVariantId = params.selectedVariantId
    ? String(params.selectedVariantId).trim()
    : null;

  if (selectedVariantId) {
    if (!/^[a-zA-Z0-9_-]{5,30}$/.test(selectedVariantId)) {
      throw new Error("شناسه سایز/وزن انتخابی نامعتبر است.");
    }
    const safeVariantId = escapePbFilterValue(selectedVariantId);
    const safeProductId = escapePbFilterValue(productId);
    const variant = await adminPb
      .collection("product_variants")
      .getFirstListItem(
        `id = "${safeVariantId}" && product = "${safeProductId}"`,
        {
          requestKey: null,
        },
      )
      .catch(() => null);

    if (!variant) {
      throw new Error(
        `گزینه انتخابی برای محصول «${product.title || productId}» یافت نشد.`,
      );
    }
    if (
      params.requireActive !== false &&
      variant.stock !== null &&
      variant.stock !== undefined &&
      variant.stock !== "" &&
      Number.isFinite(Number(variant.stock)) &&
      Number(variant.stock) <= 0
    ) {
      throw new Error(
        `گزینه انتخابی برای محصول «${product.title || productId}» در حال حاضر ناموجود است.`,
      );
    }
    effectiveWeight = toFinite(variant.weight);
  } else if (
    params.requireActive !== false &&
    product.stock !== null &&
    product.stock !== undefined &&
    product.stock !== "" &&
    Number.isFinite(Number(product.stock)) &&
    Number(product.stock) <= 0
  ) {
    throw new Error(
      `محصول «${product.title || productId}» در حال حاضر ناموجود است.`,
    );
  }

  const productForDetection: Record<string, unknown> = {
    ...product,
    category_slugs: categorySlugs,
    category_names: categoryNames,
  };
  const metal: "gold" | "silver" = isSilverProduct(productForDetection)
    ? "silver"
    : "gold";

  const fixedPrice = toFinite(product.fixed_price);
  const priceInfo = calcProductPrice(
    {
      weight: effectiveWeight,
      karat: product.karat ? toFinite(product.karat) : null,
      wage_percent:
        product.wage_percent !== undefined
          ? toFinite(product.wage_percent)
          : null,
      profit_percent:
        product.profit_percent !== undefined
          ? toFinite(product.profit_percent)
          : null,
      tax_percent:
        product.tax_percent !== undefined
          ? toFinite(product.tax_percent)
          : null,
      metal,
      fixed_price: fixedPrice > 0 ? fixedPrice : null,
      sku: String(product.sku || ""),
      title: String(product.title || ""),
      category_slugs: categorySlugs,
      category_names: categoryNames,
    },
    params.goldRate,
    params.silverRate,
  );

  if (!priceInfo || priceInfo.total <= 0) {
    throw new Error(
      `قیمت محصول «${product.title || productId}» قابل محاسبه نیست.`,
    );
  }

  const baseTitle = String(
    product.title || product.name || "محصول گالری پرنا زر",
  ).trim();

  return {
    product,
    baseTitle,
    metal,
    effectiveWeight,
    selectedVariantId,
    priceInfo,
  };
}

export async function validateDiscountCodeServer(
  adminPb: PocketBase,
  rawCode: string,
): Promise<{
  valid: boolean;
  id: string | null;
  discountPercent: number;
  code: string;
}> {
  const cleaned = String(rawCode || "").trim();
  if (!cleaned || cleaned.length > 64) {
    return { valid: false, id: null, discountPercent: 0, code: "" };
  }

  try {
    const safeCode = escapePbFilterValue(cleaned);
    const records = await adminPb.collection("discounts").getList(1, 1, {
      filter: `code = "${safeCode}" && isActive = true`,
      requestKey: null,
    });

    if (records.items.length === 0) {
      return { valid: false, id: null, discountPercent: 0, code: "" };
    }

    const coupon = records.items[0];
    const percent = Math.min(
      100,
      Math.max(0, toFinite(coupon.discountPercent)),
    );
    return {
      valid: true,
      id: coupon.id,
      discountPercent: percent,
      code: String(coupon.code || cleaned),
    };
  } catch {
    return { valid: false, id: null, discountPercent: 0, code: "" };
  }
}

function isRateRecordFresh(
  record: Record<string, unknown> | undefined,
  maxAgeMs = GOLD_RATE_MAX_AGE_MS,
): boolean {
  if (!record) return false;
  const price = toFinite(record.price);
  if (price <= 0) return false;

  const updatedRaw = String(record.updated || record.created || "").trim();
  if (!updatedRaw) return false;

  const updatedMs = new Date(updatedRaw).getTime();
  if (!Number.isFinite(updatedMs)) return false;

  return Date.now() - updatedMs <= maxAgeMs;
}

/**
 * دریافت نرخ لحظه‌ای معتبر با بررسی تازه بودن (کمتر از ۳۰ دقیقه) و همگام‌سازی خودکار در صورت منقضی بودن
 */
export async function fetchFreshMetalRatesOrFail(
  adminPb: PocketBase,
): Promise<{ goldRate: number; silverRate: number }> {
  let records = await adminPb
    .collection("gold_rates")
    .getFullList({ requestKey: null })
    .catch(() => []);

  let goldTarget =
    records.find((r) => r.symbol === "IR_GOLD_18K") ||
    records.find((r) => r.symbol === "geram18");

  if (!isRateRecordFresh(goldTarget)) {
    try {
      await syncGoldRatesWithPb(adminPb);
      records = await adminPb
        .collection("gold_rates")
        .getFullList({ requestKey: null })
        .catch(() => []);
      goldTarget =
        records.find((r) => r.symbol === "IR_GOLD_18K") ||
        records.find((r) => r.symbol === "geram18");
    } catch (syncErr) {
      console.error(
        "Auto gold rate refresh failed during order pricing:",
        syncErr,
      );
    }
  }

  if (!isRateRecordFresh(goldTarget)) {
    throw new Error(
      "نرخ لحظه‌ای طلا در دسترس نیست یا منقضی شده است (بیش از ۳۰ دقیقه از آخرین بروزرسانی گذشته و همگام‌سازی خودکار ناموفق بود). ثبت سفارش موقتاً امکان‌پذیر نیست.",
    );
  }

  const goldRate = Math.round(toFinite(goldTarget?.price));
  const silverTarget =
    records.find((r) => r.symbol === "IR_SILVER_925") ||
    records.find((r) => r.symbol === "IR_SILVER_999");
  const silverPrice = silverTarget
    ? Math.round(toFinite(silverTarget.price))
    : 0;

  return {
    goldRate,
    silverRate: silverPrice > 0 ? silverPrice : 350000,
  };
}

export async function calculateServerOrderTotals(
  adminPb: PocketBase,
  rawItems: CheckoutCartInputItem[],
  discountCode?: string,
): Promise<ServerOrderCalculationResult> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error("سبد خرید خالی است.");
  }

  const { goldRate, silverRate } = await fetchFreshMetalRatesOrFail(adminPb);

  let roundingUnit = 1000;
  try {
    const settingsPage = await adminPb.collection("settings").getList(1, 1, {
      sort: "-id",
      requestKey: null,
    });
    const ru = Number(settingsPage.items[0]?.roundingUnit);
    if (Number.isFinite(ru) && ru >= 1) {
      roundingUnit = ru;
    }
  } catch {
    // Use default 1000 Toman rounding unit
  }

  const pricedItems: PricedOrderItem[] = [];

  const validatedInputs = rawItems.map((input) => {
    const quantity = Math.floor(toFinite(input?.quantity));
    if (quantity < 1 || quantity > 50) {
      throw new Error("تعداد انتخاب‌شده برای محصول نامعتبر است.");
    }
    return { input, quantity };
  });

  const resolvedProducts = await Promise.all(
    validatedInputs.map(({ input }) =>
      calculateServerProductPricing(adminPb, {
        productId: input?.productId,
        selectedVariantId: input?.selectedVariantId,
        goldRate,
        silverRate,
        requireActive: true,
      }),
    ),
  );

  for (let i = 0; i < validatedInputs.length; i++) {
    const { input, quantity } = validatedInputs[i];
    const {
      product,
      baseTitle,
      metal,
      effectiveWeight,
      selectedVariantId,
      priceInfo,
    } = resolvedProducts[i];

    // بررسی کفایت موجودی برای تعداد درخواستی
    if (
      !selectedVariantId &&
      product.stock !== null &&
      product.stock !== undefined &&
      product.stock !== ""
    ) {
      const available = Number(product.stock);
      if (Number.isFinite(available) && available < quantity) {
        throw new Error(
          `موجودی محصول «${baseTitle}» کمتر از تعداد درخواستی است.`,
        );
      }
    }

    const isInstallment = Boolean(input.isInstallment);

    // خرید اقساطی ۳ قسطه به طور کامل غیرفعال شده است
    if (isInstallment) {
      throw new Error("خرید اقساطی در حال حاضر غیرفعال است.");
    }

    const unitFullPrice = Math.round(roundPrice(priceInfo.total, roundingUnit));
    const roundedTotalWeight = Math.round(effectiveWeight * 100) / 100;
    const roundedInstallmentWeight =
      Math.round((effectiveWeight / 3) * 100) / 100;

    // مبلغ قسط اول نقره بر اساس ۱/۳ قیمت کل نقره (یا قیمت روز نقره ۹۲۵)، و برای طلا ۱/۳ قیمت کل طلا
    const unitPayablePrice = isInstallment
      ? Math.round(roundPrice(Math.ceil(unitFullPrice / 3), roundingUnit))
      : unitFullPrice;

    const itemTotal = Math.round(
      roundPrice(unitPayablePrice * quantity, roundingUnit),
    );
    const productTitle = isInstallment
      ? metal === "silver"
        ? `${baseTitle} (طرح ۳ قسطه نقره - قسط اول از ۳${roundedInstallmentWeight > 0 ? ` - سهم: ${roundedInstallmentWeight.toFixed(2)} گرم` : ""})`
        : `${baseTitle} (قسط اول از ۳ - وزن سهمی: ${roundedInstallmentWeight.toFixed(2)} گرم)`
      : baseTitle;

    pricedItems.push({
      productId: String(product.id),
      selectedVariantId,
      productTitle,
      metal,
      quantity,
      weight: isInstallment ? roundedInstallmentWeight : roundedTotalWeight,
      totalWeight: roundedTotalWeight,
      installmentWeight: isInstallment ? roundedInstallmentWeight : undefined,
      colour: String(
        product.colour ||
          product.color ||
          (metal === "silver" ? "سفید" : "زرد"),
      ),
      goldPricePerGram: priceInfo.baseGramPrice,
      unitFullPrice,
      unitPrice: unitPayablePrice,
      totalPrice: itemTotal,
      isInstallment,
      installmentNumber: isInstallment ? 1 : undefined,
      installmentTotalCount: isInstallment ? 3 : undefined,
    });
  }

  const subtotalAmount = roundPrice(
    pricedItems.reduce((sum, item) => sum + item.totalPrice, 0),
    roundingUnit,
  );

  let discountPercent = 0;
  let discountRecordId: string | null = null;

  if (discountCode?.trim()) {
    const discount = await validateDiscountCodeServer(adminPb, discountCode);
    if (!discount.valid) {
      throw new Error("کد تخفیف وارد شده معتبر نیست یا منقضی شده است.");
    }
    discountPercent = discount.discountPercent;
    discountRecordId = discount.id;
  }

  const discountedSubtotal = Math.round(
    roundPrice(subtotalAmount * (1 - discountPercent / 100), roundingUnit),
  );
  const totalAmount = discountedSubtotal + INSURED_SHIPPING_FEE;
  if (!Number.isInteger(totalAmount) || totalAmount <= 0) {
    throw new Error("مبلغ نهایی سفارش معتبر نیست.");
  }

  return {
    items: pricedItems,
    subtotalAmount,
    shippingCost: INSURED_SHIPPING_FEE,
    discountPercent,
    discountRecordId,
    totalAmount,
  };
}

export const UNPAID_ORDER_EXPIRY_MS = 15 * 60 * 1000; // ۱۵ دقیقه مهلت پرداخت سفارش

export function isUnpaidOrderExpired(createdAt: unknown): boolean {
  const raw = String(createdAt || "").trim();
  if (!raw) return true;
  const createdMs = new Date(raw).getTime();
  if (!Number.isFinite(createdMs)) return true;
  return Date.now() - createdMs > UNPAID_ORDER_EXPIRY_MS;
}

export function parseOrderItemsArray(
  rawItems: unknown,
): Array<Record<string, unknown>> {
  if (Array.isArray(rawItems)) {
    return rawItems as Array<Record<string, unknown>>;
  }
  if (typeof rawItems === "string" && rawItems.trim()) {
    try {
      const parsed = JSON.parse(rawItems);
      return Array.isArray(parsed)
        ? (parsed as Array<Record<string, unknown>>)
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function verifyOrderStockAvailable(
  adminPb: PocketBase,
  orderItems: Array<Record<string, unknown>>,
): Promise<{ ok: true } | { ok: false; message: string }> {
  // تجمیع تعداد درخواستی هر محصول/واریانت برای جلوگیری از خرید بیش از موجودی در یک سفارش
  const requestedCounts = new Map<
    string,
    { productId: string; variantId: string | null; title: string; qty: number }
  >();

  for (const item of orderItems) {
    const productId = String(item?.productId || "").trim();
    if (!productId || !/^[a-zA-Z0-9_-]{5,30}$/.test(productId)) continue;
    const variantId = item?.selectedVariantId
      ? String(item.selectedVariantId).trim()
      : null;
    const qty = Math.max(1, Math.floor(Number(item?.quantity || 1)));
    const key = variantId ? `variant:${variantId}` : `product:${productId}`;
    const prev = requestedCounts.get(key);
    requestedCounts.set(key, {
      productId,
      variantId,
      title: String(item?.productTitle || productId),
      qty: (prev?.qty || 0) + qty,
    });
  }

  const stockChecks = await Promise.all(
    Array.from(requestedCounts.values()).map(async (entry) => {
      if (entry.variantId) {
        const variant = await adminPb
          .collection("product_variants")
          .getOne(entry.variantId, { requestKey: null })
          .catch(() => null);
        if (!variant) {
          return {
            ok: false as const,
            message: `گزینه انتخاب‌شده برای «${entry.title}» دیگر در دسترس نیست.`,
          };
        }
        if (
          variant.stock !== null &&
          variant.stock !== undefined &&
          variant.stock !== ""
        ) {
          const available = Number(variant.stock);
          if (Number.isFinite(available) && available < entry.qty) {
            return {
              ok: false as const,
              message: `موجودی محصول «${entry.title}» کافی نیست یا به پایان رسیده است.`,
            };
          }
        }
      } else {
        const product = await adminPb
          .collection("products")
          .getOne(entry.productId, { requestKey: null })
          .catch(() => null);
        if (!product || product.isactive === false) {
          return {
            ok: false as const,
            message: `محصول «${entry.title}» ناموجود یا غیرفعال شده است.`,
          };
        }
        if (
          product.stock !== null &&
          product.stock !== undefined &&
          product.stock !== ""
        ) {
          const available = Number(product.stock);
          if (Number.isFinite(available) && available < entry.qty) {
            return {
              ok: false as const,
              message: `موجودی محصول «${entry.title}» کافی نیست یا به پایان رسیده است.`,
            };
          }
        }
      }
      return { ok: true as const };
    }),
  );

  const failedCheck = stockChecks.find((c) => !c.ok);
  if (failedCheck) {
    return failedCheck;
  }

  return { ok: true };
}

export type StockDeductionRecord = {
  collection: "products" | "product_variants";
  id: string;
  qty: number;
};

export async function rollbackOrderStock(
  adminPb: PocketBase,
  deducted: StockDeductionRecord[],
): Promise<void> {
  for (const entry of deducted) {
    try {
      await adminPb
        .collection(entry.collection)
        .update(entry.id, { "stock+": entry.qty }, { requestKey: null });
    } catch (err) {
      console.error("Failed to rollback stock for", entry, err);
    }
  }
}

export async function deductOrderStockAtomically(
  adminPb: PocketBase,
  orderItems: Array<Record<string, unknown>>,
): Promise<
  | { ok: true; deducted: StockDeductionRecord[] }
  | { ok: false; message: string }
> {
  const deducted: StockDeductionRecord[] = [];

  try {
    for (const item of orderItems) {
      const productId = String(item?.productId || "").trim();
      if (!productId || !/^[a-zA-Z0-9_-]{5,30}$/.test(productId)) continue;
      const variantId = item?.selectedVariantId
        ? String(item.selectedVariantId).trim()
        : null;
      const qty = Math.max(1, Math.floor(Number(item?.quantity || 1)));
      const title = String(item?.productTitle || productId);

      const targetCollection: "products" | "product_variants" = variantId
        ? "product_variants"
        : "products";
      const targetId = variantId || productId;

      const currentRec = await adminPb
        .collection(targetCollection)
        .getOne(targetId, { requestKey: null })
        .catch(() => null);

      if (!currentRec) {
        await rollbackOrderStock(adminPb, deducted);
        return { ok: false, message: `محصول «${title}» یافت نشد.` };
      }

      if (
        currentRec.stock !== null &&
        currentRec.stock !== undefined &&
        currentRec.stock !== ""
      ) {
        const currentStock = Number(currentRec.stock);
        if (Number.isFinite(currentStock) && currentStock < qty) {
          await rollbackOrderStock(adminPb, deducted);
          return {
            ok: false,
            message: `موجودی محصول «${title}» در حین تکمیل خرید به پایان رسیده است.`,
          };
        }

        // کسر اتمیک موجودی و بررسی عدم منفی شدن در اثر تداخل همزمان
        const updatedRec = await adminPb
          .collection(targetCollection)
          .update(targetId, { "stock-": qty }, { requestKey: null });

        deducted.push({ collection: targetCollection, id: targetId, qty });

        if (Number(updatedRec.stock) < 0) {
          await rollbackOrderStock(adminPb, deducted);
          return {
            ok: false,
            message: `به دلیل سفارش همزمان کاربر دیگر، موجودی «${title}» کافی نیست.`,
          };
        }
      }
    }

    return { ok: true, deducted };
  } catch (err) {
    console.error("Atomic stock deduction failed:", err);
    await rollbackOrderStock(adminPb, deducted);
    return {
      ok: false,
      message: "خطا در به‌روزرسانی موجودی کالا هنگام تایید سفارش.",
    };
  }
}
