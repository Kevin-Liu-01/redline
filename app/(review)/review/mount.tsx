"use client";

import { useEffect, useState } from "react";
import { Loader } from "@/components/loader";
import { loadReview } from "@/lib/store";

type Review = { manifest: unknown; details: unknown[] };
declare global {
  interface Window { MANIFEST?: unknown; REDLINE_PRELOAD?: unknown[]; REDLINE_ICONS?: string }
}

/** Hands the review to the shared viewer script, which builds its own interface in this document. */
export function Mount() {
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(true);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const demo = new URLSearchParams(location.search).has("demo");
      const [review, icons] = await Promise.all([
        demo ? fetch("/demo/review.json").then((r) => r.json() as Promise<Review>) : loadReview<Review>(),
        fetch("/viewer/icons.svg").then((r) => r.text()),
      ]);
      if (cancelled) return;
      if (!review) {
        setError("No review in this browser yet.");
        return;
      }
      window.MANIFEST = review.manifest;
      window.REDLINE_PRELOAD = review.details;
      window.REDLINE_ICONS = icons.replace("<svg ", '<svg style="display:none" aria-hidden="true" ');
      const s = document.createElement("script");
      s.src = "/viewer/app.js";
      s.onload = () => setOpening(false);
      document.body.appendChild(s);
    })().catch((e) => setError(e instanceof Error ? e.message : String(e)));
    return () => { cancelled = true; };
  }, []);
  if (!error) return opening ? <div style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center" }}><Loader label="Opening the review" /></div> : null;
  return (
    <div style={{ padding: 48, fontFamily: "system-ui", maxWidth: 560 }}>
      <p>{error}</p>
      <p>
        <a href="/">Start a review</a> or <a href="/review?demo">open the demo</a>.
      </p>
    </div>
  );
}
