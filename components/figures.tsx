import { Iso } from "@/components/iso";
import type { Item, Tone } from "@/lib/iso";
import { stack } from "@/lib/iso";

const tether = (x0: number, x1: number, y: number, z: number): Item => ({ box: { x: (x0 + x1) / 2, y, z, w: Math.abs(x1 - x0), h: 0.12, d: 0.12 }, tone: "red" });
const tetherZ = (z0: number, z1: number, y: number, x: number): Item => ({ box: { x, y, z: (z0 + z1) / 2, w: 0.12, h: 0.12, d: Math.abs(z1 - z0) }, tone: "red" });

const BASE_H = 0.4;
const PANEL = { w: 2.8, h: 2.2, d: 0.16 };

/** A pad for one surface to stand on, named by its label. */
const pad = (x: number, z: number, label: string): Item => ({ box: { x, y: 0, z, w: 3, h: BASE_H, d: 3 }, tone: "ctx", label });

/** An upright screen standing on a pad, and the rows drawn on its front face from the top down. */
function screen(x: number, z: number, tone: Tone, rows: { at: number; len: number; tone: Tone }[][], bar?: Tone): Item[] {
  const y = BASE_H / 2 + PANEL.h / 2;
  const front = z + PANEL.d / 2 + 0.04;
  const left = x - PANEL.w / 2 + 0.3;
  const items: Item[] = [{ box: { x, y, z, ...PANEL }, tone }];
  if (bar) items.push({ box: { x, y: y + PANEL.h / 2 - 0.17, z: front, w: PANEL.w, h: 0.34, d: 0.08 }, tone: bar });
  const top = y + PANEL.h / 2 - (bar ? 0.62 : 0.38);
  rows.forEach((row, i) =>
    row.forEach((r) => items.push({ box: { x: left + r.at + r.len / 2, y: top - i * 0.34, z: front, w: r.len, h: 0.16, d: 0.08 }, tone: r.tone })),
  );
  return items;
}

/** Pages lying flat on a pad, the top one with lines of text and one red line: a review exported as a prompt. */
function pages(x: number, z: number): Item[] {
  const items: Item[] = [0, 1, 2].map((k) => ({ box: { x: x - 0.12 * k, y: BASE_H / 2 + 0.07 + 0.14 * k, z: z + 0.12 * k, w: 2.2, h: 0.12, d: 2.4 }, tone: "card" }));
  const y = BASE_H / 2 + 0.07 + 0.28 + 0.09;
  [1.5, 1.1, 1.6, 0.9].forEach((len, i) =>
    items.push({ box: { x: x - 0.24 - 0.85 + len / 2, y, z: z + 0.24 - 0.75 + i * 0.5, w: len, h: 0.06, d: 0.2 }, tone: i === 2 ? "red" : "ctx" }),
  );
  return items;
}

/** Docs: one engine, four ways in. The engine reads the file and strikes the flagged line; each surface wears what it is. */
export function WaysIn({ rules }: { rules: number }) {
  const engine: Item = { box: { x: 0, y: 0, z: 0, w: 4, h: 1, d: 4 }, tone: "flag", label: `Engine, ${rules} rules` };
  const file = stack(
    [{ len: 12, indent: 0, kind: "ctx" }, { len: 16, indent: 2, kind: "add" }, { len: 14, indent: 2, kind: "flag" }, { len: 9, indent: 0, kind: "ctx" }],
    { x: -1.7, y: 0.5 + 0.21 + 1.14, z: 0.6 }, { perChar: 0.22, min: 1.4, max: 3.6 }, 1.1,
  );
  const items: Item[] = [
    engine, ...file,
    pad(-6.5, 0, "Web app"),
    ...screen(-6.5, -0.4, "card", [[{ at: 0, len: 1.1, tone: "ctx" }], [{ at: 0.3, len: 1.4, tone: "add" }], [{ at: 0.3, len: 1.2, tone: "red" }], [{ at: 0, len: 0.7, tone: "ctx" }]], "ink"),
    pad(0, -6.5, "CLI"),
    ...screen(0, -6.9, "term", [[{ at: 0, len: 0.22, tone: "red" }, { at: 0.36, len: 1.4, tone: "term-ink" }], [{ at: 0, len: 1.9, tone: "term-ink" }], [{ at: 0, len: 1.3, tone: "flag" }], [{ at: 0, len: 0.22, tone: "red" }]]),
    pad(6.5, 0, "API"),
    ...screen(6.5, -0.4, "card", [[{ at: 0, len: 0.5, tone: "red" }, { at: 0.64, len: 1.0, tone: "ctx" }], [{ at: 0.3, len: 0.5, tone: "red" }, { at: 0.94, len: 0.8, tone: "ctx" }], [{ at: 0.3, len: 0.5, tone: "red" }, { at: 0.94, len: 0.6, tone: "add" }], [{ at: 0, len: 0.5, tone: "red" }, { at: 0.64, len: 0.9, tone: "ctx" }]]),
    pad(0, 6.5, "Agents"),
    ...pages(0, 6.5),
    tether(-5, -2, -0.1, 0), tether(2, 5, -0.1, 0), tetherZ(-5, -2, -0.1, 0), tetherZ(2, 5, -0.1, 0),
  ];
  return <Iso className="ways-iso" items={items} label={`One engine with ${rules} rules behind four ways in: the web app, the CLI, the API and agent files`} />;
}

/** Home: a change goes in, gets read in full with its flags struck, and comes out as comments. */
export function Pipeline() {
  const change: Item = { box: { x: -8, y: 0, z: 0, w: 2.6, h: 0.5, d: 2.6 }, tone: "ctx" };
  const file = stack(
    [{ len: 22, indent: 0, kind: "ctx" }, { len: 30, indent: 2, kind: "add" }, { len: 26, indent: 2, kind: "flag" }, { len: 18, indent: 2, kind: "add" }, { len: 12, indent: 0, kind: "ctx" }],
    { x: -2.2, y: 0, z: 0 }, { perChar: 0.15, min: 1.2, max: 5 },
  );
  const card: Item[] = [
    { box: { x: 7.4, y: -0.2, z: 0, w: 2.8, h: 0.3, d: 2.2 }, tone: "card" },
    { box: { x: 7.4, y: 0.2, z: 0, w: 2.8, h: 0.3, d: 2.2 }, tone: "card" },
    { box: { x: 6.25, y: 0.42, z: 0, w: 0.5, h: 0.14, d: 2.2 }, tone: "red" },
  ];
  return (
    <Iso
      className="pipeline-iso"
      items={[change, tether(-6.7, -2.4, 0, 0), ...file, tether(3.0, 6.0, 0, 0), ...card]}
      label="A change, then the file read in full with a flagged line struck in red, then the findings as comments"
      pad={0.4}
    />
  );
}
