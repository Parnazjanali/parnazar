"use client";

import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Package,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { resolveOrderInstallmentWeights } from "@/lib/installment-utils";
import { pb } from "@/lib/pocketbase";

type OrderItem = {
  id?: string;
  productTitle: string;
  weight?: number;
  goldPricePerGram?: number;
  totalPrice?: number;
  price?: number;
  unitPrice?: number;
  finalPrice?: number;
  quantity?: number;
  isInstallment?: boolean;
  installmentNumber?: number;
  installmentTotalCount?: number;
};

type Order = {
  id: string;
  user: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalAmount: number;
  shippingFullName: string;
  shippingProvince: string;
  shippingPhone: string;
  shippingPostalCode: string;
  shippingMethod: string;
  shippingCost: string;
  address: string;
  items?: OrderItem[] | Record<string, any> | string;
  created: string;
  updated: string;
};

function formatPrice(value: number | string | undefined) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "۰ تومان";
  return `${new Intl.NumberFormat("fa-IR").format(number)} تومان`;
}

function formatDate(date: string) {
  if (!date) return "-";
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return date;

  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsedDate);
}

/**
 * تبدیل امن فیلد اقلام از هر ساختاری (آرایه، جیسون رشته‌ای یا آبجکت) به آرایه استاندارد
 */
function normalizeOrderItems(rawItems: any): OrderItem[] {
  if (!rawItems) return [];
  if (Array.isArray(rawItems)) return rawItems;
  if (typeof rawItems === "string") {
    try {
      const parsed = JSON.parse(rawItems);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [];
    }
  }
  if (typeof rawItems === "object") {
    return [rawItems];
  }
  return [];
}

/**
 * استخراج دقیق مبلغ پرداختی هر قلم جهت جلوگیری از مغایرت قیمت خام با کل فاکتور
 */
