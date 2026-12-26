"use client";

import { ArrowRight, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { pb } from "@/lib/pocketbase";

type OrderItem = {
  id?: string;
  productTitle?: string;
  title?: string;
  name?: string;
  weight?: number;
  quantity?: number;
  unitFullPrice?: number;
  unitPayablePrice?: number;
  isInstallment?: boolean;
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
  items?: OrderItem[] | string;
  expand?: {
    address?: {
      province?: string;
      city?: string;
      address?: string;
      fullAddress?: string;
      street?: string;
    };
  };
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

export default function OrderInvoicePage({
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

    async function fetchOrderInvoice() {
      try {
        setLoading(true);
        if (!pb.authStore.isValid) {
          await new Promise((r) => setTimeout(r, 120));
        }
        if (!pb.authStore.isValid) {
          router.replace(`/login?redirect=/account/orders/${id}/invoice`);
          return;
        }

        // اضافه کردن requestKey: null برای جلوگیری از خطای Auto-Cancellation
        const record = await pb.collection("orders").getOne<Order>(id, {
          expand: "address",
          requestKey: null,
        });

        if (!isCancelled) {
          setOrder(record);
        }
      } catch (err: any) {
        // اگر خطا مربوط به لغو شدن بود نیازی به نمایش توست نیست
        if (err?.isAbort) return;
        console.error("خطا در دریافت اطلاعات فاکتور:", err);
        toast.error("یافتن اطلاعات فاکتور با خطا مواجه شد.");
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    if (id) {
      fetchOrderInvoice();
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
            در حال آماده‌سازی فاکتور...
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
          فاکتور مورد نظر یافت نشد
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

  const isInvoiceAllowed =
    order.paymentStatus === "paid" &&
    ["processing", "delivered", "completed"].includes(
      String(order.status || "").toLowerCase(),
    );

  if (!isInvoiceAllowed) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center bg-[#FAF5EE] p-4 text-center"
        dir="rtl"
      >
        <h2 className="text-lg font-black text-[#3B0B14] mb-2">
          فاکتور رسمی هنوز صادر نشده است
        </h2>
        <p className="text-xs text-[#6E3A44] max-w-md mb-5 leading-6">
          فاکتور رسمی تنها پس از پرداخت موفق و تایید نهایی سفارش توسط مدیریت
          قابل مشاهده و چاپ است.
        </p>
        <button
          onClick={() => router.push("/account/orders")}
          className="px-5 py-2.5 rounded-xl bg-[#3B0B14] text-white text-xs font-bold cursor-pointer"
        >
          بازگشت به سفارش‌های من
        </button>
      </div>
    );
  }

  return (
    <main
      dir="rtl"
      className="min-h-screen pb-24 pt-36 lg:pt-42 px-4 sm:px-6 lg:px-8 font-sans bg-[#FAF5EE] text-[#3B0B14]"
    >
      <div className="w-full max-w-3xl mx-auto space-y-6">
        {/* دکمه‌های کنترلی بالای صفحه */}
        <div className="flex items-center justify-between no-print">
          <button
            type="button"
            onClick={() => router.push("/account/orders")}
            className="inline-flex items-center gap-1.5 border-none bg-transparent text-xs font-bold text-[#6E1226] cursor-pointer p-0 transition hover:opacity-75"
          >
            <ArrowRight size={16} />
            بازگشت به سفارش‌ها
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#3B0B14] text-white hover:bg-[#6E1226] text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Printer size={16} />
            چاپ فاکتور
          </button>
        </div>

        {/* برگه اصلی فاکتور */}
        <div className="bg-white border border-[#3B0B14]/15 rounded-3xl p-6 sm:p-10 shadow-xs space-y-8 relative overflow-hidden">
          {/* هدر فاکتور */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-6 border-b border-[#3B0B14]/15 gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#3B0B14] m-0 font-heading">
                پرنا زر
              </h1>
              <p className="text-xs text-[#6E3A44] mt-1 m-0">
                فاکتور رسمی خرید گالری پرنا زر
              </p>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-xs text-[#6E3A44]">شماره سفارش:</div>
              <div className="text-sm font-black text-[#3B0B14] font-mono mt-0.5">
                {order.orderNumber || order.id}
              </div>
            </div>
          </div>

          {/* اطلاعات زمانی و مالی کلی */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-[#FAF5EE] p-4 rounded-2xl border border-[#3B0B14]/10 text-xs">
            <div>
              <span className="block text-[#6E3A44] mb-1">
                تاریخ ثبت سفارش:
              </span>
              <span className="font-bold text-[#3B0B14]">
                {formatDate(order.created)}
              </span>
            </div>
            <div>
              <span className="block text-[#6E3A44] mb-1">وضعیت پرداخت:</span>
              <span
                className={`font-bold ${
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
                  ? "پرداخت شده"
                  : order.paymentStatus === "partial"
                    ? "پرداخت اقساطی"
                    : order.paymentStatus === "unpaid"
                      ? "در انتظار پرداخت"
                      : order.paymentStatus === "cancelled"
                        ? "لغو شده"
                        : "در حال بررسی"}
              </span>
            </div>
            <div>
              <span className="block text-[#6E3A44] mb-1">روش ارسال:</span>
              <span className="font-bold text-[#3B0B14]">
                {order.shippingMethod || "پستی"}
              </span>
            </div>
          </div>

          {/* مشخصات گیرنده */}
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#3B0B14] border-b border-[#3B0B14]/10 pb-2">
              مشخصات تحویل‌گیرنده و نشانی
            </h3>
            <div className="grid sm:grid-cols-2 gap-3 text-xs text-[#6E3A44]">
              <div>
                <strong className="text-[#3B0B14]">نام:</strong>{" "}
                {order.shippingFullName || "—"}
              </div>
              <div>
                <strong className="text-[#3B0B14]">تلفن:</strong>{" "}
                <span dir="ltr">{order.shippingPhone || "—"}</span>
              </div>
              <div>
                <strong className="text-[#3B0B14]">استان و شهر:</strong>{" "}
                {[order.shippingProvince, order.expand?.address?.city]
                  .filter(Boolean)
                  .join(" - ") || "—"}
              </div>
              <div>
                <strong className="text-[#3B0B14]">کد پستی:</strong>{" "}
                <span dir="ltr">{order.shippingPostalCode || "—"}</span>
              </div>
              <div className="sm:col-span-2">
                <strong className="text-[#3B0B14]">آدرس کامل:</strong>{" "}
                {order.expand?.address?.address ||
                  order.expand?.address?.fullAddress ||
                  order.expand?.address?.street ||
                  (order.address && order.address.length > 15
                    ? order.address
                    : "—")}
              </div>
            </div>
          </div>

          {/* جدول اقلام سفارش */}
          {(() => {
            const parsedItems: OrderItem[] = Array.isArray(order.items)
              ? order.items
              : typeof order.items === "string"
                ? (() => {
                    try {
                      const p = JSON.parse(order.items);
                      return Array.isArray(p) ? p : [];
                    } catch {
                      return [];
                    }
                  })()
                : [];

            if (parsedItems.length === 0) return null;

            const isInvoiceAllowed =
              order.paymentStatus === "paid" &&
              ["processing", "delivered", "completed"].includes(
                String(order.status || "").toLowerCase(),
              );

            if (!isInvoiceAllowed) {
              return (
                <div
                  className="min-h-screen flex flex-col items-center justify-center bg-[#FAF5EE] p-4 text-center"
                  dir="rtl"
                >
                  <h2 className="text-lg font-black text-[#3B0B14] mb-2">
                    فاکتور رسمی هنوز صادر نشده است
                  </h2>
                  <p className="text-xs text-[#6E3A44] max-w-md mb-5 leading-6">
                    فاکتور رسمی تنها پس از پرداخت موفق و تایید نهایی سفارش توسط
                    مدیریت قابل مشاهده و چاپ است.
                  </p>
                  <button
                    onClick={() => router.push("/account/orders")}
                    className="px-5 py-2.5 rounded-xl bg-[#3B0B14] text-white text-xs font-bold cursor-pointer"
                  >
                    بازگشت به سفارش‌های من
                  </button>
                </div>
              );
            }

            return (
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-[#3B0B14] border-b border-[#3B0B14]/10 pb-2">
                  اقلام سفارش
                </h3>
                <div className="overflow-x-auto border border-[#3B0B14]/15 rounded-2xl">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#FAF5EE] text-[#3B0B14] border-b border-[#3B0B14]/15">
                      <tr>
                        <th className="p-3 font-bold">شرح کالا</th>
                        <th className="p-3 font-bold">وزن</th>
                        <th className="p-3 font-bold">تعداد</th>
                        <th className="p-3 font-bold">مبلغ کل کالا</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#3B0B14]/10 text-[#6E3A44]">
                      {parsedItems.map((it, idx) => (
                        <tr key={idx}>
                          <td className="p-3 font-bold text-[#3B0B14]">
                            {it.productTitle ||
                              it.title ||
                              it.name ||
                              "محصول پرنا زر"}
                            {it.isInstallment ? " (اقساطی)" : ""}
                          </td>
                          <td className="p-3 font-mono">
                            {Number(it.weight) > 0
                              ? `${Number(it.weight).toFixed(2)} گرم`
                              : "—"}
                          </td>
                          <td className="p-3 font-mono">
                            {Math.max(1, Number(it.quantity) || 1)}
                          </td>
                          <td className="p-3 font-mono font-bold text-[#3B0B14]">
                            {formatPrice(
                              (Number(
                                it.unitFullPrice ?? it.unitPayablePrice,
                              ) || 0) * Math.max(1, Number(it.quantity) || 1),
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* جمع کل فاکتور */}
          <div className="pt-6 border-t border-[#3B0B14]/15 flex items-center justify-between">
            <span className="text-sm font-bold text-[#6E3A44]">
              مبلغ قابل پرداخت:
            </span>
            <span className="text-lg sm:text-xl font-black text-[#6E1226]">
              {formatPrice(order.totalAmount)}
            </span>
          </div>

          {/* فوتر فاکتور */}
          <div className="text-center pt-8 border-t border-[#3B0B14]/10 text-[11px] text-[#6E3A44]">
            از خرید شما از گالری طلا پرنا زر کمال تشکر را داریم. مثل زر بدرخش ✨
          </div>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: white !important;
          }
        }
      `}</style>
    </main>
  );
}
