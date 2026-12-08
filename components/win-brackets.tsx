"use client";

import { useEffect } from "react";

/**
 * Fits each window letter's brackets to its ink, not its type box: the font's own metrics give where the glyph
 * actually starts and ends, so an 'o' and an 'f' get brackets the same distance from their edges.
 */
export function fitBrackets() {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return;
  for (const win of document.querySelectorAll<HTMLElement>(".win")) {
    const glyph = win.querySelector<HTMLElement>(".glyph");
    const text = glyph?.firstChild;
    if (!glyph || !text) continue;
    const cs = getComputedStyle(glyph);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = ctx.measureText(glyph.textContent ?? "");
    const range = document.createRange();
    range.selectNodeContents(text);
    const r = range.getBoundingClientRect();
    const w = win.getBoundingClientRect();
    const baseline = r.top + (r.height - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
    const left = r.left - m.actualBoundingBoxLeft, right = r.left + m.actualBoundingBoxRight;
    const top = baseline - m.actualBoundingBoxAscent, bottom = baseline + m.actualBoundingBoxDescent;
    win.style.setProperty("--bl", `${left - w.left}px`);
    win.style.setProperty("--bt", `${top - w.top}px`);
    win.style.setProperty("--bw", `${right - left}px`);
    win.style.setProperty("--bh", `${bottom - top}px`);
    win.classList.add("fitted");
  }
}

export function WinBrackets() {
  useEffect(() => {
    fitBrackets();
    document.fonts?.ready.then(fitBrackets);
    const ro = new ResizeObserver(() => fitBrackets());
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);
  return null;
}
