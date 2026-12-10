"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import hero from "@/app/_data/hero.json";
import { Icon } from "@/components/icon";

const LW = 300, LH = 200;
type Tap = (c: HTMLCanvasElement) => void;
type Flag = (typeof hero.flags)[number];

/* The source canvas is the proof band; the lens maps the pointer's place in the hero onto it, so moving pans the city. */
function blit(src: HTMLCanvasElement, dst: HTMLCanvasElement, u: number, v: number, zoom = 1) {
  const g = dst.getContext("2d");
  if (!g) return;
  const sw = Math.min(src.width, dst.width / zoom), sh = Math.min(src.height, dst.height / zoom);
  const sx = Math.max(0, Math.min(src.width - sw, u * src.width - sw / 2));
  const sy = Math.max(0, Math.min(src.height - sh, v * src.height - sh / 2));
  g.drawImage(src, sx, sy, sw, sh, 0, 0, dst.width, dst.height);
}

function marked(text: string, spans: number[][]) {
  if (!spans.length) return text;
  const hit = new Array(text.length).fill(false);
  for (const [a, b] of spans) for (let i = Math.max(0, a); i < Math.min(text.length, b); i++) hit[i] = true;
  const out: React.ReactNode[] = [];
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && hit[j] === hit[i]) j++;
    out.push(hit[i] ? <mark key={i}>{text.slice(i, j)}</mark> : text.slice(i, j));
    i = j;
  }
  return out;
}

