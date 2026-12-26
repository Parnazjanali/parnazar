"use client";

import { Check, ShoppingCart } from "lucide-react";
import { type MouseEvent, useEffect, useRef, useState } from "react";

import { toast } from "sonner";

import { useCart } from "@/context/CartContext";

type SelectedVariantInput = {
  id?: string | number | null;
  weight?: number | string | null;
  price?: number | string | null;
  karat?: number | string | null;
  ayar?: number | string | null;
  color?: string | null;
  sku?: string | null;
  stock?: number | string | null;
  [key: string]: unknown;
};

type CartProductInput = {
  id: string;
  name?: string | null;
  title?: string | null;
  description?: string | null;
  short_detail?: string | null;
  summary?: string | null;
  price?: number | string | null;
  weight?: number | string | null;
  karat?: number | string | null;
  ayar?: number | string | null;
  color?: string | null;
  category?: string | null;
  tag?: string | null;
  image?: string | null;
  images?: string[] | string | null;
  collectionId?: string | null;
  collectionName?: string | null;
  variants?: unknown;
  [key: string]: unknown;
};

type AddToCartButtonProps = {
  product: CartProductInput;
  price?: number | string | null;
  selectedVariant?: SelectedVariantInput | null;
  className?: string;
};

function normalizeDigits(value: string): string {
  const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arabicDigits = "٠١٢٣٤٥٦٧٨٩";

  return value
    .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)));
}

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;

  const normalizedValue = normalizeDigits(value)
    .trim()
    .replace(/[,٬،\s]/g, "");

  if (normalizedValue === "") return null;

  const parsedValue = Number(normalizedValue);
  return Number.isFinite(parsedValue) ? parsedValue : null;
}

function getProductName(product: CartProductInput): string {
  const name = typeof product.name === "string" ? product.name.trim() : "";
  const title = typeof product.title === "string" ? product.title.trim() : "";
  return name || title || "محصول بدون نام";
}

function createCartItemId(
  productId: string,
  selectedVariantId: string | null,
  selectedSize?: string | null,
  color?: string | null,
): string {
  const normalizedProductId = String(productId).trim();
  const sizeTag = selectedSize ? `::size::${selectedSize}` : "";
  const colorTag = color ? `::color::${color}` : "";
  return selectedVariantId
    ? `${normalizedProductId}::variant::${selectedVariantId}${sizeTag}${colorTag}`
    : `${normalizedProductId}::base${sizeTag}${colorTag}`;
}

