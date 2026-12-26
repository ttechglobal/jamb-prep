import type { MetadataRoute } from "next";
import { POSTS, SITE } from "@/lib/blog/posts";
import { MOCK_MONTHS } from "@/lib/quiz/monthly";

/** The public pages search engines should know about. Everything behind sign-in is left out. */
export default function sitemap(): MetadataRoute.Sitemap {
  const latest = POSTS.map((p) => p.updated).sort().at(-1);
  return [
    { url: SITE },
    { url: `${SITE}/mock` },
    ...MOCK_MONTHS.map((month) => ({ url: `${SITE}/mock/${month}` })),
    { url: `${SITE}/blog`, lastModified: latest },
    ...POSTS.map((p) => ({ url: `${SITE}/blog/${p.slug}`, lastModified: p.updated })),
    { url: `${SITE}/privacy` },
  ];
}
