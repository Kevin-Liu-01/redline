import type { NextConfig } from "next";

const config: NextConfig = {
  // On Vercel, /api/analyze is the Python function in api/analyze.py. Anywhere else, run `pnpm api` beside the app.
  async rewrites() {
    const api = process.env.REDLINE_API_URL ?? "http://127.0.0.1:8000/api/analyze";
    return process.env.VERCEL ? [] : [{ source: "/api/analyze", destination: api }];
  },
  async headers() {
    return [
      { source: "/viewer/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }] },
      { source: "/fonts/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default config;
