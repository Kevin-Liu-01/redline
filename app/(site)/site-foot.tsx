import Link from "next/link";
import { LogoMark, Wordmark } from "@/components/logo";
import { REPO, RULES, VERSION } from "@/lib/data";
import { AgentStart } from "./agent-start";
import { CopyLine } from "./copy-line";
import { AGENT_START } from "@/lib/agent-docs";

const COLS: { title: string; links: { href: string; label: string; ext?: boolean }[] }[] = [
  { title: "Product", links: [{ href: "/review", label: "Review a change" }, { href: "/review?demo", label: "Demo" }, { href: "/rules", label: `Rules (${RULES.length})` }, { href: "/docs", label: "Docs" }] },
  { title: "Source", links: [{ href: REPO, label: "GitHub", ext: true }, { href: `${REPO}/fork`, label: "Fork", ext: true }, { href: `${REPO}/archive/refs/heads/main.zip`, label: "Download", ext: true }] },
  { title: "Agents", links: [{ href: "/docs#agents", label: "Agent docs" }, { href: "/docs#api", label: "API" }, { href: "/llms.txt", label: "llms.txt" }, { href: "/llms-full.txt", label: "llms-full.txt" }, { href: "/rules.json", label: "rules.json" }] },
];

export function SiteFoot() {
  return (
    <footer className="foot">
      <div className="foot-top">
        <div className="foot-brand">
          <Link href="/" className="mark" aria-label="redline home"><LogoMark /><Wordmark /></Link>
          <p>The superpowered diff viewer.</p>
          <CopyLine text={`pip install git+${REPO}`} />
          <AgentStart prompt={AGENT_START} className="btn foot-agent" />
        </div>
        {COLS.map((c) => (
          <nav key={c.title} className="foot-col" aria-label={c.title}>
            <h2>{c.title}</h2>
            {c.links.map((l) => (l.ext ? <a key={l.label} href={l.href}>{l.label}</a> : <Link key={l.label} href={l.href}>{l.label}</Link>))}
          </nav>
        ))}
      </div>
      <div className="foot-base">
        <span>v{VERSION} · <a href={`${REPO}/blob/main/LICENSE`}>MIT license</a> · <a href={`${REPO}/issues/new`}>Report an issue</a></span>
        <span>Made by <a href="https://www.kevinliu.studio">Kevin Liu</a></span>
      </div>
    </footer>
  );
}
