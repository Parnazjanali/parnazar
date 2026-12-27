"use client";

import { ChevronLeft, Home } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "داشبورد",
  products: "محصولات",
  new: "ثبت جدید",
  edit: "ویرایش",
  orders: "سفارش‌ها",
  invoices: "فاکتورها",
  collections: "کالکشن‌ها",
  blog: "مجله و مقالات",
  users: "کاربران",
  "gold-rate": "نرخ لحظه‌ای",
  "payment-gateways": "درگاه پرداخت",
  reports: "گزارش‌ها",
  logs: "لاگ سیستم",
  careers: "فرصت‌های شغلی",
  settings: "تنظیمات",
  "gold-operations": "عملیات طلا",
};

export default function DashboardBreadcrumb() {
  const pathname = usePathname() || "/dashboard";
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) return null;

  const items = segments.map((segment, idx) => {
    const href = `/${segments.slice(0, idx + 1).join("/")}`;
    const label =
      SEGMENT_LABELS[segment] ||
      (segment.length > 12 ? "جزئیات" : segment);
    const isLast = idx === segments.length - 1;
    return { href, label, isLast };
  });

  return (
    <nav
      aria-label="مسیر صفحه"
      className="flex flex-wrap items-center gap-1.5 text-xs print:hidden"
    >
      <Link
        href="/dashboard"
        className="inline-flex items-center text-[#C5A059] transition-colors hover:text-[#3B0B14] dark:text-[#DFB76C]"
        title="داشبورد"
      >
        <Home size={15} strokeWidth={2} />
      </Link>

      {items.map((item) => (
        <div key={item.href} className="inline-flex items-center gap-1.5">
          <ChevronLeft
            size={13}
            className="text-zinc-300 dark:text-zinc-600 shrink-0"
          />
          {item.isLast ? (
            <span className="font-black text-[#3B0B14] dark:text-zinc-100">
              {item.label}
            </span>
          ) : (
            <Link
              href={item.href}
              className="font-medium text-zinc-400 transition-colors hover:text-[#3B0B14] dark:text-zinc-400 dark:hover:text-[#DFB76C]"
            >
              {item.label}
            </Link>
          )}
        </div>
      ))}
    </nav>
  );
}
