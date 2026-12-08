/**
 * Isometric figures built from boxes. Every 3D element on the site is one of these, drawn as flat cel-shaded SVG
 * (three tones per box plus ink edges), so pages stay static and cost no script. The homepage hero animates the same
 * model with three.js.
 */
import { type Box, iso } from "./scene-model";

export type Tone = "ctx" | "add" | "flag" | "red" | "card" | "ink";
export type Item = { box: Box; tone: Tone; label?: string };

export const LINE_H = 0.42;
export const LINE_GAP = 0.34;
export const SLAB_DEPTH = 2.4;

/** A file as a stack of slabs: one per line, width from its length and indent, struck through when flagged. */
export function stack(
  lines: { len: number; indent: number; kind: "ctx" | "add" | "flag" }[],
  at: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 },
  scale = { perChar: 0.16, min: 1.2, max: 7.5 },
  depth = SLAB_DEPTH,
): Item[] {
  const items: Item[] = [];
  const n = lines.length;
  lines.forEach((l, i) => {
    const w = Math.min(scale.max, Math.max(scale.min, l.len * scale.perChar));
    const x0 = at.x + l.indent * scale.perChar;
    const y = at.y + ((n - 1) / 2 - i) * (LINE_H + LINE_GAP);
    items.push({ box: { x: x0 + w / 2, y, z: at.z, w, h: LINE_H, d: depth }, tone: l.kind });
    if (l.kind === "flag") {
      const sw = w + 0.9;
      items.push({ box: { x: x0 - 0.45 + sw / 2, y, z: at.z + depth / 2 + 0.07, w: sw, h: 0.13, d: 0.12 }, tone: "red" });
    }
  });
  return items;
}

/** Text lines to slab specs. Blank lines become short gaps. */
export function linesFrom(text: string, flagged: Set<number>, otherKind: "ctx" | "add" = "ctx") {
  return text.split("\n").slice(0, 12).map((raw, i) => {
    const indent = raw.length - raw.trimStart().length;
    const len = raw.trim().length;
    return { len: len || 4, indent, kind: flagged.has(i + 1) ? ("flag" as const) : otherKind };
  });
}

export function frame(items: Item[], pad = 0.5) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const { box: b } of items) {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) for (const dz of [-1, 1]) {
      const [sx, sy] = iso(b.x + (dx * b.w) / 2, b.y + (dy * b.h) / 2, b.z + (dz * b.d) / 2);
      minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
    }
  }
  return { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
}

/** Painter's order for the camera at (1, 1, 1): far boxes first. */
export function sorted(items: Item[]): Item[] {
  return [...items].sort((a, b) => a.box.x + a.box.y + a.box.z - (b.box.x + b.box.y + b.box.z));
}

export function faces(b: Box): [string, string, string] {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.h / 2, y1 = b.y + b.h / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const poly = (pts: [number, number, number][]) => pts.map(([x, y, z]) => iso(x, y, z).map((v) => v.toFixed(3)).join(",")).join(" ");
  return [
    poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]),
    poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]),
    poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]),
  ];
}

/** Where a label sits on screen: centered under the box's lowest corner. */
export function labelPoint(b: Box): [number, number] {
  const [x] = iso(b.x, b.y, b.z);
  const [, y] = iso(b.x + b.w / 2, b.y - b.h / 2, b.z + b.d / 2);
  return [x, y];
}
