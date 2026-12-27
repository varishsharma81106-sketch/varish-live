import type { NextConfig } from "next";

/**
 * Basic security headers applied to every route:
 * - nosniff: never guess MIME types (stops old-school sniffing tricks)
 * - SAMEORIGIN: this site can't be embedded in someone else's iframe
 *   (embedding LinkedIn posts inside our pages is unaffected)
 * - Referrer-Policy: only send the origin (not full URLs) cross-origin
 * - Permissions-Policy: no camera, microphone or geolocation anywhere
 *
 * A Content-Security-Policy is deliberately NOT set yet: a wrong CSP breaks
 * Next.js inline scripts and the LinkedIn embeds, so it needs its own
 * careful pass (ask first — it counts as a bigger change).
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;