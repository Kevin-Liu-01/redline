import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { REPO, RULES, VERSION } from "@/lib/data";

const COLS: { title: string; links: { href: string; label: string; ext?: boolean }[] }[] = [
  { title: "Product", links: [{ href: "/review", label: "Review a change" }, { href: "/review?demo", label: "Demo" }, { href: "/rules", label: `Rules (${RULES.length})` }, { href: "/docs", label: "Docs" }] },
  { title: "Source", links: [{ href: REPO, label: "GitHub", ext: true }, { href: `${REPO}/fork`, label: "Fork", ext: true }, { href: `${REPO}/archive/refs/heads/main.zip`, label: "Download", ext: true }] },
  { title: "Agents", links: [{ href: "/llms.txt", label: "llms.txt" }, { href: "/rules.json", label: "rules.json" }] },
];

export function SiteFoot() {
  return (
    <footer className="foot">
      <div className="foot-top">
        <div className="foot-brand">
          <Link href="/" className="mark" aria-label="redline home"><LogoMark /><span className="wordmark">redline</span></Link>
          <p>Code review that explains itself.</p>
        </div>
        {COLS.map((c) => (
          <nav key={c.title} className="foot-col" aria-label={c.title}>
            <h2>{c.title}</h2>
            {c.links.map((l) => (l.ext ? <a key={l.label} href={l.href}>{l.label}</a> : <Link key={l.label} href={l.href}>{l.label}</Link>))}
          </nav>
        ))}
      </div>
      <div className="foot-base">
        <span>redline {VERSION} · <a href={`${REPO}/blob/main/LICENSE`}>MIT</a></span>
        <span>Made by <a href="https://www.kevinliu.studio">Kevin Liu</a></span>
      </div>
    </footer>
  );
}
