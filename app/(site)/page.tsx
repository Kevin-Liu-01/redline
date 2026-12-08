import Link from "next/link";
import hero from "@/app/_data/hero.json";
import { Icon } from "@/components/icon";
import { Iso } from "@/components/iso";
import { REPO, RULES } from "@/lib/data";
import { exploded } from "@/lib/iso";
import { Intake } from "./intake";
import { ProofScene } from "./proof-scene";
import { Reviewers } from "./reviewers";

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

/** A letter window: the letter printed from the live proof below, framed by proof corners. */
function Win({ at, children }: { at: string; children: string }) {
  return <span className="win" style={{ ["--bp" as string]: at }}>{children}</span>;
}

export default function Home() {
  const high = RULES.filter((r) => r.severity === "high").length;
  return (
    <main>
      <section className="hero" data-proof-windows>
        <Reviewers />
        <div className="hero-in">
          <h1 className="giant">
            <span className="line">Dr<Win at="46% 48%">o</Win>p a di<Win at="58% 40%">f</Win>f.</span>
            <span className="line">Re<Win at="52% 58%">a</Win>d the <em>red<Win at="62% 52%">l</Win>ine</em>.</span>
          </h1>
          <Intake />
        </div>
      </section>

      <section className="proof-band" aria-label={`${hero.path} printed as a city of characters, with what redline flagged in red`}>
        <ProofScene />
        <span className="crop tl" /><span className="crop tr" /><span className="crop bl" /><span className="crop br" />
        <svg className="reg" viewBox="-12 -12 24 24" aria-hidden="true">
          <g fill="none" strokeWidth="1.2"><circle r="7" stroke="var(--ink)" /><path d="M-11 0H11M0-11V11" stroke="var(--ink)" /></g>
          <g fill="none" strokeWidth="1.2" transform="translate(1.1 -0.8)"><circle r="7" stroke="var(--red)" /><path d="M-11 0H11M0-11V11" stroke="var(--red)" /></g>
        </svg>
      </section>

      <section className="wrap section" aria-label={`${hero.path} as four layers: code, what changed, what redline flagged, and the comments`}>
        <Iso className="layers-iso" items={exploded(ROWS, ["code", "diff", "flags", "comments"], { code: "Code", diff: "Diff", flags: "Flags", comments: "Comments" })} label={`${hero.path} as four stacked layers: code, diff, flags and comments`} />
      </section>

      <section className="wrap section" aria-label="The review screen">
        <figure className="shot cel">
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet="/screenshot-dark.png" />
            {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot needs no image pipeline */}
            <img src="/screenshot.png" width={1440} height={900} alt="redline showing a whole file with flagged lines and comments beside a findings panel" loading="lazy" decoding="async" />
          </picture>
        </figure>
        <div className="nums">
          <span><b className="num">{RULES.length}</b>rules</span>
          <span><b className="num red">{high}</b>high</span>
          <span><b className="num">0</b>stored</span>
        </div>
      </section>

      <nav className="wrap section tiles" aria-label="Ways in">
        {WAYS.map((w) => {
          const inner = (<><Icon name={w.icon} className="icon tile-icon" /><span>{w.label}</span></>);
          return w.href.startsWith("http")
            ? <a key={w.label} href={w.href} className="tile">{inner}</a>
            : <Link key={w.label} href={w.href} className="tile">{inner}</Link>;
        })}
      </nav>
    </main>
  );
}