export default function AddToCartButton({
  product,
  price,
  selectedVariant = null,
  className = "",
}: AddToCartButtonProps) {
  const { addItem } = useCart();
  const [isAdded, setIsAdded] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  const productName = getProductName(product);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleAddToCart = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    if (isAdded) return;

    const selectedWeight =
      toFiniteNumber(selectedVariant?.weight) ?? toFiniteNumber(product.weight);

    const selectedPrice =
      toFiniteNumber(price) ??
      toFiniteNumber(selectedVariant?.price) ??
      toFiniteNumber(product.price);

    const selectedKarat =
      toFiniteNumber(selectedVariant?.karat) ??
      toFiniteNumber(selectedVariant?.ayar) ??
      toFiniteNumber(product.karat) ??
      toFiniteNumber(product.ayar) ??
      18;

    const selectedVariantId =
      selectedVariant?.id !== null &&
      selectedVariant?.id !== undefined &&
      String(selectedVariant.id).trim() !== ""
        ? String(selectedVariant.id).trim()
        : null;

    if (
      selectedPrice === null ||
      !Number.isFinite(selectedPrice) ||
      selectedPrice <= 0
    ) {
      toast.error(
        "قیمت محصول معتبر نیست و امکان افزودن به سبد خرید وجود ندارد.",
      );
      return;
    }

    const rawStock = selectedVariant ? selectedVariant.stock : product.stock;
    if (
      rawStock !== null &&
      rawStock !== undefined &&
      rawStock !== "" &&
      Number.isFinite(Number(rawStock)) &&
      Number(rawStock) <= 0
    ) {
      toast.error("این محصول در حال حاضر ناموجود است.");
      return;
    }

    if (selectedWeight === null || selectedWeight <= 0) {
      toast.error("وزن محصول معتبر نیست.");
      return;
    }

    const selectedSize =
      typeof product.selectedSize === "string" && product.selectedSize.trim()
        ? product.selectedSize.trim()
        : null;
    const selectedColor =
      typeof selectedVariant?.color === "string" &&
      selectedVariant.color.trim() !== ""
        ? selectedVariant.color.trim()
        : typeof product.color === "string" && product.color.trim() !== ""
          ? product.color.trim()
          : null;

    const cartItemId = createCartItemId(
      product.id,
      selectedVariantId,
      selectedSize,
      selectedColor,
    );

    const normalizedProduct = {
      ...product,
      id: String(product.id),
      name: productName,
      title: productName,
      price: selectedPrice,
      weight: selectedWeight,
      selectedWeight,
      ...(selectedSize ? { selectedSize } : {}),
      karat: selectedKarat,
      ayar: selectedKarat,
      selectedVariantId,
      selectedWeightType: selectedVariantId ? "variant" : "base",
      color:
        typeof selectedVariant?.color === "string" &&
        selectedVariant.color.trim() !== ""
          ? selectedVariant.color.trim()
          : typeof product.color === "string" && product.color.trim() !== ""
            ? product.color.trim()
            : null,
      collectionId: product.collectionId ?? null,
      collectionName: product.collectionName ?? null,
      image:
        typeof product.image === "string" && product.image.trim() !== ""
          ? product.image
          : null,
      images: product.images ?? null,
      sku:
        (typeof selectedVariant?.sku === "string" &&
          selectedVariant.sku.trim()) ||
        (typeof product.sku === "string" && product.sku.trim()) ||
        "",
      stock: null,
      variants: [],
    };

    addItem({
      id: cartItemId,
      product: normalizedProduct,
      quantity: 1,
    });

    setIsAdded(true);

    toast.success("محصول به سبد خرید اضافه شد", {
      description: `${productName} — ${selectedWeight.toLocaleString("fa-IR")} گرم`,
      duration: 2500,
    });

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setIsAdded(false), 2000);
  };

  return (
    <div
      className={`relative z-10 flex w-full justify-center ${className}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <button
        type="button"
        onClick={handleAddToCart}
        disabled={isAdded}
        className={[
          // پایه: موبایل جمع‌وجور | دسکتاپ (sm به بالا): دقیقاً استایل اولیه
          "inline-flex w-full min-w-0 sm:min-w-[210px] items-center justify-center gap-1.5 sm:gap-2 overflow-hidden sm:overflow-visible",
          "rounded-xl sm:rounded-2xl border px-3 py-2.5 sm:px-5 sm:py-3.5 text-center text-xs sm:text-sm font-black cursor-pointer",
          "transition-all duration-300 ease-out shadow-xs",
          "focus:outline-none focus:ring-4",
          "disabled:cursor-default",
          isAdded
            ? [
                "scale-[1.01] sm:scale-[1.02] border-[#DFB76C] bg-[#6E1226]",
                "text-white shadow-md shadow-[#6E1226]/35",
                "focus:ring-[#6E1226]/25",
              ].join(" ")
            : [
                "border-[#DFB76C] bg-gradient-to-r from-[#DFB76C] via-[#F2CD86] to-[#DFB76C] text-[#1E050A]",
                "shadow-[0_4px_18px_rgba(223,183,108,0.35)] hover:shadow-[0_6px_25px_rgba(223,183,108,0.55)]",
                "hover:-translate-y-0.5 hover:brightness-105",
                "active:translate-y-0 active:scale-[0.98]",
                "focus:ring-[#DFB76C]/40",
              ].join(" "),
        ].join(" ")}
        aria-label={
          isAdded
            ? `${productName} به سبد خرید اضافه شد`
            : `افزودن ${productName} به سبد خرید`
        }
        aria-live="polite"
      >
        <span
          className={[
            "flex shrink-0 items-center justify-center",
            "transition-all duration-300 ease-out",
            isAdded ? "scale-110 rotate-0" : "scale-100 -rotate-6",
          ].join(" ")}
        >
          {isAdded ? (
            <Check className="h-4 w-4 sm:h-[19px] sm:w-[19px] stroke-[3]" />
          ) : (
            <ShoppingCart className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          )}
        </span>

        {/* در موبایل آزاد است تا بیرون نزند، در دسکتاپ همان min-w-[132px] قبلی را دارد */}
        <span className="truncate whitespace-nowrap leading-none sm:min-w-[132px] sm:overflow-visible sm:leading-normal">
          {isAdded ? "به سبد اضافه شد" : "افزودن به سبد خرید"}
        </span>
      </button>
    </div>
  );
}
