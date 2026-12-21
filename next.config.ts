import type { NextConfig } from "next";

/**
 * Headers every page gets. The Read lesson frame (/api/read/embed) is left out: it sets its own, stricter ones
 * (a sandbox with no access to this app).
 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Only this site may put its pages in a frame (the lesson reader does), so nobody can wrap the app in theirs.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path((?!api/read/embed).*)", headers: SECURITY_HEADERS },
      // Our copy of the JAMB brochure changes a few times a year.
      { source: "/brochure/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      // The Android app: phones must receive it as an app file and save it, not try to show it.
      {
        source: "/jambprep.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: 'attachment; filename="jamb-prep.apk"' },
        ],
      },
    ];
  },
  // Posts that were merged: old links and search results land on the new one.
  async redirects() {
    return ["how-to-change-jamb-email-address", "lost-jamb-registration-sim"].map((slug) => ({
      source: `/blog/${slug}`,
      destination: "/blog/how-to-change-jamb-sim-card-or-email-address",
      permanent: true,
    }));
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