function getItemPaidAmount(
  item: OrderItem,
  order: Order,
  itemsList: OrderItem[],
): number {
  const orderTotal = Number(order.totalAmount) || 0;

  if (itemsList.length <= 1 && orderTotal > 0) {
    return orderTotal;
  }

  if (typeof item.finalPrice === "number" && item.finalPrice > 0) {
    return item.finalPrice * (Number(item.quantity) || 1);
  }

  const rawSum = itemsList.reduce(
    (sum, it) => sum + (Number(it.totalPrice ?? it.price) || 0),
    0,
  );
  const currentItemPrice = Number(item.totalPrice ?? item.price) || 0;

  if (rawSum > 0 && orderTotal > 0 && Math.abs(rawSum - orderTotal) > 1000) {
    return Math.round((currentItemPrice / rawSum) * orderTotal);
  }

  return currentItemPrice || orderTotal;
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const { id } = use(params);

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isCancelled = false;

    async function fetchOrderDetails() {
      try {
        // کمی تأمل برای هیدراته شدن کامل توکن در کلاینت
        if (!pb.authStore.isValid) {
          await new Promise((r) => setTimeout(r, 100));
        }

        if (!pb.authStore.isValid) {
          router.replace(`/login?redirect=/account/orders/${id}`);
          return;
        }

        const record = await pb.collection("orders").getOne<Order>(id, {
          expand: "address",
          requestKey: null,
        });

        if (!isCancelled) {
          setOrder(record);
        }
      } catch (err: any) {
        if (err?.isAbort) return;
        console.error("خطا در دریافت جزئیات سفارش:", err);
        toast.error("دریافت اطلاعات سفارش با خطا مواجه شد.");
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    if (id) {
      fetchOrderDetails();
    }

    return () => {
      isCancelled = true;
    };
  }, [id, router]);

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-[#FAF5EE]"
        dir="rtl"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#3B0B14]/20 border-t-[#3B0B14]" />
          <p className="text-sm font-bold text-[#3B0B14]">
            در حال بارگذاری جزئیات سفارش...
          </p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center bg-[#FAF5EE] p-4"
        dir="rtl"
      >
        <h2 className="text-lg font-bold text-[#3B0B14] mb-2">
          سفارش مورد نظر یافت نشد
        </h2>
        <button
          onClick={() => router.push("/account/orders")}
          className="px-5 py-2.5 rounded-xl bg-[#3B0B14] text-white text-xs font-bold cursor-pointer"
        >
          بازگشت به سفارش‌ها
        </button>
      </div>
    );
  }

  const itemsList = normalizeOrderItems(order.items);

  return (
    <main
      dir="rtl"
      className="min-h-screen pb-24 pt-36 lg:pt-42 px-4 sm:px-6 lg:px-8 font-sans bg-[#FAF5EE] text-[#3B0B14]"
    >
      <div className="w-full max-w-4xl mx-auto space-y-6">
        {/* هدر و دکمه بازگشت */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <button
              type="button"
              onClick={() => router.push("/account/orders")}
              className="inline-flex items-center gap-1.5 border-none bg-transparent text-xs font-bold text-[#6E1226] cursor-pointer p-0 mb-3 transition hover:opacity-75"
            >
              <ArrowRight size={16} />
              بازگشت به سفارش‌های من
            </button>
            <h1 className="text-2xl font-black text-[#3B0B14] m-0">
              جزئیات سفارش #{order.orderNumber || order.id}
            </h1>
          </div>

          {order.paymentStatus === "paid" && (
            <button
              type="button"
              onClick={() => router.push(`/account/orders/${order.id}/invoice`)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3B0B14] text-white hover:bg-[#6E1226] text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <FileText size={16} />
              <span>مشاهده و چاپ فاکتور رسمی</span>
            </button>
          )}
        </div>

        {/* کارت‌های خلاصه وضعیت */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-[#3B0B14]/15 shadow-xs">
            <span className="text-xs text-[#6E3A44] block mb-1">
              تاریخ ثبت سفارش:
            </span>
            <strong className="text-xs sm:text-sm text-[#3B0B14] font-bold">
              {formatDate(order.created)}
            </strong>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-[#3B0B14]/15 shadow-xs">
            <span className="text-xs text-[#6E3A44] block mb-1">
              مبلغ کل پرداخت‌شده:
            </span>
            <strong className="text-xs sm:text-sm text-[#6E1226] font-black">
              {formatPrice(order.totalAmount)}
            </strong>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-[#3B0B14]/15 shadow-xs">
            <span className="text-xs text-[#6E3A44] block mb-1">
              وضعیت پرداخت:
            </span>
            <strong
              className={`text-xs sm:text-sm font-bold ${
                order.paymentStatus === "paid"
                  ? "text-emerald-700"
                  : order.paymentStatus === "partial"
                    ? "text-amber-700"
                    : order.paymentStatus === "cancelled"
                      ? "text-rose-700"
                      : "text-zinc-600"
              }`}
            >
              {order.paymentStatus === "paid"
                ? "پرداخت شده موفق"
                : order.paymentStatus === "partial"
                  ? "پرداخت اقساطی"
                  : order.paymentStatus === "cancelled" ||
                      (order.paymentStatus === "unpaid" &&
                        Date.now() - new Date(order.created).getTime() >
                          15 * 60 * 1000)
                    ? "لغو شده"
                    : order.paymentStatus === "unpaid"
                      ? "در انتظار پرداخت"
                      : "در حال بررسی"}
            </strong>
          </div>
        </div>

        {/* جدول اقلام سفارش */}
        <div className="bg-white border border-[#3B0B14]/15 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4">
          <h2 className="text-base font-extrabold text-[#3B0B14] flex items-center gap-2 border-b border-[#3B0B14]/10 pb-3">
            <Package size={20} className="text-[#6E1226]" />
            <span>اقلام خریداری‌شده و جزئیات پرداخت</span>
          </h2>

          {itemsList.length > 0 ? (
            <div className="overflow-x-auto border border-[#3B0B14]/15 rounded-2xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#FAF5EE] border-b border-[#3B0B14]/15 text-[#3B0B14]">
                  <tr>
                    <th className="p-3.5 font-bold">نام کار ساخت (محصول)</th>
                    <th className="p-3.5 font-bold">نوع خرید (نقدی / قسطی)</th>
                    <th className="p-3.5 font-bold">نرخ پایه زمان ثبت</th>
                    <th className="p-3.5 font-bold">مبلغ پرداختی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3B0B14]/10 text-[#6E3A44]">
                  {itemsList.map((item, idx) => {
                    const isInstallment = item.isInstallment === true;
                    const itemAmount = getItemPaidAmount(
                      item,
                      order,
                      itemsList,
                    );
                    const { totalWeight, shareWeight } =
                      resolveOrderInstallmentWeights(item);

                    return (
                      <tr
                        key={idx}
                        className="hover:bg-[#FAF5EE]/50 transition"
                      >
                        <td className="p-3.5 font-bold text-[#3B0B14]">
                          <div>{item.productTitle || "گالری طلا پرنا زر"}</div>
                          {totalWeight > 0 ? (
                            <span className="text-[11px] text-[#6E3A44] font-normal">
                              {isInstallment
                                ? `وزن کل اثر: ${totalWeight.toFixed(2)} گرم (سهم این قسط: ${shareWeight.toFixed(2)} گرم)`
                                : `وزن: ${totalWeight.toFixed(2)} گرم`}
                            </span>
                          ) : null}
                        </td>

                        <td className="p-3.5">
                          {isInstallment ? (
                            <div className="flex flex-col gap-1 items-start">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/60 font-bold text-[11px]">
                                <Clock size={13} />
                                قسطی{" "}
                                {item.installmentNumber
                                  ? `(قسط ${item.installmentNumber} از ${item.installmentTotalCount || "۳"})`
                                  : ""}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  router.push(
                                    `/account/orders/${order.id}/installments`,
                                  )
                                }
                                className="text-[10px] text-[#6E1226] font-bold hover:underline cursor-pointer"
                              >
                                مشاهده جدول و پرداخت اقساط ←
                              </button>
                            </div>
                          ) : order.paymentStatus === "cancelled" ||
                            (order.paymentStatus === "unpaid" &&
                              Date.now() - new Date(order.created).getTime() >
                                15 * 60 * 1000) ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200/80 font-bold text-[11px]">
                              لغو شده
                            </span>
                          ) : order.paymentStatus === "unpaid" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200/80 font-bold text-[11px]">
                              در انتظار پرداخت
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-bold text-[11px]">
                              <CheckCircle2 size={13} />
                              نقدی (کامل)
                            </span>
                          )}
                        </td>

                        <td className="p-3.5 font-mono font-medium">
                          {item.goldPricePerGram
                            ? formatPrice(item.goldPricePerGram)
                            : "ثبت سیستمی"}
                        </td>

                        <td className="p-3.5 font-black text-[#6E1226] font-mono">
                          {formatPrice(itemAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-[#6E3A44] italic py-4">
              هیچ اقلامی برای این سفارش ثبت نشده است.
            </p>
          )}
        </div>

        {/* مشخصات نشانی و ارسال */}
        <div className="bg-white border border-[#3B0B14]/15 rounded-3xl p-6 sm:p-8 shadow-xs space-y-4">
          <h2 className="text-base font-extrabold text-[#3B0B14] flex items-center gap-2 border-b border-[#3B0B14]/10 pb-3">
            <MapPin size={20} className="text-[#6E1226]" />
            <span>اطلاعات ارسال و نشانی تحویل</span>
          </h2>

          <div className="grid sm:grid-cols-2 gap-4 text-xs text-[#6E3A44]">
            <div>
              <strong className="text-[#3B0B14]">تحویل‌گیرنده:</strong>{" "}
              {order.shippingFullName || "—"}
            </div>
            <div>
              <strong className="text-[#3B0B14]">شماره تماس:</strong>{" "}
              <span dir="ltr">{order.shippingPhone || "—"}</span>
            </div>
            <div>
              <strong className="text-[#3B0B14]">استان و شهر:</strong>{" "}
              {[
                order.shippingProvince,
                (
                  order as unknown as {
                    expand?: { address?: { city?: string } };
                  }
                ).expand?.address?.city,
              ]
                .filter(Boolean)
                .join(" - ") || "—"}
            </div>
            <div>
              <strong className="text-[#3B0B14]">کد پستی:</strong>{" "}
              <span dir="ltr">{order.shippingPostalCode || "—"}</span>
            </div>
            <div className="sm:col-span-2">
              <strong className="text-[#3B0B14]">آدرس پستی کامل:</strong>{" "}
              {(
                order as unknown as {
                  expand?: {
                    address?: {
                      address?: string;
                      fullAddress?: string;
                      street?: string;
                    };
                  };
                }
              ).expand?.address?.address ||
                (
                  order as unknown as {
                    expand?: { address?: { fullAddress?: string } };
                  }
                ).expand?.address?.fullAddress ||
                (
                  order as unknown as {
                    expand?: { address?: { street?: string } };
                  }
                ).expand?.address?.street ||
                (order.address && order.address.length > 15
                  ? order.address
                  : "—")}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
