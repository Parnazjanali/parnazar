import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://parnazar.ir";

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/dashboard",
          "/dashboard/",
          "/account",
          "/account/",
          "/checkout",
          "/checkout/",
          "/api/",
          "/auth-api/",
          "/unauthorized",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
