/**
 * The hero object: a file drawn as a stack of code-line slabs, some added, some flagged, with a comment card beside
 * the first flag. The SVG poster and the three.js scene both draw from this, so the still frame and the live scene match.
 *
 * Units are world units. x runs along a line of code, y up the stack, z across a slab.
 */
export type SlabKind = "ctx" | "add" | "flag";
export type Box = { x: number; y: number; z: number; w: number; h: number; d: number };
export type Slab = Box & { kind: SlabKind; line: number };

const KINDS: SlabKind[] = ["ctx", "add", "add", "flag", "add", "ctx", "add", "flag", "ctx", "ctx"];
const WIDTHS = [4.4, 5.8, 4.6, 6.6, 5.2, 3.4, 6.0, 6.4, 4.2, 2.8];
export const SLAB_H = 0.42;
export const SLAB_GAP = 0.34;
export const SLAB_D = 2.4;
export const LEFT = -3.6;

export const SLABS: Slab[] = KINDS.map((kind, i) => ({
  kind,
  line: i,
  w: WIDTHS[i],
  h: SLAB_H,
  d: SLAB_D,
  x: LEFT + WIDTHS[i] / 2,
  y: ((KINDS.length - 1) / 2 - i) * (SLAB_H + SLAB_GAP),
  z: 0,
}));

/** The red line struck across the front face of each flagged slab, a little longer than the slab. */
export const STRIKES: Box[] = SLABS.filter((s) => s.kind === "flag").map((s) => ({
  x: LEFT + (s.w + 0.9) / 2 - 0.45,
  y: s.y,
  z: SLAB_D / 2 + 0.07,
  w: s.w + 0.9,
  h: 0.13,
  d: 0.12,
}));

const FIRST_FLAG = SLABS.find((s) => s.kind === "flag")!;
/** The comment card that floats beside the first flagged line. */
export const CARD: Box = { x: 6.4, y: FIRST_FLAG.y, z: 1.2, w: 3.4, h: 0.26, d: 2.2 };
export const FLAG_LINES = SLABS.filter((s) => s.kind === "flag").map((s) => s.line);
const TETHER_FROM = LEFT + FIRST_FLAG.w + 0.45;
const TETHER_TO = CARD.x - CARD.w / 2;
/** The tether from the end of the struck line to its card. */
export const TETHER: Box = { x: (TETHER_FROM + TETHER_TO) / 2, y: FIRST_FLAG.y, z: SLAB_D / 2 + 0.07, w: TETHER_TO - TETHER_FROM, h: 0.08, d: 0.08 };

/** Isometric projection shared with the three.js camera at (1, 1, 1): screen right and screen up, in world units. */
export function iso(x: number, y: number, z: number): [number, number] {
  return [(x - z) / Math.SQRT2, -(-x + 2 * y - z) / Math.sqrt(6)];
}

export const BOXES: Box[] = [...SLABS, ...STRIKES, TETHER, CARD];

/** The projected extents of the whole object, padded: the poster's viewBox and the camera's frustum. */
export const FRAME = (() => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const b of BOXES) {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) for (const dz of [-1, 1]) {
      const [sx, sy] = iso(b.x + (dx * b.w) / 2, b.y + (dy * b.h) / 2, b.z + (dz * b.d) / 2);
      minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
    }
  }
  const pad = 0.5;
  return { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
})();
