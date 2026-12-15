"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";

const LW = 300, LH = 200;

/** The loupe for page titles, after the homepage one: it magnifies a still of the proof print under the letter, and a click opens the demo review. */
export function PageLens({ src }: { src: string }) {
  const lens = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.src = src;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const c = canvas.current;
    if (c) { c.width = LW * dpr; c.height = LH * dpr; }
    const s = { x: 0, y: 0, tx: 0, ty: 0, u: 0.5, v: 0.5, raf: 0, shown: false };
    const draw = () => {
      const g = c?.getContext("2d");
      if (!g || !c || !img.naturalWidth) return;
      const sw = Math.min(img.naturalWidth, c.width), sh = Math.min(img.naturalHeight, c.height);
      const sx = Math.max(0, Math.min(img.naturalWidth - sw, s.u * img.naturalWidth - sw / 2));
      const sy = Math.max(0, Math.min(img.naturalHeight - sh, s.v * img.naturalHeight - sh / 2));
      g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    };
    const follow = () => {
      s.x += (s.tx - s.x) * 0.22; s.y += (s.ty - s.y) * 0.22;
      if (lens.current) lens.current.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`;
      draw();
      s.raf = s.shown ? requestAnimationFrame(follow) : 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const over = (e.target as HTMLElement).closest?.(".page-head .win");
      const pad = 22;
      s.tx = e.clientX + pad + LW > innerWidth - 8 ? e.clientX - pad - LW : e.clientX + pad;
      s.ty = e.clientY + pad + LH > innerHeight - 8 ? e.clientY - pad - LH : e.clientY + pad;
      const r = over?.closest(".page-head")?.getBoundingClientRect();
      if (r) { s.u = (e.clientX - r.left) / r.width; s.v = (e.clientY - r.top) / r.height; }
      if (over && !s.shown) {
        s.shown = true; s.x = s.tx; s.y = s.ty; setShown(true);
        if (!s.raf) s.raf = requestAnimationFrame(follow);
      } else if (!over && s.shown) {
        s.shown = false; setShown(false);
      }
    };
    const go = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.(".page-head .win") && location.assign("/review?demo");
    const onClick = (e: MouseEvent) => { go(e.target); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { if (go(e.target)) e.preventDefault(); } };
    addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(s.raf);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [src]);

  return (
    <div ref={lens} className={`lens${shown ? " on" : ""}`} aria-hidden="true">
      <canvas ref={canvas} />
      <i className="brk tl" /><i className="brk tr" /><i className="brk bl" /><i className="brk br" />
      <span className="lens-hint"><Icon name="arrow-square-out" />Demo review</span>
    </div>
  );
}