/** A loupe that follows the cursor over the window letters; click it open into the review of that stretch of code. */
export function Lens() {
  const lens = useRef<HTMLDivElement>(null);
  const lensCanvas = useRef<HTMLCanvasElement>(null);
  const bigCanvas = useRef<HTMLCanvasElement>(null);
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const st = useRef({ x: 0, y: 0, tx: 0, ty: 0, u: 0.5, v: 0.5, pu: 0.5, pv: 0.5, raf: 0, shown: false, open: false, ox: 0, oy: 0 });

  const lines = useMemo(() => [...new Set(hero.flags.map((f) => f.line))].sort((a, b) => a - b), []);

  useEffect(() => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (lensCanvas.current) { lensCanvas.current.width = LW * dpr; lensCanvas.current.height = LH * dpr; }
    const s = st.current;
    const heroEl = document.querySelector<HTMLElement>("[data-proof-windows]");
    const follow = () => {
      s.x += (s.tx - s.x) * 0.22; s.y += (s.ty - s.y) * 0.22;
      if (lens.current) lens.current.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`;
      s.raf = s.shown ? requestAnimationFrame(follow) : 0;
    };
    const place = (e: PointerEvent) => {
      // Sit below and right of the cursor, flipping at the viewport edges.
      const pad = 22;
      s.tx = e.clientX + pad + LW > innerWidth - 8 ? e.clientX - pad - LW : e.clientX + pad;
      s.ty = e.clientY + pad + LH > innerHeight - 8 ? e.clientY - pad - LH : e.clientY + pad;
      const r = heroEl?.getBoundingClientRect();
      if (r) { s.u = (e.clientX - r.left) / r.width; s.v = (e.clientY - r.top) / r.height; }
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const over = (e.target as HTMLElement).closest?.(".win");
      place(e);
      if (over && !s.shown && !s.open) {
        s.shown = true; s.x = s.tx; s.y = s.ty; setShown(true);
        if (!s.raf) s.raf = requestAnimationFrame(follow);
      } else if (!over && s.shown) {
        s.shown = false; setShown(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      const w = (e.target as HTMLElement).closest?.<HTMLElement>(".win");
      if (!w) return;
      s.ox = e.clientX; s.oy = e.clientY; s.pu = 0.5; s.pv = 0.5;
      s.shown = false; setShown(false);
      s.open = true; setOpen(Number(w.dataset.win ?? 0) * 2 % lines.length);
    };
    const onKey = (e: KeyboardEvent) => {
      const w = (e.target as HTMLElement).closest?.<HTMLElement>(".win");
      if (w && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); s.ox = innerWidth / 2; s.oy = innerHeight / 2; s.open = true; setOpen(Number(w.dataset.win ?? 0) * 2 % lines.length); }
    };
    // Each frame the proof renders, the lens and the open panel copy their part of it.
    const tap: Tap = (src) => {
      if (s.shown && lensCanvas.current) blit(src, lensCanvas.current, s.u, s.v);
      if (s.open && bigCanvas.current) blit(src, bigCanvas.current, s.pu, s.pv, 1);
    };
    const host = window as Window & { __proofTap?: Tap };
    host.__proofTap = tap;
    addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(s.raf);
      if (host.__proofTap === tap) delete host.__proofTap;
      removeEventListener("pointermove", onMove);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [lines.length]);

  const close = useCallback(() => { st.current.open = false; setOpen(null); }, []);
  // The scene flies its camera to the open flag's line; closing lets it drift again.
  useEffect(() => {
    const host = window as Window & { __proofFocus?: (line: number | null) => void };
    host.__proofFocus?.(open === null ? null : lines[open]);
  }, [open, lines]);
  useEffect(() => () => (window as Window & { __proofFocus?: (line: number | null) => void }).__proofFocus?.(null), []);

  useEffect(() => {
    if (open === null) return;
    const c = bigCanvas.current;
    // Layout size, not the rect: the panel is still scaling in when this runs.
    if (c) { const dpr = Math.min(2, devicePixelRatio || 1); c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight" || e.key === "j") setOpen((i) => (i === null ? i : (i + 1) % lines.length));
      if (e.key === "ArrowLeft" || e.key === "k") setOpen((i) => (i === null ? i : (i - 1 + lines.length) % lines.length));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close, lines.length]);

  const pan = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // The scene has centered the flagged line; the pointer only nudges the view around it.
    st.current.pu = 0.5 + 0.08 * ((e.clientX - r.left) / r.width - 0.5);
    st.current.pv = 0.5 + 0.08 * ((e.clientY - r.top) / r.height - 0.5);
  };

  const line = open === null ? 0 : lines[open];
  const from = Math.max(1, line - 4), to = Math.min(hero.lines.length, line + 5);
  const added = new Set(hero.added);
  const flagsOn = (n: number): Flag[] => hero.flags.filter((f) => f.line === n);

  return (
    <>
      <div ref={lens} className={`lens${shown ? " on" : ""}`} aria-hidden="true">
        <canvas ref={lensCanvas} />
        <i className="brk tl" /><i className="brk tr" /><i className="brk bl" /><i className="brk br" />
        <span className="lens-hint"><Icon name="arrows-out-line-vertical" />Open</span>
      </div>
      {open !== null && (
        <div className="lens-scrim" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div className="lens-panel" role="dialog" aria-modal="true" aria-label={`Review of ${hero.path}, line ${line}`} style={{ transformOrigin: `${st.current.ox}px ${st.current.oy}px` }}>
            <div className="lens-live">
              <canvas ref={bigCanvas} onPointerMove={pan} />
              <i className="brk tl" /><i className="brk tr" /><i className="brk bl" /><i className="brk br" />
            </div>
            <div className="lens-review">
              <div className="lr-head">
                <span className="lr-path">{hero.path}<b>:{line}</b></span>
                <span className="lr-nav">
                  <button className="ibtn" onClick={() => setOpen((open - 1 + lines.length) % lines.length)} aria-label="Previous flag"><Icon name="caret-up" /></button>
                  <span className="num">{open + 1}/{lines.length}</span>
                  <button className="ibtn" onClick={() => setOpen((open + 1) % lines.length)} aria-label="Next flag"><Icon name="caret-down" /></button>
                  <button className="ibtn" onClick={close} aria-label="Close"><Icon name="x" /></button>
                </span>
              </div>
              <div className="lr-code">
                {hero.lines.slice(from - 1, to).map((text, k) => {
                  const n = from + k;
                  const fl = flagsOn(n);
                  return (
                    <div key={n}>
                      <div className={`lr-row${added.has(n) ? " add" : ""}${fl.length ? " flag" : ""}${n === line ? " cur" : ""}`}>
                        <span className="lr-n">{n}</span>
                        <code>{marked(text, fl.flatMap((f) => f.spans))}</code>
                      </div>
                      {fl.length > 0 && (
                        <div className="lr-notes">
                          {fl.map((f) => (
                            <a key={f.rule} className={`lr-note ${f.severity}`} href={`/rules/${f.rule}`}>
                              <span className={`sev ${f.severity}`} />
                              <span><b>{f.title}.</b> {f.message.replace(/`/g, "")}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="lr-foot">
                <span className="lr-rules">{flagsOn(line).map((f) => <code key={f.rule}>{f.rule}</code>)}</span>
                <a className="btn red pill-go" href="/review?demo#search-api"><Icon name="arrow-square-out" />Full review</a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
