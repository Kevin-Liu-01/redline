import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Iso } from "@/components/iso";
import { CATEGORIES, REPO, RULES, RULE_BY_ID, languageNames, scopeName } from "@/lib/data";
import { exploded, linesFrom, stack } from "@/lib/iso";
import { Icon } from "@/components/icon";

export const dynamicParams = false;

const FIG_SCALE = { perChar: 0.26, min: 1.4, max: 10 };

export function generateStaticParams() {
  return RULES.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = RULE_BY_ID.get((await params).id);
  return r ? { title: r.title, description: r.why } : {};
}

const tick = (s: string) => s.split(/(`[^`]+`)/g).map((part, i) => (part.startsWith("`") && part.endsWith("`") ? <code key={i}>{part.slice(1, -1)}</code> : part));

export default async function RulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = RULE_BY_ID.get(id);
  if (!r) notFound();
  const i = RULES.indexOf(r);
  const prev = RULES[i - 1];
  const next = RULES[i + 1];
  const sample = r.message;
  return (
    <main className="wrap">
      <div className="doc-grid">
        <nav className="toc" aria-label="On this page">
          <Link href="/rules">All rules</Link>
          <a href="#why">Why</a>
          <a href="#fix">Fix</a>
          <a href="#example">Example</a>
          <a href="#tests">Tests</a>
          {r.source && <a href="#sources">Sources</a>}
          <a href="#off">Off</a>
        </nav>
        <article className="prose">
          <div className="meta-row">
            <span><span className={`sev ${r.severity}`} />{r.severity}</span>
            <span>{CATEGORIES[r.category]}</span>
            <code>{r.id}</code>
          </div>
          <h1>{r.title}</h1>
          <Iso
            className="rule-layers"
            items={exploded(linesFrom(r.bad, new Set(r.figure.bad)), ["code", "flags", "comments"], { code: "Code", flags: "Flag", comments: "Comment" })}
            label="The flagged example as three layers: the code, the flagged lines struck in red, and the comment"
          />
          <div className="comment"><b>{r.title}.</b> {tick(sample)}</div>

          <h2 id="why">Why</h2>
          <p>{tick(r.why)}</p>
          <h2 id="fix">Fix</h2>
          <p>{tick(r.fix)}</p>

          <h2 id="example">Example</h2>
          <div className="pair">
            <figure className="bad">
              <Iso className="pair-iso" items={stack(linesFrom(r.bad, new Set(r.figure.bad)), undefined, FIG_SCALE, 1.3)} label="Flagged, as a stack of lines with the flagged lines struck through" />
              <figcaption>Flagged</figcaption>
              <pre>{r.bad}</pre>
            </figure>
            <figure className="good">
              <Iso className="pair-iso" items={stack(linesFrom(r.good, new Set(r.figure.good), "add"), undefined, FIG_SCALE, 1.3)} label="Better, as a stack of lines" />
              <figcaption>Better</figcaption>
              <pre>{r.good}</pre>
            </figure>
          </div>

          <h2 id="tests">Tests</h2>
          <div className="chips-row">
            <span className="chip-static"><Icon name={r.detects === "pattern" ? "magnifying-glass" : r.detects === "change" ? "stack" : "tree-structure"} />{r.detects}</span>
            {r.languages.map((l) => <span key={l} className="chip-static">{languageNames([l])}</span>)}
            <span className="chip-static">{scopeName(r.scope)}</span>
          </div>
          <div className="cases-grid">
            <div className="cases">{r.hits.map((c, k) => <div key={k} className="case bad">{c.path && <div className="path mono">{c.path}</div>}<pre>{c.text}</pre></div>)}</div>
            <div className="cases">{r.clean.map((c, k) => <div key={k} className="case good">{c.path && <div className="path mono">{c.path}</div>}<pre>{c.text}</pre></div>)}</div>
          </div>

          {r.source && (
            <>
              <h2 id="sources">Sources</h2>
              <ul>
                {r.source.links.map((l) => <li key={l.url}><a href={l.url} rel="noopener noreferrer">{l.label}</a></li>)}
                {r.source.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </>
          )}

          <h2 id="off">Off</h2>
          <pre>{JSON.stringify({ rules: { disable: [r.id] } }, null, 2)}</pre>
          <div className="chips-row">
            <a className="chip-static" href={`${REPO}/search?q=${encodeURIComponent(`"${r.id}"`)}&type=code`}><Icon name="code" />Source</a>
            <a className="chip-static" href={`${REPO}/issues/new?title=${encodeURIComponent(`${r.id}: `)}`}><Icon name="bug" />Report</a>
          </div>

          <nav className="pager" aria-label="More rules">
            {prev ? <Link href={`/rules/${prev.id}`}>← {prev.title}</Link> : <span />}
            {next ? <Link href={`/rules/${next.id}`}>{next.title} →</Link> : <span />}
          </nav>
        </article>
      </div>
    </main>
  );
}
