"use client";

import {
  ArrowRight,
  Award,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/context/CartContext";
import { roundPrice } from "@/lib/format";
import { pb } from "@/lib/pocketbase";
import { isSilverProduct } from "@/lib/products";

const SHAPARAK_MAX_SINGLE_TX_TOMAN = 100_000_000; // سقف ۱۰۰ میلیون تومان تراکنش شاپرک

const checkoutSteps = [
  { id: 1, title: "بررسی سبد خرید", icon: ShoppingBag },
  { id: 2, title: "اطلاعات ارسال", icon: MapPin },
  { id: 3, title: "نحوه پرداخت", icon: CreditCard },
  { id: 4, title: "پایان خرید", icon: PackageCheck },
];

type ShippingInfo = {
  id?: string;
  fullName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  address: string;
};

type CartItem = {
  id?: string;
  productTitle: string;
  quantity?: number;
  selectedSize?: string;
  metal?: "gold" | "silver";
  weight?: number;
  totalWeight?: number;
  installmentWeight?: number;
  colour?: string;
  goldPricePerGram: number;
  totalPrice: number;
  isInstallment?: boolean;
  installmentNumber?: number;
  installmentTotalCount?: number;
};

export default function PaymentPage() {
  const router = useRouter();
  const { items: cartContextItems, totalPrice: cartContextTotal } = useCart();

  const [paymentMethod, setPaymentMethod] = useState<"zarinpal">("zarinpal");
  const [shippingInfo, setShippingInfo] = useState<ShippingInfo | null>(null);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [cartTotal, setCartTotal] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<{
    id: string;
    orderNumber: string;
  } | null>(null);
  const [gatewayError, setGatewayError] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [discountApplied, setDiscountApplied] = useState(false);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [_discountRecordId, setDiscountRecordId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    try {
      // ۱. بارگذاری اطلاعات ارسال
      const possibleKeys = [
        "checkout_selected_shipping_info",
        "checkout_shipping_information",
        `checkout_shipping_information_${pb.authStore.record?.id}`,
      ];

      let foundInfo: ShippingInfo | null = null;
      for (const key of possibleKeys) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw) as ShippingInfo;
          if (parsed?.fullName && parsed.address) {
            foundInfo = parsed;
            break;
          }
        }
      }

      if (foundInfo) {
        setShippingInfo(foundInfo);
      } else {
        toast.info("لطفاً ابتدا نشانی ارسال سفارش را تکمیل کنید.");
        router.replace("/checkout/shipping");
        return;
      }

      // ۲. نگاشت دقیق و صحیح قیمت‌ها از CartContext
      if (cartContextItems && cartContextItems.length > 0) {
        const formattedItems: CartItem[] = cartContextItems.map(
          (cartItem: any) => {
            const prod = cartItem.product || {};
            const quantity = Math.max(1, Number(cartItem.quantity) || 1);

            // قیمت هر گرم طلای زنده ثبت‌شده روی محصول
            const goldPrice = Number(
              prod.goldPricePerGram ||
                prod.goldPrice ||
                prod.currentGoldPrice ||
                0,
            );

            // قیمت نهایی هر آیتم شامل اجرت، سود و مالیات (نه فقط قیمت طلای خام!)
            const unitFinalPrice = Number(cartItem.price ?? prod.price ?? 0);
            const itemTotal = roundPrice(unitFinalPrice * quantity);

            const isSilver = isSilverProduct(prod);
            // بررسی خرید اقساطی (طلا یا ۳ قسطه اختصاصی نقره)
            const isInstallment = Boolean(
              prod.isInstallment || cartItem.isInstallment,
            );
            const installmentNumber =
              prod.installmentNumber ||
              cartItem.installmentNumber ||
              (isInstallment ? 1 : undefined);
            const installmentTotalCount = isInstallment ? 3 : undefined;
            const rawW = Number(prod.weight) || 0;
            const totalW =
              Number(prod.totalWeight) || (isInstallment ? rawW * 3 : rawW);
            const installmentW =
              Number(prod.installmentWeight) ||
              (isInstallment ? rawW : totalW / 3);

            const roundedTotalWeight = Math.round(totalW * 100) / 100;
            const roundedInstallmentWeight =
              Math.round(installmentW * 100) / 100;

            return {
              productTitle:
                prod.name ||
                prod.title ||
                (isSilver ? "محصول نقره پرنا زر" : "گالری طلا پرنا زر"),
              metal: isSilver ? "silver" : "gold",
              weight: isInstallment
                ? roundedInstallmentWeight
                : roundedTotalWeight,
              totalWeight: roundedTotalWeight,
              installmentWeight: isInstallment
                ? roundedInstallmentWeight
                : undefined,
              colour: prod.colour || prod.color || (isSilver ? "سفید" : "زرد"),
              goldPricePerGram: goldPrice,
              totalPrice: itemTotal, // مبلغ پرداختی کامل و همخوان با درگاه
              isInstallment,
              installmentNumber,
              installmentTotalCount,
            };
          },
        );

        setCartItems(formattedItems);

        // جمع کل مبلغ سبد
        const calculatedTotal = formattedItems.reduce(
          (acc, curr) => acc + curr.totalPrice,
          0,
        );
        setCartTotal(
          cartContextTotal > 0 ? roundPrice(cartContextTotal) : calculatedTotal,
        );
      }
    } catch (e) {
      console.error("Failed to load checkout details:", e);
    }
  }, [cartContextItems, cartContextTotal, router.replace]);

  const INSURED_SHIPPING_FEE = 120000;
  const discountedSubtotal = Math.round(
    discountApplied
      ? roundPrice(cartTotal * (1 - discountPercent / 100))
      : cartTotal,
  );
  const finalAmount = discountedSubtotal + INSURED_SHIPPING_FEE;
  const exceedsShaparakCap = finalAmount > SHAPARAK_MAX_SINGLE_TX_TOMAN;

  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) {
      toast.error("لطفاً کد تخفیف را وارد کنید.");
      return;
    }

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (pb.authStore.token) {
        headers.Authorization = `Bearer ${pb.authStore.token}`;
      }

      const res = await fetch("/api/discounts/validate", {
        method: "POST",
        headers,
        body: JSON.stringify({ code: discountCode.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        const percent = Number(data.discountPercent) || 0;
        setDiscountPercent(percent);
        setDiscountRecordId(null);
        setDiscountApplied(true);
        toast.success(`کد تخفیف ${percent} درصدی با موفقیت اعمال شد.`);
      } else {
        setDiscountApplied(false);
        setDiscountPercent(0);
        toast.error(data.message || "کد تخفیف معتبر نیست یا منقضی شده است.");
      }
    } catch (error) {
      console.error("Discount check error:", error);
      toast.error("بررسی کد تخفیف با خطا مواجه شد.");
    }
  };

  const handlePayment = async () => {
    if (!pb.authStore.isValid || !pb.authStore.model) {
      toast.error("جلسه کاربری شما منقضی شده است. لطفاً دوباره وارد شوید.");
      router.replace("/login");
      return;
    }

    if (!shippingInfo) {
      toast.error("اطلاعات ارسال یافت نشد.");
      return;
    }

    if (!cartContextItems || cartContextItems.length === 0) {
      toast.error("سبد خرید شما خالی است.");
      return;
    }

    setIsProcessing(true);
    setGatewayError("");

    try {
      const authHeaders: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (pb.authStore.token) {
        authHeaders.Authorization = `Bearer ${pb.authStore.token}`;
      }

      let activeOrder = pendingOrder;

      if (!activeOrder) {
        const serverItemsPayload = cartContextItems.map((cartItem: any) => {
          const isInst = Boolean(
            cartItem?.product?.isInstallment || cartItem?.isInstallment,
          );
          return {
            productId: String(cartItem?.product?.id || ""),
            selectedVariantId: cartItem?.product?.selectedVariantId || null,
            quantity: Math.max(1, Number(cartItem?.quantity) || 1),
            isInstallment: isInst,
            installmentCount: isInst ? 3 : undefined,
          };
        });

        // ۱. ثبت سفارش و محاسبه قطعی مبالغ در سمت سرور
        const createRes = await fetch("/api/orders/create", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            items: serverItemsPayload,
            shippingInfo,
            discountCode: discountApplied ? discountCode.trim() : "",
          }),
        });

        const createData = await createRes.json().catch(() => ({}));
        if (!createRes.ok || !createData?.success || !createData?.order?.id) {
          throw new Error(createData?.message || "خطا در ثبت سفارش سمت سرور.");
        }

        activeOrder = {
          id: String(createData.order.id),
          orderNumber: String(
            createData.order.orderNumber || createData.order.id,
          ),
        };
        setPendingOrder(activeOrder);
      }

      if (paymentMethod === "zarinpal") {
        const response = await fetch("/api/payment/zarinpal", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            orderId: activeOrder.id,
          }),
        });

        const data = await response.json().catch(() => ({}));

        if (response.ok && data?.data?.code === 100 && data?.paymentUrl) {
          window.location.href = data.paymentUrl;
          return;
        }

        // اگر سفارش منقضی یا به دلیل خطای درگاه لغو شده بود، برای تلاش بعدی سفارش جدید بساز
        if (
          response.status === 409 ||
          response.status === 410 ||
          data?.orderCancelled ||
          data?.gatewayUnavailable
        ) {
          setPendingOrder(null);
        }

        const gwMsg =
          data?.errors?.message ||
          "اتصال به درگاه پرداخت برقرار نشد. لطفاً درگاه دیگری انتخاب کنید.";
        setGatewayError(gwMsg);
        toast.warning(gwMsg, { duration: 6000 });
        setIsProcessing(false);
        return;
      } else {
        toast.info("سفارش شما با وضعیت در انتظار پرداخت ثبت شد.");
        setIsProcessing(false);
        router.push(`/account/orders`);
      }
    } catch (error: unknown) {
      console.error("Payment initiation error details:", error);
      const serverMsg =
        error instanceof Error ? error.message : "خطا در ارتباط با سرور.";

      setGatewayError(serverMsg);
      toast.error(serverMsg);
      setIsProcessing(false);
    }
  };

  return (
    <main
      dir="rtl"
      className="min-h-screen pb-24 pt-36 lg:pt-42 font-sans bg-[#FAF5EE] text-[#3B0B14]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* مراحل خرید */}
        <section
          className="mb-8 overflow-hidden rounded-3xl border border-[#3B0B14]/15 p-4 sm:p-6 shadow-xs bg-white"
          aria-label="مراحل فرآیند خرید"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-extrabold sm:text-lg text-[#3B0B14]">
                تکمیل فرآیند خرید
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#6E3A44]">
                مرحله سوم: درگاه و شیوه پرداخت سفارش در پرنا زر.
              </p>
            </div>

            <span className="rounded-full px-3 py-1 text-xs font-bold border bg-[#FAF5EE] text-[#3B0B14] border-[#3B0B14]/20">
              مرحله ۳ از ۴
            </span>
          </div>

          <div className="relative">
            <div className="absolute right-[12%] left-[12%] top-5 hidden h-0.5 sm:block bg-[#3B0B14]/15" />
            <div className="relative grid grid-cols-4 gap-2">
              {checkoutSteps.map((step) => {
                const Icon = step.icon;
                const isCompleted = step.id < 3;
                const isActive = step.id === 3;

                return (
                  <div
                    key={step.id}
                    className="flex min-w-0 flex-col items-center text-center"
                  >
                    <div
                      className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 sm:h-11 sm:w-11 transition-all ${
                        isCompleted || isActive
                          ? "bg-[#3B0B14] border-[#3B0B14] text-white shadow-md"
                          : "bg-white border-[#3B0B14]/20 text-[#6E3A44]"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <Icon size={17} />
                      )}
                    </div>
                    <span
                      className={`mt-2 max-w-20 text-[10px] leading-4 font-bold sm:max-w-none sm:text-xs ${
                        isActive ? "text-[#3B0B14]" : "text-[#6E3A44]"
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <section className="rounded-3xl border border-[#3B0B14]/15 bg-white p-5 sm:p-7 lg:col-span-2 shadow-xs space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FAF5EE] border border-[#3B0B14]/15 text-[#3B0B14]">
                <CreditCard size={21} />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[#3B0B14]">
                  انتخاب درگاه پرداخت الکترونیک
                </h2>
                <p className="mt-1 text-xs text-[#6E3A44]">
                  درگاه امن بانکی پرنا زر.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <label
                onClick={() => setPaymentMethod("zarinpal")}
                className="relative flex cursor-pointer items-center justify-between rounded-2xl border border-[#3B0B14] bg-[#FAF5EE] ring-1 ring-[#3B0B14] p-4 sm:p-5 transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#3B0B14] bg-[#3B0B14] transition-all">
                    <div className="h-2 w-2 rounded-full bg-white" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm sm:text-base text-[#3B0B14]">
                        درگاه پرداخت آنلاین زرین‌پال
                      </span>
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                        رسمی و مستقیم
                      </span>
                    </div>
                    <span className="text-xs text-[#6E3A44] mt-1">
                      پرداخت امن اینترنتی با کلیه کارت‌های بانکی عضو شبکه شتاب
                    </span>
                  </div>
                </div>
                <Award className="h-6 w-6 text-[#6E1226] shrink-0" />
              </label>
            </div>

            {/* بخش کد تخفیف */}
            {exceedsShaparakCap && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 text-amber-950 space-y-2">
                <p className="text-xs sm:text-sm font-extrabold">
                  ⚠️ هشدار سقف تراکنش بانکی شاپرک (۱۰۰ میلیون تومان)
                </p>
                <p className="text-xs leading-6 text-amber-900">
                  مبلغ فعلی قابل پرداخت (
                  {new Intl.NumberFormat("fa-IR").format(finalAmount)} تومان) از
                  سقف مجاز هر تراکنش اینترنتی شاپرک (۱۰۰٬۰۰۰٬۰۰۰ تومان) بیشتر
                  است و ممکن است درگاه بانکی آن را رد کند. لطفاً با پشتیبانی
                  گالری جهت هماهنگی پرداخت تماس بگیرید.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#3B0B14]">
                <Tag size={16} className="text-[#6E1226]" />
                <span>کد تخفیف یا کارت هدیه دارید؟</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={discountCode}
                  onChange={(e) => setDiscountCode(e.target.value)}
                  placeholder="مثلاً SARV10"
                  disabled={discountApplied}
                  className="flex-1 rounded-xl border border-[#3B0B14]/15 bg-white px-3.5 py-2.5 text-xs sm:text-sm outline-none focus:border-[#6E1226] font-medium"
                />
                <button
                  type="button"
                  onClick={handleApplyDiscount}
                  disabled={discountApplied}
                  className="rounded-xl bg-[#3B0B14] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#6E1226] cursor-pointer disabled:opacity-50"
                >
                  {discountApplied ? "اعمال شد" : "اعمال کد"}
                </button>
              </div>
              {discountApplied && (
                <p className="text-[11px] text-emerald-600 font-bold">
                  ✓ تخفیف {discountPercent} درصدی روی فاکتور شما اعمال گردید.
                </p>
              )}
            </div>

            {gatewayError && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs leading-6 text-rose-800 space-y-2">
                <div className="font-black">
                  اتصال به درگاه پرداخت برقرار نشد
                </div>
                <p>{gatewayError}</p>
                {pendingOrder && (
                  <p className="font-bold text-[#3B0B14]">
                    سفارش شما با شماره{" "}
                    <span className="font-mono">
                      {pendingOrder.orderNumber}
                    </span>{" "}
                    در وضعیت «در انتظار پرداخت» ثبت شده و اقلام سبد خریدتان
                    همچنان محفوظ است.
                  </p>
                )}
              </div>
            )}

            {/* دکمه‌های ناوبری پایین صفحه */}
            <div className="flex flex-col-reverse gap-3 border-t border-[#3B0B14]/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <Link
                href="/checkout/shipping"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#3B0B14]/15 bg-[#FAF5EE] px-5 py-3 text-xs font-bold text-[#3B0B14] transition hover:bg-[#3B0B14]/5"
              >
                <ArrowRight size={16} />
                بازگشت به نشانی ارسال
              </Link>

              <button
                type="button"
                onClick={handlePayment}
                disabled={isProcessing}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3B0B14] px-7 py-3 text-xs font-bold text-white transition hover:bg-[#6E1226] disabled:opacity-50 cursor-pointer shadow-md"
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    در حال اتصال به درگاه...
                  </>
                ) : (
                  <>
                    <Lock size={16} />
                    پرداخت نهایی و ثبت سفارش (
                    {new Intl.NumberFormat("fa-IR").format(finalAmount)} تومان)
                  </>
                )}
              </button>
            </div>
          </section>

          <aside className="space-y-4">
            {cartItems.length > 0 && (
              <section className="rounded-3xl border border-[#3B0B14]/15 p-5 shadow-xs bg-white">
                <h3 className="font-extrabold text-sm mb-3 pb-2 border-b border-[#3B0B14]/10 text-[#3B0B14]">
                  خلاصه اقلام سفارش
                </h3>
                <div className="space-y-3 text-xs">
                  {cartItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 pb-2 border-b border-[#3B0B14]/5 last:border-none last:pb-0"
                    >
                      <div className="space-y-1">
                        <p className="font-bold text-[#3B0B14] leading-5">
                          {item.productTitle}
                          {Number(item.quantity) > 0 && (
                            <span className="mr-1.5 text-[11px] font-black text-[#6E1226]">
                              × {new Intl.NumberFormat("fa-IR").format(Number(item.quantity))}
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.metal === "silver"
                                ? "bg-slate-100 text-slate-700"
                                : "bg-[#FAF5EE] text-[#6E1226]"
                            }`}
                          >
                            {item.metal === "silver" ? "نقره ۹۲۵" : "طلای ۱۸ عیار"}
                          </span>
                          {(item as any).selectedSize && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF5EE] text-[#3B0B14]">
                              سایز/طول: {(item as any).selectedSize}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#3B0B14] shrink-0">
                        {new Intl.NumberFormat("fa-IR").format(item.totalPrice)}{" "}
                        ت
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2 border-t border-[#3B0B14]/10 text-[#6E3A44]">
                    <span>ارسال پیشتاز (همراه با بیمه)</span>
                    <span className="font-mono font-bold text-[#3B0B14]">
                      {new Intl.NumberFormat("fa-IR").format(INSURED_SHIPPING_FEE)}{" "}
                      ت
                    </span>
                  </div>
                </div>
              </section>
            )}

            {shippingInfo && (
              <section className="rounded-3xl border border-[#3B0B14]/15 p-5 shadow-xs bg-white">
                <h3 className="font-extrabold text-sm mb-3 pb-2 border-b border-[#3B0B14]/10 text-[#3B0B14]">
                  خلاصه نشانی تحویل
                </h3>
                <div className="text-xs space-y-2 text-[#6E3A44]">
                  <p>
                    <strong className="text-[#3B0B14]">تحویل‌گیرنده:</strong>{" "}
                    {shippingInfo.fullName}
                  </p>
                  <p>
                    <strong className="text-[#3B0B14]">شماره تماس:</strong>{" "}
                    {shippingInfo.phone}
                  </p>
                  <p className="leading-5">
                    <strong className="text-[#3B0B14]">مقصد:</strong>{" "}
                    {shippingInfo.province}، {shippingInfo.city}،{" "}
                    {shippingInfo.address}
                  </p>
                  <p>
                    <strong className="text-[#3B0B14]">کد پستی:</strong>{" "}
                    {shippingInfo.postalCode}
                  </p>
                  {(shippingInfo as any).nationalId && (
                    <p>
                      <strong className="text-[#3B0B14]">کد ملی:</strong>{" "}
                      {(shippingInfo as any).nationalId}
                    </p>
                  )}
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-[#3B0B14]/15 p-5 shadow-xs bg-white">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FAF5EE] border border-[#3B0B14]/15 text-[#6E1226]">
                  <ShieldCheck size={19} />
                </div>
                <div>
                  <h2 className="font-extrabold text-sm text-[#3B0B14]">
                    ضمانت اصالت، بازگشت و شفافیت قانونی
                  </h2>
                  <p className="mt-2 text-xs leading-6 text-[#6E3A44]">
                    تمامی سفارش‌های گالری پرنا زر همراه با فاکتور رسمی معتبر و
                    ارسال بیمه‌شده ارسال می‌گردند. مبلغ پرداختی تنها پس از تایید
                    نهایی درگاه بانکی ثبت و پردازش می‌شود.
                  </p>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
      {gatewayError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl border border-amber-300 bg-white p-6 shadow-2xl space-y-4 text-right">
            <h3 className="text-base font-black text-amber-800">
              ⚠️ خطا در اتصال به درگاه پرداخت
            </h3>
            <p className="text-xs leading-6 text-[#3B0B14] font-medium">
              {gatewayError}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGatewayError("")}
                className="flex-1 rounded-xl bg-[#3B0B14] hover:bg-[#6E1226] text-white py-2.5 px-4 text-xs font-black transition cursor-pointer"
              >
                متوجه شدم
              </button>
              <a
                href="https://wa.me/989383080950"
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-xl border border-emerald-600/30 bg-emerald-50 text-emerald-800 py-2.5 px-4 text-xs font-bold hover:bg-emerald-100 transition text-center"
              >
                تماس با پشتیبانی واتساپ
              </a>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
