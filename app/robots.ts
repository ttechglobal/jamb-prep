import type { MetadataRoute } from "next";
import { SITE } from "@/lib/blog/posts";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/preview"] }, sitemap: `${SITE}/sitemap.xml` };
}
