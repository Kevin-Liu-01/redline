import { siteFile } from "@/lib/site-files";

export const dynamic = "force-static";

export function GET() {
  return new Response(new Uint8Array(siteFile("app.js")), { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
}
