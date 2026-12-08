import Link from "next/link";
import { Icon } from "@/components/icon";
import { REPO, RULES } from "@/lib/data";
import { HeroScene } from "./hero-scene";
import { Intake } from "./intake";

export default function Home() {
  const high = RULES.filter((r) => r.severity === "high").length;
  // Two copies of the rule chips make the marquee loop seamlessly; the second is hidden from assistive tech.
  const chips = RULES.filter((r) => r.severity !== "low").slice(0, 36);
  return (
    <main>
      <section className="hero-band">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <h1>
              Drop a diff.
              <br />
              Read the <em>redline</em>.
            </h1>
            <p>
              Paste a pull request link or a diff. redline shows every changed file in full and writes each problem as a comment that says what is
              wrong, why it matters and what to do instead.
            </p>
            <Intake />
          </div>
          <HeroScene />
        </div>
      </section>

      <section className="wrap section" aria-labelledby="how">
        <h2 id="how">How a review reads</h2>
        <div className="steps">
          <div className="step cel">
            <span className="badge ctx"><Icon name="git-pull-request" /></span>
            <b>Bring a change</b>
            <span>A GitHub link, a .diff file or pasted text. Public PRs need no token.</span>
          </div>
          <div className="step cel">
            <span className="badge add"><Icon name="file-text" /></span>
            <b>Read whole files</b>
            <span>Every changed file in full, removed lines folded in place, and a map of every flag.</span>
          </div>
          <div className="step cel">
            <span className="badge flag"><Icon name="robot" /></span>
            <b>Hand it off</b>
            <span>Export the comments as an agent prompt, Markdown, or a GitHub review.</span>
          </div>
        </div>
      </section>

      <section className="wrap section" aria-label="The review screen">
        <figure className="shot cel">
          {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot needs no image pipeline */}
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet="/screenshot-dark.png" />
            <img src="/screenshot.png" width={1440} height={900} alt="redline showing a whole file with flagged lines and comments beside a findings panel" loading="lazy" decoding="async" />
          </picture>
        </figure>
      </section>

      <section className="wrap section facts" aria-label="Numbers">
        <div className="cel"><b className="num">{RULES.length}</b><span>rules, each with a reason, a fix and an example</span></div>
        <div className="cel"><b className="num red">{high}</b><span>marked high, like injection, swallowed errors and skipped tests</span></div>
        <div className="cel"><b className="num">0</b><span>diffs stored; analysis runs in memory and returns</span></div>
      </section>

      <nav className="marquee" aria-label="Some of the rules">
        <div className="marquee-track">
          {[0, 1].map((copy) => chips.map((r) => (
            <Link key={`${copy}-${r.id}`} href={`/rules/${r.id}`} prefetch={false} aria-hidden={copy === 1 || undefined} tabIndex={copy === 1 ? -1 : undefined}>
              <span className={`sev ${r.severity}`} />{r.title}
            </Link>
          )))}
        </div>
      </nav>

      <section className="wrap section ways" aria-label="Ways to use redline">
        <Link className="cel" href="/rules"><b><Icon name="list-checks" />Every rule</b><span>What each flag means, why it matters, and the research behind it.</span></Link>
        <Link className="cel" href="/docs#cli"><b><Icon name="code" />CLI</b><span>Review GitHub PRs or git ranges locally, or gate CI with redline check.</span></Link>
        <Link className="cel" href="/docs#api"><b><Icon name="lightning" />API</b><span>POST a diff to /api/analyze and get findings back as JSON.</span></Link>
        <Link className="cel" href="/docs#agents"><b><Icon name="robot" />Agents</b><span>llms.txt, rules.json, and prompts that hand findings to a coding agent.</span></Link>
        <a className="cel" href={`${REPO}/fork`}><b><Icon name="git-pull-request" />Fork it</b><span>MIT. Add your own rules, word lists and plugins.</span></a>
        <a className="cel" href={`${REPO}/archive/refs/heads/main.zip`}><b><Icon name="download-simple" />Download</b><span>Run it offline: the CLI writes a static site that opens from disk.</span></a>
      </section>
    </main>
  );
}
