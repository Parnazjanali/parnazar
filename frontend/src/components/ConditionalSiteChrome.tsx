"use client";

import { usePathname } from "next/navigation";
import type React from "react";
import MobileBottomNav from "./MobileBottomNav";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";

type UserData = {
  name: string;
  phone: string | null;
  email: string | null;
} | null;

type ConditionalSiteChromeProps = {
  user: UserData;
  children: React.ReactNode;
};

export default function ConditionalSiteChrome({
  user,
  children,
}: ConditionalSiteChromeProps) {
  const pathname = usePathname();

  const isDashboardRoute =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");

  if (isDashboardRoute) {
    return <main className="min-h-screen">{children}</main>;
  }

  return (
    <div className="flex min-h-screen flex-col pb-16 lg:pb-0 bg-[#1D050A]">
      <SiteHeader user={user} />
      <main className="flex-1 bg-[#FAF5EE]">{children}</main>
      <SiteFooter />
      <MobileBottomNav />
    </div>
  );
}
