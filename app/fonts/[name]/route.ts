import { FONT_FILES, siteFile } from "@/lib/site-files";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return FONT_FILES.map((name) => ({ name }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return new Response(new Uint8Array(siteFile(`fonts/${name}`)), { headers: { "Content-Type": "font/woff2" } });
}
