import Link from "next/link";
import { Icon } from "@/components/icon";
import { Pipeline } from "@/components/figures";
import { REPO, RULES } from "@/lib/data";
import hero from "@/app/_data/hero.json";
import { ProofScene } from "./proof-scene";
import { Intake } from "./intake";

export default function Home() {
  const high = RULES.filter((r) => r.severity === "high").length;
  return (
    <main>
      <section className="proof-band">
        <ProofScene />
        <span className="crop tl" /><span className="crop tr" /><span className="crop bl" /><span className="crop br" />
        <svg className="reg" viewBox="-12 -12 24 24" aria-hidden="true">
          <g fill="none" strokeWidth="1.2"><circle r="7" stroke="var(--ink)" /><path d="M-11 0H11M0-11V11" stroke="var(--ink)" /></g>
          <g fill="none" strokeWidth="1.2" transform="translate(1.1 -0.8)"><circle r="7" stroke="var(--red)" /><path d="M-11 0H11M0-11V11" stroke="var(--red)" /></g>
        </svg>
        <div className="wrap proof-copy">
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
        <p className="proof-caption">
          <code>{hero.path}</code>, {hero.lines.length} lines, {hero.flags.length} flags. Each character is a block; red ink marks what redline flagged.
        </p>
      </section>

      <section className="wrap section" aria-labelledby="how">
        <h2 id="how">How a review reads</h2>
        <Pipeline />
        <div className="captions">
          <p><b>Bring a change.</b> A GitHub link, a .diff file or pasted text. Public pull requests need no token.</p>
          <p><b>Read whole files.</b> Every changed file in full, removed lines folded in place, flagged lines struck in red.</p>
          <p><b>Hand it off.</b> Each flag is a comment you can export as an agent prompt, Markdown or a GitHub review.</p>
        </div>
      </section>

      <section className="wrap section" aria-label="The review screen">
        <figure className="shot cel">
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet="/screenshot-dark.png" />
            {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot needs no image pipeline */}
            <img src="/screenshot.png" width={1440} height={900} alt="redline showing a whole file with flagged lines and comments beside a findings panel" loading="lazy" decoding="async" />
          </picture>
        </figure>
        <p className="facts">
          <span><b className="num">{RULES.length}</b> rules, each with a reason, a fix and an example.</span>
          <span><b className="num red">{high}</b> of them high, like injection, swallowed errors and skipped tests.</span>
          <span>Diffs are checked in memory and never stored.</span>
        </p>
      </section>

      <section className="wrap section" aria-labelledby="ways">
        <h2 id="ways">Ways in</h2>
        <ul className="ways">
          <li><Link href="/rules"><b><Icon name="list-checks" />Every rule</b><span>What each flag means, why it matters, and the research behind it.</span></Link></li>
          <li><Link href="/docs#cli"><b><Icon name="code" />CLI</b><span>Review pull requests or git ranges locally, or gate CI with redline check.</span></Link></li>
          <li><Link href="/docs#api"><b><Icon name="lightning" />API</b><span>POST a diff to /api/analyze and get findings back as JSON.</span></Link></li>
          <li><Link href="/docs#agents"><b><Icon name="robot" />Agents</b><span>llms.txt, rules.json, and prompts that hand findings to a coding agent.</span></Link></li>
          <li><a href={`${REPO}/fork`}><b><Icon name="git-pull-request" />Fork it</b><span>MIT. Add your own rules, word lists and plugins.</span></a></li>
          <li><a href={`${REPO}/archive/refs/heads/main.zip`}><b><Icon name="download-simple" />Download</b><span>The CLI writes a static site that opens from disk.</span></a></li>
        </ul>
      </section>
    </main>
  );
}
