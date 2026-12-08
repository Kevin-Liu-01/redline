import { readFileSync } from "node:fs";
import path from "node:path";

export const dynamic = "force-static";

export function GET() {
  return new Response(new Uint8Array(readFileSync(path.join(process.cwd(), "docs", "screenshot-dark.png"))), { headers: { "Content-Type": "image/png" } });
}
