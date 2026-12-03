/** Reads a public pull request straight from GitHub in the browser: its diff and the whole changed files. */
export type ChangeInput = {
  title: string; diff: string; files?: Record<string, { new: string | null }>;
  base?: string; head?: string; url?: string; number?: number; key?: string;
};

const PR_URL = /^https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/pull\/(\d+)/;
const MAX_FILES = 150;
const MAX_FILE_BYTES = 600_000;

export const isPullRequestUrl = (s: string) => PR_URL.test(s.trim());

export function pullRequestUrls(text: string): string[] {
  return [...new Set(text.split(/\s+/).filter(isPullRequestUrl).map((u) => u.replace(/[#?].*$/, "").replace(/\/(files|commits|checks).*$/, "")))];
}

function headers(token: string | undefined, accept: string): HeadersInit {
  return token ? { Accept: accept, Authorization: `Bearer ${token}` } : { Accept: accept };
}

async function ok(res: Response, what: string): Promise<Response> {
  if (res.ok) return res;
  if (res.status === 403 || res.status === 429) throw new Error(`GitHub rate-limited ${what}. Add a token below, or try again in a few minutes.`);
  if (res.status === 404) throw new Error(`GitHub can't find ${what}. A private repository needs a token.`);
  throw new Error(`GitHub answered ${res.status} for ${what}.`);
}

/** Changed paths in diff order, skipping deletions and binaries. */
function changedPaths(diff: string): string[] {
  const out: string[] = [];
  for (const block of diff.split(/^diff --git /m).slice(1)) {
    if (/^deleted file mode/m.test(block) || /^Binary files/m.test(block)) continue;
    const m = block.match(/^\+\+\+ b\/(.+)$/m);
    if (m) out.push(m[1]);
  }
  return out;
}

export async function fetchPullRequest(url: string, token?: string, progress?: (msg: string) => void): Promise<ChangeInput> {
  const m = url.match(PR_URL);
  if (!m) throw new Error(`${url} is not a pull request link`);
  const [, owner, repo, num] = m;
  const api = `https://api.github.com/repos/${owner}/${repo}/pulls/${num}`;
  progress?.(`Reading ${owner}/${repo}#${num}`);
  const [meta, diff] = await Promise.all([
    ok(await fetch(api, { headers: headers(token, "application/vnd.github+json") }), `${owner}/${repo}#${num}`).then((r) => r.json()),
    ok(await fetch(api, { headers: headers(token, "application/vnd.github.diff") }), `the diff of #${num}`).then((r) => r.text()),
  ]);
  const sha: string = meta.head.sha;
  const paths = changedPaths(diff).slice(0, MAX_FILES);
  const files: Record<string, { new: string | null }> = {};
  let done = 0;
  const raw = (p: string) => `https://raw.githubusercontent.com/${meta.head.repo?.full_name ?? `${owner}/${repo}`}/${sha}/${p.split("/").map(encodeURIComponent).join("/")}`;
  // Whole files power the whole-file view; private repos fall back to the diff alone.
  const queue = [...paths];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let p = queue.shift(); p !== undefined; p = queue.shift()) {
      try {
        const res = await fetch(raw(p));
        const text = res?.ok ? await res.text() : null;
        files[p] = { new: text && text.length <= MAX_FILE_BYTES ? text : null };
      } catch {
        files[p] = { new: null };
      }
      progress?.(`Reading files ${++done}/${paths.length}`);
    }
  }));
  return { title: meta.title, diff, files, base: meta.base.ref, head: meta.head.ref, url: meta.html_url, number: meta.number, key: sha };
}
