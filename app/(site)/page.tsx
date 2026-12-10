import Link from "next/link";
import hero from "@/app/_data/hero.json";
import { Icon } from "@/components/icon";
import { Iso } from "@/components/iso";
import { Win } from "@/components/page-head";
import { CATEGORIES, REPO, RULES } from "@/lib/data";
import { exploded } from "@/lib/iso";
import { Intake } from "./intake";
import { ProofScene } from "./proof-scene";
import { DiffAreas } from "./diff-areas";
import { heroDiffs } from "@/lib/hero-diffs";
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

const WAYS = [
  { href: "/rules", icon: "list-checks", label: "Rules" },
  { href: "/docs#cli", icon: "code", label: "CLI" },
  { href: "/docs#api", icon: "lightning", label: "API" },
  { href: "/docs#agents", icon: "robot", label: "Agents" },
  { href: `${REPO}/fork`, icon: "git-pull-request", label: "Fork" },
  { href: `${REPO}/archive/refs/heads/main.zip`, icon: "download-simple", label: "Download" },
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
const SHOTS = [
  { caption: "Side by side", span: 7, q: "view=split&panel=0#overdue-job", title: "Split view: the old and new file side by side, flags struck in red" },
  { caption: "Why and how", span: 5, red: true, q: "panel=0&explain=sql-injection#search-api", title: "A comment opened to say why it matters, the fix, and a flagged and better example" },
  { caption: "One rule, every change", span: 5, q: "tab=rules&rule=select-star", title: "The rules view: one rule and every line it flagged across the changes" },
  { caption: "Hand it to an agent", span: 7, q: "export=agent#loans-client", title: "The export dialog writing the findings as a prompt for a coding agent" },
];

/** A live window onto the review screen: a title bar with the address, and the viewer itself in a frame. */
function LiveWindow({ src, title, open = src, short = false }: { src: string; title: string; open?: string; short?: boolean }) {
  return (
    <div className={short ? "live-frame short" : "live-frame"}>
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
    <main>
      <section className="hero" data-proof-windows>
        <DiffAreas cards={diffs.cards} css={diffs.css} />
        <WinBrackets />
        <Lens />
        <div className="hero-in">
          <h1 className="giant">
            <span className="line">Dr<Win i={0} at="46% 48%">o</Win>p a di<Win i={1} at="58% 40%">f</Win>f.</span>
            <span className="line">Re<Win i={2} at="52% 58%">a</Win>d the <em>red<Win i={3} at="62% 52%">l</Win>ine</em>.</span>
          </h1>
          <Intake />
        </div>
      </section>

      <div className="wrap comic-page">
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
                <span className="catch-l">{c.label}</span>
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

        {SHOTS.map((x) => (
          <section key={x.caption} className={`panel-c p-shot s${x.span}`} aria-label={x.title}>
            <span className={x.red ? "caption-c red" : "caption-c"}>{x.caption}</span>
            <LiveWindow src={`/review?demo&embed&${x.q}`} title={x.title} open={`/review?demo&${x.q}`} short />
          </section>
        ))}

        <nav className="p-tiles" aria-label="Ways in">
          {WAYS.map((w) => {
            const inner = (<><Icon name={w.icon} className="icon tile-icon" /><span>{w.label}</span></>);
            return w.href.startsWith("http")
              ? <a key={w.label} href={w.href} className="tile">{inner}</a>
              : <Link key={w.label} href={w.href} className="tile">{inner}</Link>;
          })}
        </nav>
      </div>
    </main>
  );
}
