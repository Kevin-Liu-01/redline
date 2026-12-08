import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Iso } from "@/components/iso";
import { CATEGORIES, REPO, RULES, RULE_BY_ID, languageNames, scopeName } from "@/lib/data";
import { linesFrom, stack } from "@/lib/iso";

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
  const how = { pattern: "a pattern on each line, aware of strings and comments", structure: "the shape of the code: functions, blocks, loops and calls", change: "the whole change: every file and the lines it removed" }[r.detects];
  return (
    <main className="wrap">
      <div className="doc-grid">
        <nav className="toc" aria-label="On this page">
          <Link href="/rules">All rules</Link>
          <a href="#why">Why it matters</a>
          <a href="#fix">What to do</a>
          <a href="#examples">Examples</a>
          <a href="#tests">What it catches</a>
          {r.source && <a href="#research">Research</a>}
          <a href="#configure">Turn it off</a>
        </nav>
        <article className="prose">
          <div className="meta-row">
            <span><span className={`sev ${r.severity}`} />{r.severity[0].toUpperCase() + r.severity.slice(1)}</span>
            <span>{CATEGORIES[r.category]}</span>
            <code>{r.id}</code>
          </div>
          <h1>{r.title}</h1>
          <div className="comment"><b>{r.title}.</b> {tick(sample)}</div>
          <p style={{ fontSize: 13, color: "var(--ink-3)" }}>This is how the comment reads inline, under the flagged line.</p>

          <h2 id="why">Why it matters</h2>
          <p>{tick(r.why)}</p>
          <h2 id="fix">What to do</h2>
          <p>{tick(r.fix)}</p>

          <h2 id="examples">Examples</h2>
          <div className="pair">
            <figure className="bad">
              <Iso className="pair-iso" items={stack(linesFrom(r.bad, new Set(r.figure.bad)), undefined, FIG_SCALE, 1.3)} label={`The flagged example as a stack of ${r.bad.split("\n").length} lines, with the flagged lines struck through in red`} />
              <figcaption>Flagged</figcaption>
              <pre>{r.bad}</pre>
            </figure>
            <figure className="good">
              <Iso className="pair-iso" items={stack(linesFrom(r.good, new Set(r.figure.good), "add"), undefined, FIG_SCALE, 1.3)} label={`The better version as a stack of ${r.good.split("\n").length} lines`} />
              <figcaption>Better</figcaption>
              <pre>{r.good}</pre>
            </figure>
          </div>

          <h2 id="tests">What it catches</h2>
          <p>
            It reads {how}. Languages: {languageNames(r.languages)}. Scope: {scopeName(r.scope)}. These cases are the rule&apos;s own tests: the first set
            must be flagged and the second must not.
          </p>
          {r.hits.length > 0 && <h3>Flagged</h3>}
          <div className="cases">{r.hits.map((c, k) => <div key={k}>{c.path && <div className="path mono">{c.path}</div>}<pre>{c.text}</pre></div>)}</div>
          {r.clean.length > 0 && <h3>Left alone</h3>}
          <div className="cases">{r.clean.map((c, k) => <div key={k}>{c.path && <div className="path mono">{c.path}</div>}<pre>{c.text}</pre></div>)}</div>

          {r.source && (
            <>
              <h2 id="research">Research</h2>
              <p><strong>{r.source.name}.</strong> {r.source.why}</p>
              <ul>
                {r.source.links.map((l) => <li key={l.url}><a href={l.url} rel="noopener noreferrer">{l.label}</a></li>)}
                {r.source.notes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </>
          )}

          <h2 id="configure">Turn it off or change it</h2>
          <p>In a config file for the CLI, or in the API&apos;s <code>rules</code> field:</p>
          <pre>{JSON.stringify({ rules: { disable: [r.id], severity: { [r.id]: r.severity === "low" ? "medium" : "low" } } }, null, 2)}</pre>
          <p>
            <a href={`${REPO}/search?q=${encodeURIComponent(`"${r.id}"`)}&type=code`}>Read the source</a> or{" "}
            <a href={`${REPO}/issues/new?title=${encodeURIComponent(`${r.id}: `)}`}>report a false positive</a>.
          </p>

          <nav className="pager" aria-label="More rules">
            {prev ? <Link href={`/rules/${prev.id}`}>← {prev.title}</Link> : <span />}
            {next ? <Link href={`/rules/${next.id}`}>{next.title} →</Link> : <span />}
          </nav>
        </article>
      </div>
    </main>
  );
}
