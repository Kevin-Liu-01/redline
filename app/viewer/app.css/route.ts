import { viewerCss } from "@/lib/site-files";

export const dynamic = "force-static";

export function GET() {
  return new Response(viewerCss(), { headers: { "Content-Type": "text/css; charset=utf-8" } });
}
