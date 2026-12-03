import { CATEGORIES, RULES, SITE, TEMPLATES, VERSION } from "@/lib/data";

export const dynamic = "force-static";

/* Every rule as data: for agents, editors and anyone building on redline. */
export function GET() {
  const rules = RULES.map(({ hits, clean, ...r }) => ({ ...r, url: `${SITE}/rules/${r.id}`, examples: { flagged: hits, clean } }));
  return Response.json({ version: VERSION, categories: CATEGORIES, templates: TEMPLATES, rules });
}
