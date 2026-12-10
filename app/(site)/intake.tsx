"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Loader } from "@/components/loader";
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
        if (!LOOKS_LIKE_DIFF.test(t)) throw new Error("Not a diff or a pull request link.");
        changes.push({ title: "Pasted diff", diff: t });
      }
      if (!changes.length) throw new Error("Drop a .diff, or paste a diff or a pull request link.");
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
      <div className="pill">
        <textarea
          className="pill-input"
          rows={text.includes("\n") ? 6 : 1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !text.includes("\n"))) { e.preventDefault(); run({ text }); } }}
          placeholder="Pull request link or diff"
          aria-label="Pull request links or a diff"
          spellCheck={false}
        />
        <button className="btn red pill-go" disabled={busy} onClick={() => run({ text })}>
          {busy ? "Reading" : "Review"}
        </button>
      </div>
      <div className="drop-meta">
        <button className="meta-link" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="c-files" className="cicon" />Files</button>
        <input ref={fileRef} type="file" accept=".diff,.patch,.txt,text/plain" multiple hidden onChange={(e) => run({ files: [...(e.target.files ?? [])] })} />
        <a className="meta-link" href="/review?demo"><Icon name="c-eye" className="cicon" />Demo</a>
        <details className="token">
          <summary className="meta-link"><Icon name="c-key" className="cicon" />Token</summary>
          <input
            className="field mono"
            type="password"
            autoComplete="off"
            placeholder="GitHub token"
            value={token}
            onChange={(e) => { setToken(e.target.value); try { sessionStorage.setItem("rl:gh", e.target.value); } catch { /* private mode */ } }}
            aria-label="GitHub token"
          />
        </details>
      </div>
      {busy && status && !status.err ? (
        <div className="status"><Loader label={status.msg} small /></div>
      ) : (
        <div className={`status${status?.err ? " err" : ""}`} role={status?.err ? "alert" : "status"}>{status?.msg ?? ""}</div>
      )}
    </section>
  );
}
