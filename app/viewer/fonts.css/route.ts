import { fontFaces } from "@/lib/site-files";

export const dynamic = "force-static";

/** The faces a reader can pick in the viewer's Display menu, fetched only on a pick. */
export function GET() {
  return new Response(fontFaces("extra"), { headers: { "Content-Type": "text/css; charset=utf-8" } });
}
