import type { NextConfig } from "next";

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://trustseal.enamad.ir https://*.enamad.ir",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://parnazar.ir https://www.parnazar.ir https://trustseal.enamad.ir https://*.enamad.ir https://*.zarinpal.com http://127.0.0.1:8090 http://localhost:8090",
  "font-src 'self' data: blob: https://fonts.gstatic.com",
  "connect-src 'self' https://parnazar.ir https://www.parnazar.ir https://api.zarinpal.com https://www.zarinpal.com https://*.zarinpal.com https://trustseal.enamad.ir https://*.enamad.ir http://127.0.0.1:8090 http://localhost:8090 ws: wss:",
  "frame-src 'self' https://www.zarinpal.com https://*.zarinpal.com https://trustseal.enamad.ir https://*.enamad.ir",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://www.zarinpal.com https://*.zarinpal.com",
].join("; ");

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-XSS-Protection",
    value: "1; mode=block",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    const pbTarget =
      process.env.POCKETBASE_INTERNAL_URL || "http://127.0.0.1:8090";
    return [
      {
        source: "/api/collections/:path*",
        destination: `${pbTarget}/api/collections/:path*`,
      },
      {
        source: "/api/files/:path*",
        destination: `${pbTarget}/api/files/:path*`,
      },
      {
        source: "/api/realtime",
        destination: `${pbTarget}/api/realtime`,
      },
    ];
  },
};

export default nextConfig;
