import { siteFile } from "@/lib/site-files";

export const dynamic = "force-static";

export function GET() {
  return new Response(new Uint8Array(siteFile("icons.svg")), { headers: { "Content-Type": "image/svg+xml" } });
}
