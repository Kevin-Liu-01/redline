import Link from "next/link";
import hero from "@/app/_data/hero.json";
import { Icon } from "@/components/icon";
import { Iso } from "@/components/iso";
import { Win } from "@/components/page-head";
import { CATEGORIES, REPO, RULES, RULE_BY_ID } from "@/lib/data";
import { exploded } from "@/lib/iso";
import { Intake } from "./intake";
import { GetStarted, MAC_DOWNLOAD } from "./get-started";
import { ProofScene } from "./proof-scene";
import { DiffAreas, DiffShowcase } from "./diff-areas";
import { heroDiffs } from "@/lib/hero-diffs";
import { APP_LD, ld } from "@/lib/meta";
import { Lens } from "./lens";
import { WinBrackets } from "@/components/win-brackets";

/* The first 16 lines of the hero's file, as the exploded view's rows: added lines on the diff plane, flags struck. */
const flagLines = new Set(hero.flags.map((f) => f.line));
const added = new Set(hero.added);
const ROWS = hero.lines.slice(0, 16).map((raw, i) => ({
  len: Math.min(46, raw.trim().length || 3),
  indent: raw.length - raw.trimStart().length,
  kind: flagLines.has(i + 1) ? ("flag" as const) : added.has(i + 1) ? ("add" as const) : ("ctx" as const),
}));

/* The principles redline is built on, as the README states them. */
const PRINCIPLES = [
  ["Knows the antipatterns", "Each rule is one a senior engineer would call out in review, with their reasoning and its sources."],
  ["Says why, not just what", "What is wrong, why it matters, what to write instead. You learn the pattern, not just the fix."],
  ["Reads only your change", "It flags what the change adds. What was already in the file waits in its own list."],
  ["Never changes its mind", "Rules are code with tests, not a model's guess. Same diff, same review, and nothing gets posted."],
] as const;

/* A short function with three antipatterns a senior engineer would circle, marked the way redline marks them, with the note each one gets.
 * Each line is a list of [text, note number]; 0 is plain code. The notes are the real rules' titles with their reasoning, shortened. */
const READ: [string, number][][] = [
  [["async function overdueFines(members) {", 0]],
  [["  const fines = [];", 0]],
  [["  for (const m of members) {", 0]],
  [["    const loans = ", 0], ["await db.query(", 1]],
  [["      \"", 0], ["SELECT *", 2], [" FROM loans WHERE member = ?\", m.id);", 0]],
  [["    fines.push(...loans.filter(isLate));", 0]],
  [["  }", 0]],
  [["  try {", 0]],
  [["    await notify(fines);", 0]],
  [["  } ", 0], ["catch (e) {}", 3]],
  [["  return fines;", 0]],
  [["}", 0]],
];
const READ_NOTES = [
  ["Await inside a loop (N+1)", "One query per member, one after another. Batch them into one."],
  ["Reads whole rows", "Every column comes back. Select the ones the code reads."],
  ["Empty catch", "The error disappears, and nothing tells you this failed."],
] as const;

/** What redline is: a diff viewer that lints for the antipatterns a senior engineer catches, and the principles behind it. */
function WhatItIs() {
  return (
    <section className="panel-c shade p-one" aria-labelledby="one-job">
      <div className="one-say">
        <h2 id="one-job">A superpowered <em>diff viewer</em>.</h2>
        <p>
          redline shows your change as whole files, then lints it the way a senior engineer reads it: the query inside a loop, the catch that swallows
          the error, the <code>as any</code> an agent left behind. Redline watches for {RULES.length} antipatterns, each flagged with what is wrong, why it
          matters and what to write instead.
        </p>
      </div>
      <SeniorRead />
      <ol className="one-diff">
        {PRINCIPLES.map(([title, body]) => <li key={title}><b>{title}</b>{body}</li>)}
      </ol>
    </section>
  );
}

/* The change added the loop and the try block, lines 3 to 10; the rest of the function was already there. */
const READ_ADDED = new Set([3, 4, 5, 6, 7, 8, 9, 10]);

function SeniorRead() {
  return (
    <figure className="sr" aria-label="A function with three antipatterns marked in red, and a senior engineer's note on each">
      <ol className="sr-sheet">
        {READ.map((line, i) => (
          <li key={i} className={line.some(([, n]) => n) ? "hit" : READ_ADDED.has(i + 1) ? "add" : undefined} data-add={READ_ADDED.has(i + 1) || undefined}>
            {line.map(([text, n], j) => (n ? <span key={j} className="sr-mark" data-n={n}>{text}</span> : text))}
          </li>
        ))}
      </ol>
      <ol className="sr-notes">
        {READ_NOTES.map(([title, body]) => <li key={title}><b>{title}</b>{body}</li>)}
      </ol>
    </figure>
  );
}

const WAYS = [
  { href: "/rules", icon: "c-rules", label: "Rules" },
  { href: "/docs#cli", icon: "c-cli", label: "CLI" },
  { href: "/docs#api", icon: "c-api", label: "API" },
  { href: "/docs#agents", icon: "c-agents", label: "Agents" },
  { href: `${REPO}/fork`, icon: "c-fork", label: "Fork" },
  { href: MAC_DOWNLOAD, icon: "c-mac", label: "Mac app" },
];

