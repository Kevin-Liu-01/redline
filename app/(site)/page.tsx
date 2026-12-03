import Link from "next/link";
import { Icon } from "@/components/icon";
import { REPO, RULES } from "@/lib/data";
import { Intake } from "./intake";

export default function Home() {
  const high = RULES.filter((r) => r.severity === "high").length;
  return (
    <main className="wrap">
      <section className="hero">
        <h1>
          Drop a diff. Read the <em>redline</em>.
        </h1>
        <p>
          Drop a pull request link or a diff. redline shows every changed file in full and writes each problem it finds as a comment that says what is
          wrong, why it matters and what to do instead.
        </p>
        <Intake />
      </section>

      <figure className="shot">
        {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot needs no image pipeline */}
        <img src="/screenshot.png" width={1440} height={900} alt="redline showing a whole file with flagged lines and comments beside a findings panel" fetchPriority="low" loading="lazy" />
      </figure>

      <section className="facts" aria-label="Numbers">
        <div><b className="num">{RULES.length}</b><span>rules, each with a reason, a fix and an example</span></div>
        <div><b className="num">{high}</b><span>marked high: injection, swallowed errors, skipped tests</span></div>
        <div><b className="num">0</b><span>diffs stored; analysis runs in memory and returns</span></div>
      </section>

      <section className="ways" aria-label="Ways to use redline">
        <Link href="/rules"><b><Icon name="list-checks" />Every rule</b><span>What each flag means, why it matters, and the research behind it.</span></Link>
        <Link href="/docs#cli"><b><Icon name="code" />CLI</b><span>Review GitHub PRs or git ranges locally, or gate CI with redline check.</span></Link>
        <Link href="/docs#api"><b><Icon name="lightning" />API</b><span>POST a diff to /api/analyze and get findings back as JSON.</span></Link>
        <Link href="/docs#agents"><b><Icon name="robot" />Agents</b><span>llms.txt, rules.json, and prompts that hand findings to a coding agent.</span></Link>
        <a href={`${REPO}/fork`}><b><Icon name="git-pull-request" />Fork it</b><span>MIT. Add your own rules, word lists and plugins.</span></a>
        <a href={`${REPO}/archive/refs/heads/main.zip`}><b><Icon name="download-simple" />Download</b><span>Run it offline: the CLI writes a static site that opens from disk.</span></a>
      </section>
    </main>
  );
}
