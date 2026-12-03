"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { type ChangeInput, fetchPullRequest, pullRequestUrls } from "@/lib/github";
import { saveReview } from "@/lib/store";

const LOOKS_LIKE_DIFF = /^(diff --git |--- |Index: |From [0-9a-f]{40} )/m;

/** Everything the page accepts ends up here: dropped files, pasted text, dragged or typed pull request links. */
export function Intake() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ msg: string; err?: boolean } | null>(null);
  const [over, setOver] = useState(false);
  const [token, setToken] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { setToken(sessionStorage.getItem("rl:gh") ?? ""); } catch { /* private mode */ }
  }, []);

  const review = useCallback(async (changes: ChangeInput[]) => {
    setStatus({ msg: `Checking ${changes.length === 1 ? "the change" : `${changes.length} changes`}` });
    const res = await fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ changes }) });
    const body = await res.json().catch(() => ({ error: `The server answered ${res.status}.` }));
    if (!res.ok) throw new Error(body.error ?? `The server answered ${res.status}.`);
    await saveReview(body);
    location.assign("/review");
  }, []);

  const run = useCallback(async (input: { text?: string; files?: File[] }) => {
    if (busy) return;
    setBusy(true);
    try {
      const changes: ChangeInput[] = [];
      for (const f of input.files ?? []) {
        const t = await f.text();
        if (!LOOKS_LIKE_DIFF.test(t)) throw new Error(`${f.name} is not a diff or patch file.`);
        changes.push({ title: f.name.replace(/\.(diff|patch|txt)$/i, ""), diff: t });
      }
      const t = (input.text ?? "").trim();
      const urls = pullRequestUrls(t);
      if (urls.length) {
        for (const u of urls) changes.push(await fetchPullRequest(u, token || undefined, (msg) => setStatus({ msg })));
      } else if (t) {
        if (!LOOKS_LIKE_DIFF.test(t)) throw new Error("Paste a unified diff (from git diff or a .diff link) or a GitHub pull request link.");
        changes.push({ title: "Pasted diff", diff: t });
      }
      if (!changes.length) throw new Error("Drop a .diff or .patch file, or paste a diff or a pull request link.");
      await review(changes);
    } catch (e) {
      setStatus({ msg: e instanceof Error ? e.message : String(e), err: true });
      setBusy(false);
    }
  }, [busy, review, token]);

  useEffect(() => {
    // The whole page is a drop target, so a link or file dragged anywhere lands.
    const onOver = (e: DragEvent) => { e.preventDefault(); setOver(true); };
    const onLeave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      const dt = e.dataTransfer;
      if (!dt) return;
      const files = [...dt.files];
      const t = dt.getData("text/uri-list") || dt.getData("text/plain");
      if (!files.length && t) setText(t);
      run({ files, text: files.length ? "" : t });
    };
    addEventListener("dragover", onOver);
    addEventListener("dragleave", onLeave);
    addEventListener("drop", onDrop);
    return () => { removeEventListener("dragover", onOver); removeEventListener("dragleave", onLeave); removeEventListener("drop", onDrop); };
  }, [run]);

  return (
    <section className={`drop${over ? " over" : ""}`} aria-label="Start a review">
      <textarea
        className="field"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run({ text }); }}
        placeholder={"https://github.com/owner/repo/pull/123\n\nor paste the output of git diff"}
        aria-label="Pull request links or a diff"
        spellCheck={false}
      />
      <div className="drop-row">
        <button className="btn primary" disabled={busy} onClick={() => run({ text })}>
          <Icon name="git-pull-request" />Review
        </button>
        <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Icon name="file-code" />Choose files
        </button>
        <input ref={fileRef} type="file" accept=".diff,.patch,.txt,text/plain" multiple hidden onChange={(e) => run({ files: [...(e.target.files ?? [])] })} />
        <a className="btn" href="/review?demo">
          <Icon name="eye" />Open the demo
        </a>
        <span className="grow" />
        <span className="status" role="status">{status && !status.err ? status.msg : ""}</span>
      </div>
      {status?.err && <div className="status err" role="alert">{status.msg}</div>}
      <details className="token">
        <summary>Private repository or rate-limited</summary>
        <input
          className="field mono"
          type="password"
          autoComplete="off"
          placeholder="GitHub token with read access"
          value={token}
          onChange={(e) => { setToken(e.target.value); try { sessionStorage.setItem("rl:gh", e.target.value); } catch { /* private mode */ } }}
          aria-label="GitHub token"
        />
        <p>The token stays in this tab and goes only to api.github.com. Private files are read from the diff alone.</p>
      </details>
    </section>
  );
}
