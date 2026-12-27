"use client";

import { X } from "lucide-react";
import type React from "react";
import { useState } from "react";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import DashboardTopbar from "@/components/dashboard/DashboardTopbar";

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setDesktopSidebarOpen((prev) => !prev);
    } else {
      setMobileSidebarOpen((prev) => !prev);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#FAF8F5] text-[#3B0B14] tabular-nums transition-colors duration-200 dark:bg-[#140508] dark:text-zinc-100 font-sans print:bg-white print:text-black print:min-h-0"
    >
      <div className="flex min-h-screen print:block">
        {/* سایدبار کشویی دسکتاپ */}
        <aside
          className={`fixed inset-y-0 right-0 z-40 hidden w-72 lg:block print:hidden transition-transform duration-300 ease-in-out ${
            desktopSidebarOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <DashboardSidebar />
        </aside>

        {/* سایدبار موبایل به همراه Overlay و اسکرول داخلی */}
        {mobileSidebarOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden print:hidden">
            <button
              type="button"
              aria-label="بستن منوی کناری"
              onClick={() => setMobileSidebarOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity cursor-pointer"
            />

            <div className="absolute inset-y-0 right-0 flex h-dvh w-[300px] max-w-[85vw] flex-col overflow-hidden bg-white shadow-2xl transition-transform dark:bg-[#140508] border-l border-[#3B0B14]/10 dark:border-white/10">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="بستن منو"
                className="absolute left-3.5 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-xl border border-[#3B0B14]/10 bg-white text-[#3B0B14] shadow-xs transition-colors hover:bg-zinc-100 dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex-1 overflow-y-auto min-h-0">
                <DashboardSidebar
                  mobile
                  onNavigate={() => setMobileSidebarOpen(false)}
                />
              </div>
            </div>
          </div>
        ) : null}

        {/* بخش اصلی و تاپ‌بار */}
        <div
          className={`flex min-w-0 flex-1 flex-col overflow-x-hidden transition-[margin] duration-300 ease-in-out print:mr-0 print:w-full print:block ${
            desktopSidebarOpen ? "lg:mr-72" : "lg:mr-0"
          }`}
        >
          <div className="print:hidden">
            <DashboardTopbar onOpenSidebar={handleToggleSidebar} />
          </div>

          <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6 lg:p-8 print:p-0 print:m-0 print:max-w-none print:w-full">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
