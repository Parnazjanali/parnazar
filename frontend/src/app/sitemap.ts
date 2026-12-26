import type { MetadataRoute } from "next";
import PocketBase from "pocketbase";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://parnazar.ir";
  const pbUrl =
    process.env.NEXT_PUBLIC_POCKETBASE_URL || "http://127.0.0.1:8090";

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/products",
    "/collections",
    "/blog",
    "/guide",
    "/faq",
    "/story",
    "/contact",
    "/terms",
    "/privacy",
    "/returns",
    "/customer-order",
  ].map((path) => ({
    url: `${siteUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: path === "" || path === "/products" ? "daily" : "weekly",
    priority: path === "" ? 1.0 : path === "/products" ? 0.9 : 0.7,
  }));

  try {
    const pb = new PocketBase(pbUrl);
    const [products, collections, posts] = await Promise.all([
      pb
        .collection("products")
        .getFullList({
          filter: "isActive != false",
          fields: "id,updated",
        })
        .catch(() => []),
      pb
        .collection("collections")
        .getFullList({
          fields: "slug,id,updated",
        })
        .catch(() => []),
      pb
        .collection("blog_posts")
        .getFullList({
          filter: "published = true",
          fields: "slug,id,updated",
        })
        .catch(() => []),
    ]);

    const productRoutes: MetadataRoute.Sitemap = products.map((p) => ({
      url: `${siteUrl}/products/${p.id}`,
      lastModified: p.updated ? new Date(p.updated) : new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    }));

    const collectionRoutes: MetadataRoute.Sitemap = collections.map((c) => ({
      url: `${siteUrl}/collections/${c.slug || c.id}`,
      lastModified: c.updated ? new Date(c.updated) : new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
      url: `${siteUrl}/blog/${post.slug || post.id}`,
      lastModified: post.updated ? new Date(post.updated) : new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    }));

    return [
      ...staticRoutes,
      ...productRoutes,
      ...collectionRoutes,
      ...blogRoutes,
    ];
  } catch {
    return staticRoutes;
  }
}
