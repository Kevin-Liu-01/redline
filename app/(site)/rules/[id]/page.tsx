import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Iso } from "@/components/iso";
import { CATEGORIES, REPO, RULES, RULE_BY_ID, SITE, languageNames, scopeName } from "@/lib/data";
import { ld, pageMeta } from "@/lib/meta";
import { exploded, linesFrom, stack } from "@/lib/iso";
import { Icon } from "@/components/icon";

export const dynamicParams = false;

const FIG_SCALE = { perChar: 0.26, min: 1.4, max: 10 };

export function generateStaticParams() {
  return RULES.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = RULE_BY_ID.get((await params).id);
  if (!r) return {};
  const text = `${r.why} ${r.fix}`.replace(/`([^`]+)`/g, "$1");
  const description = text.length > 300 ? `${text.slice(0, 297).replace(/\s+\S*$/, "")}…` : text;
  const meta = pageMeta({ title: r.title, description, path: `/rules/${r.id}`, type: "article" });
  return { ...meta, keywords: [r.id, r.title, CATEGORIES[r.category], "code review rule", "redline"] };
}

const DETECT_ICON: Record<string, string> = { pattern: "magnifying-glass", change: "stack" };

const tick = (s: string) => s.split(/(`[^`]+`)/g).map((part, i) => (part.startsWith("`") && part.endsWith("`") ? <code key={i}>{part.slice(1, -1)}</code> : part));

export default async function RulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = RULE_BY_ID.get(id);
  if (!r) notFound();
  const i = RULES.indexOf(r);
  const prev = RULES[i - 1];
  const next = RULES[i + 1];
  const sample = r.message;
  const url = `${SITE}/rules/${r.id}`;
  const articleLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle", "@id": `${url}#rule`, headline: r.title, description: r.why, url, inLanguage: "en",
        about: CATEGORIES[r.category], articleSection: CATEGORIES[r.category], keywords: [r.id, CATEGORIES[r.category]].join(", "),
        isPartOf: { "@id": `${SITE}/#site` }, mainEntityOfPage: url,
        hasPart: [{ "@type": "SoftwareSourceCode", name: "Flagged", text: r.bad, programmingLanguage: r.lang }, { "@type": "SoftwareSourceCode", name: "Better", text: r.good, programmingLanguage: r.lang }],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "redline", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Rules", item: `${SITE}/rules` },
          { "@type": "ListItem", position: 3, name: r.title, item: url },
        ],
      },
    ],
  };
  return (
    <main className="rule-page comic-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(articleLd)} />
      <section className="panel-c shade p-title">
        <h1 className="giant md">{r.title}</h1>
        <div className="meta-row">
          <span><span className={`sev ${r.severity}`} />{r.severity}</span>
          <span><Icon name={`c-${r.category}`} className="cicon" />{CATEGORIES[r.category]}</span>
          <code>{r.id}</code>
        </div>
      </section>

      <section className="panel-c p-fig" aria-label="The flagged example, layer by layer">
        <span className="caption-c">The catch</span>
        <Iso
          className="rule-layers"
          items={exploded(linesFrom(r.bad, new Set(r.figure.bad)), ["code", "flags", "comments"], { code: "Code", flags: "Flag", comments: "Comment" })}
          label="The flagged example as three layers: the code, the flagged lines struck in red, and the comment"
        />
        <div className="balloon"><b>{r.title}.</b> {tick(sample)}</div>
      </section>

      <div className="p-text">
        <section className="panel-c" id="why"><span className="caption-c">Why</span><p>{tick(r.why)}</p></section>
        <section className="panel-c dotted" id="fix"><span className="caption-c red">Fix</span><p>{tick(r.fix)}</p></section>
      </div>

      <section className="panel-c p-bad" id="example">
        <span className="caption-c red">Flagged</span>
        <Iso className="pair-iso" items={stack(linesFrom(r.bad, new Set(r.figure.bad)), undefined, FIG_SCALE, 1.3)} label="Flagged, as a stack of lines with the flagged lines struck through" />
        <pre>{r.bad}</pre>
      </section>
      <section className="panel-c p-good">
        <span className="caption-c">Better</span>
        <Iso className="pair-iso" items={stack(linesFrom(r.good, new Set(r.figure.good), "add"), undefined, FIG_SCALE, 1.3)} label="Better, as a stack of lines" />
        <pre>{r.good}</pre>
      </section>

      <section className="panel-c p-tests" id="tests">
        <span className="caption-c">Tests</span>
        <div className="chips-row">
          <span className="chip-static"><Icon name={DETECT_ICON[r.detects] ?? "tree-structure"} />{r.detects}</span>
          {r.languages.map((l) => <span key={l} className="chip-static">{languageNames([l])}</span>)}
          <span className="chip-static">{scopeName(r.scope)}</span>
        </div>
        <div className="cases-grid">
          <div className="cases">{r.hits.map((c, k) => <div key={k} className="case bad">{c.path && <div className="path mono">{c.path}</div>}<pre>{c.text}</pre></div>)}</div>
          <div className="cases">{r.clean.map((c, k) => <div key={k} className="case good">{c.path && <div className="path mono">{c.path}</div>}<pre>{c.text}</pre></div>)}</div>
        </div>
      </section>

      {r.source && (
        <section className="panel-c dotted p-src" id="sources">
          <span className="caption-c">Sources</span>
          <ul>
            {r.source.links.map((l) => <li key={l.url}><a href={l.url} rel="noopener noreferrer">{l.label}</a></li>)}
            {r.source.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </section>
      )}

      <section className={`panel-c p-off${r.source ? "" : " wide"}`} id="off">
        <span className="caption-c">Off</span>
        <pre>{JSON.stringify({ rules: { disable: [r.id] } }, null, 2)}</pre>
        <div className="chips-row">
          <a className="chip-static" href={`${REPO}/search?q=${encodeURIComponent(`"${r.id}"`)}&type=code`}><Icon name="code" />Source</a>
          <a className="chip-static" href={`${REPO}/issues/new?title=${encodeURIComponent(`${r.id}: `)}`}><Icon name="bug" />Report</a>
        </div>
      </section>

      <nav className="pager p-pager" aria-label="More rules">
        {prev ? <Link href={`/rules/${prev.id}`}>← {prev.title}</Link> : <span />}
        {next ? <Link href={`/rules/${next.id}`}>{next.title} →</Link> : <span />}
      </nav>
    </main>
  );
}