/* What the rules catch, by category, largest first; each bar split by severity so the share of likely bugs shows at a glance. */
const SEVS = ["high", "medium", "low"] as const;
const CATCH = Object.entries(CATEGORIES)
  .map(([id, label]) => {
    const rs = RULES.filter((r) => r.category === id);
    return { id, label, n: rs.length, by: SEVS.map((s) => rs.filter((r) => r.severity === s).length) };
  })
  .filter((c) => c.n > 0)
  .sort((a, b) => b.n - a.n || b.by[0] - a.by[0]);
const MOST = CATCH[0].n;

/* More of the review screen, each one live and set to one state through the viewer's embed parameters. */
/* The agent panel: the demo's flags as the first lines of the prompt redline writes. */
const RANK = { high: 0, medium: 1, low: 2 } as Record<string, number>;
const PROMPT = [...hero.flags].sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.line - b.line).slice(0, 5)
  .map((f) => ({ ...f, category: RULE_BY_ID.get(f.rule)?.category ?? "custom" }));

/** A live window onto the review screen: a title bar with the address, and the viewer itself in a frame. */
function LiveWindow({ src, title, open = src }: { src: string; title: string; open?: string }) {
  return (
    <div className="live-frame">
      <div className="live-bar">
        <span className="live-dots"><i /><i /><i /></span>
        <span className="live-url">{open.replace("&embed", "")}</span>
        <a className="meta-link" href={open}><Icon name="arrow-square-out" />Open</a>
      </div>
      <iframe src={src} title={title} loading="lazy" />
    </div>
  );
}

export default async function Home() {
  const diffs = await heroDiffs();
  return (
    <>
    <script type="application/ld+json" dangerouslySetInnerHTML={ld(APP_LD)} />
    <main>
      <section className="hero" data-proof-windows>
        <DiffAreas cards={diffs.cards} css={diffs.css} />
        <WinBrackets />
        <Lens />
        <div className="hero-in">
          <h1 className="giant">
            <span className="line">C<Win i={0} at="46% 48%">o</Win>de <em>revi<Win i={1} at="58% 40%">e</Win>w</em></span>
            <span className="line">f<Win i={2} at="52% 58%">o</Win>r the <span className="split"><Win i={3} at="62% 52%">a</Win><span className="fill">gent era</span></span></span>
          </h1>
          <Intake />
          <GetStarted />
        </div>
      </section>

      <div className="wrap comic-page">
        <WhatItIs />

        <section className="panel-c p-proof" aria-label={`${hero.path} printed as a city of characters, with what redline flagged in red`}>
          <ProofScene />
          <span className="caption-c">{hero.path.split("/").pop()}, printed</span>
        </section>

        <section className="panel-c shade p-layers" aria-label="The same file as four layers">
          <span className="caption-c">Four layers</span>
          <Iso className="layers-iso" items={exploded(ROWS, ["code", "diff", "flags", "comments"], { code: "Code", diff: "Diff", flags: "Flags", comments: "Comments" })} label={`${hero.path} as four stacked layers: code, diff, flags and comments`} />
        </section>

        <section className="panel-c p-nums" aria-label={`What the ${RULES.length} rules catch, by category and severity`}>
          <span className="caption-c">What {RULES.length} rules catch</span>
          <ul className="catch">
            {CATCH.map((c) => (
              <li key={c.id} title={`${c.label}: ${c.by[0]} likely bugs, ${c.by[1]} worth fixing, ${c.by[2]} smells`}>
                <span className="catch-l"><Icon name={`c-${c.id}`} className="cicon" />{c.label}</span>
                <span className="catch-bar" style={{ width: `${(c.n / MOST) * 100}%` }}>
                  {c.by.map((k, i) => (k ? <i key={SEVS[i]} className={SEVS[i]} style={{ flexGrow: k }} /> : null))}
                </span>
                <b>{c.n}</b>
              </li>
            ))}
          </ul>
          <p className="catch-key"><span><i className="high" />likely bug</span><span><i className="medium" />worth fixing</span><span><i className="low" />smell</span></p>
        </section>

        <section className="panel-c p-live" aria-label="The review screen, live on the demo changes">
          <LiveWindow src="/review?demo#search-api" title="The redline review screen, live on the demo changes" />
        </section>

        <section className="panel-c p-why s7" aria-label="A flagged line with its comment open">
          <span className="caption-c">Every flag says why</span>
          <DiffShowcase card={diffs.cards.find((c) => c.notes.length > 1) ?? diffs.cards[0]} css={diffs.css} />
        </section>
        <section className="panel-c p-agent s5" aria-label="The findings written as a prompt for a coding agent">
          <span className="caption-c red">Hand it to an agent</span>
          <ol className="prompt">
            {PROMPT.map((f) => (
              <li key={f.rule}><Icon name={`c-${f.category}`} className="cicon" /><span>{f.title}</span><code>{hero.path.split("/").pop()}:{f.line}</code></li>
            ))}
          </ol>
          <p className="prompt-more">and {hero.flags.length - PROMPT.length} more, each with the line, the reason and the fix</p>
          <a className="btn red prompt-go" href="/review?demo&export=agent#search-api"><Icon name="copy" />Copy as a prompt</a>
        </section>

        <nav className="p-tiles" aria-label="Ways in">
          {WAYS.map((w) => {
            const inner = (<><Icon name={w.icon} className="cicon tile-icon" /><span>{w.label}</span></>);
            return w.href.startsWith("http")
              ? <a key={w.label} href={w.href} className="tile">{inner}</a>
              : <Link key={w.label} href={w.href} className="tile">{inner}</Link>;
          })}
        </nav>
      </div>
    </main>
    </>
  );
}
