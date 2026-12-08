"use client";

import { useEffect } from "react";

const W = 380, H = 250;

/**
 * Feeds open letter windows from the live proof: each frame the scene renders, open windows copy the region of the
 * print under their `--bp` point. Touch has no hover, so a tap toggles a window.
 */
export function WinFeed() {
  useEffect(() => {
    const wins = [...document.querySelectorAll<HTMLElement>(".win")];
    const dpr = Math.min(2, devicePixelRatio || 1);
    for (const w of wins) {
      const c = w.querySelector("canvas");
      if (c) { c.width = W * dpr; c.height = H * dpr; }
    }
    const open = (w: HTMLElement) => w.matches(":hover, :focus-visible") || w.classList.contains("open");
    const tap = (src: HTMLCanvasElement) => {
      for (const w of wins) {
        if (!open(w)) continue;
        const c = w.querySelector("canvas");
        const g = c?.getContext("2d");
        if (!c || !g) continue;
        const [bx, by] = getComputedStyle(w).getPropertyValue("--bp").trim().split(/\s+/).map((v) => parseFloat(v) / 100);
        const sw = Math.min(src.width, c.width), sh = Math.min(src.height, c.height);
        const sx = Math.max(0, Math.min(src.width - sw, bx * src.width - sw / 2));
        const sy = Math.max(0, Math.min(src.height - sh, by * src.height - sh / 2));
        g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
      }
    };
    const host = window as Window & { __proofTap?: (c: HTMLCanvasElement) => void };
    host.__proofTap = tap;
    const onTap = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const w = (e.target as HTMLElement).closest<HTMLElement>(".win");
      for (const x of wins) if (x !== w) x.classList.remove("open");
      w?.classList.toggle("open");
    };
    document.addEventListener("pointerup", onTap);
    return () => { if (host.__proofTap === tap) delete host.__proofTap; document.removeEventListener("pointerup", onTap); };
  }, []);
  return null;
}
