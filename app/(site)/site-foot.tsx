import Link from "next/link";
import { REPO, RULES, VERSION } from "@/lib/data";

const COLS: { title: string; links: { href: string; label: string; ext?: boolean }[] }[] = [
  { title: "Review", links: [{ href: "/review", label: "Review a change" }, { href: "/review?demo", label: "Demo" }, { href: "/rules", label: `All ${RULES.length} rules` }, { href: "/docs", label: "Docs" }] },
  { title: "Source", links: [{ href: REPO, label: "GitHub", ext: true }, { href: `${REPO}/fork`, label: "Fork", ext: true }, { href: `${REPO}/archive/refs/heads/main.zip`, label: "Download", ext: true }, { href: `${REPO}/blob/main/LICENSE`, label: "MIT license", ext: true }] },
  { title: "For agents", links: [{ href: "/llms.txt", label: "llms.txt" }, { href: "/rules.json", label: "rules.json" }, { href: "/docs#agents", label: "Agent export" }] },
];

/*
 * The last panel. The footer reads as one more diff, the links sit in columns under it, and the name runs the full
 * width with the red line drawn through it as it scrolls into view.
 */
export function SiteFoot() {
  return (
    <footer className="foot">
      <div className="foot-top">
        <div className="foot-diff" aria-label="code review that explains itself">
          <div className="fd-head"><span>README.md</span><span className="fd-stat"><b className="fd-del">−1</b> <b className="fd-add">+1</b></span></div>
          <div className="fd-line del"><span className="fd-n">1</span><span className="fd-s">−</span><span>code review that <mark>guesses</mark></span></div>
          <div className="fd-line add"><span className="fd-n">1</span><span className="fd-s">+</span><span>code review that <mark>explains itself</mark></span></div>
          <code className="fd-cmd">pip install git+{REPO}</code>
        </div>
        {COLS.map((c) => (
          <nav key={c.title} className="foot-col" aria-label={c.title}>
            <h2>{c.title}</h2>
            {c.links.map((l) => (l.ext ? <a key={l.label} href={l.href}>{l.label}</a> : <Link key={l.label} href={l.href}>{l.label}</Link>))}
          </nav>
        ))}
      </div>
      <div className="foot-word" aria-hidden="true"><span className="fw">redline<span className="fw-line" /></span></div>
      <div className="foot-base">
        <span>redline {VERSION}</span>
        <span>Made by <a href="https://www.kevinliu.studio">Kevin Liu</a></span>
      </div>
    </footer>
  );
}
