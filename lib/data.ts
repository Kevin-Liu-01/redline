import data from "@/app/_data/rules.json";

export type Case = { path: string | null; text: string };
export type Source = { name: string; why: string; links: { label: string; url: string }[]; notes: string[] } | null;
export type Rule = {
  id: string; title: string; severity: "high" | "medium" | "low"; category: string; languages: string[]; scope: "any" | "prod" | "test";
  why: string; fix: string; bad: string; good: string; lang: string; research: string; message: string;
  hits: Case[]; clean: Case[]; detects: "pattern" | "structure" | "change"; source: Source;
  figure: { bad: number[]; good: number[] };
};
export type Template = { id: string; title: string; body: string };

export const VERSION: string = data.version;
export const CATEGORIES: Record<string, string> = data.categories;
export const TEMPLATES: Template[] = data.templates;
export const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;
export const RULES: Rule[] = (data.rules as Rule[]).slice().sort(
  (a, b) => Object.keys(CATEGORIES).indexOf(a.category) - Object.keys(CATEGORIES).indexOf(b.category) || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.title.localeCompare(b.title),
);
export const RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));
export const REPO = "https://github.com/Kevin-Liu-01/redline";
export const SITE = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

const LANG_NAMES: Record<string, string> = { ts: "TypeScript and JavaScript", py: "Python", c: "Go, Rust, Java, C and similar", sh: "Shell, YAML and config", sql: "SQL", text: "Markdown, JSON and text", "*": "Any file" };
export const languageNames = (langs: string[]) => langs.map((l) => LANG_NAMES[l] ?? l).join(", ");
export const scopeName = (s: Rule["scope"]) => (s === "prod" ? "Shipped code only" : s === "test" ? "Test files only" : "All files");
