import type { Metadata } from "next";
import { Suspense } from "react";
import ProductsPageClient from "@/components/ProductsPageClient";
import pb from "@/lib/pocketbase";
import {
  mapPocketBaseProduct,
  type PocketBaseProductRecord,
} from "@/lib/products";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ویترین طلای ۱۸ عیار | گالری طلا پرنا زر",
  description:
    "مشاهده و خرید آنلاین تمامی دست‌ساخته‌های طلای ۱۸ عیار و نقره ۹۲۵ پرنا زر، شامل انگشتر، گردنبند، دستبند، النگو و گوشواره با اجرت شفاف کارگاهی و فاکتور رسمی معتبر.",
  alternates: {
    canonical: "/products",
  },
  openGraph: {
    title: "ویترین طلای ۱۸ عیار | گالری طلا پرنا زر",
    description:
      "خرید آنلاین انواع دست‌ساخته‌های طلای ۱۸ عیار و نقره ۹۲۵ با اجرت شفاف و فاکتور رسمی معتبر.",
    url: "https://parnazar.ir/products",
    images: [
      {
        url: "/banner.webp",
        width: 1200,
        height: 630,
        alt: "ویترین گالری طلا پرنا زر",
      },
    ],
  },
};

export default async function ProductsPage() {
  try {
    const [recordsPage, categories] = await Promise.all([
      pb.collection("products").getList<PocketBaseProductRecord>(1, 200, {
        sort: "-created",
        expand: "category",
        filter: "isactive != false",
        requestKey: null,
      }),
      pb
        .collection("categories")
        .getFullList<{ id: string; name: string; slug: string; icon?: string }>(
          {
            sort: "slug",
            requestKey: null,
          },
        )
        .catch(() => []),
    ]);

    const products = recordsPage.items.map(mapPocketBaseProduct);

    return (
      <Suspense
        fallback={
          <div className="min-h-screen pt-44 text-center">
            در حال بارگذاری آثار...
          </div>
        }
      >
        <ProductsPageClient
          initialProducts={products}
          availableCategories={categories}
        />
      </Suspense>
    );
  } catch (error) {
    console.error("ERROR FETCHING PRODUCTS FROM POCKETBASE:", error);

    return (
      <Suspense
        fallback={
          <div className="min-h-screen pt-44 text-center">
            در حال بارگذاری آثار...
          </div>
        }
      >
        <ProductsPageClient initialProducts={[]} availableCategories={[]} />
      </Suspense>
    );
  }
}
