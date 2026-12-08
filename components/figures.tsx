import { Iso } from "@/components/iso";
import type { Item } from "@/lib/iso";
import { stack } from "@/lib/iso";

const tether = (x0: number, x1: number, y: number, z: number): Item => ({ box: { x: (x0 + x1) / 2, y, z, w: Math.abs(x1 - x0), h: 0.12, d: 0.12 }, tone: "red" });
const tetherZ = (z0: number, z1: number, y: number, x: number): Item => ({ box: { x, y, z: (z0 + z1) / 2, w: 0.12, h: 0.12, d: Math.abs(z1 - z0) }, tone: "red" });

/** Docs: one engine, four ways in. Each block is a surface; the tethers are the calls into the engine. */
export function WaysIn({ rules }: { rules: number }) {
  const items: Item[] = [
    { box: { x: 0, y: 0, z: 0, w: 3.2, h: 1.5, d: 3.2 }, tone: "flag", label: `Engine, ${rules} rules` },
    { box: { x: -6, y: 0, z: 0, w: 2.4, h: 0.6, d: 2.4 }, tone: "ctx", label: "Web app" },
    { box: { x: 6, y: 0, z: 0, w: 2.4, h: 0.6, d: 2.4 }, tone: "ctx", label: "API" },
    { box: { x: 0, y: 0, z: -6, w: 2.4, h: 0.6, d: 2.4 }, tone: "ctx", label: "CLI" },
    { box: { x: 0, y: 0, z: 6, w: 2.4, h: 0.6, d: 2.4 }, tone: "card", label: "Agents" },
    tether(-4.8, -1.6, 0, 0), tether(1.6, 4.8, 0, 0), tetherZ(-4.8, -1.6, 0, 0), tetherZ(1.6, 4.8, 0, 0),
  ];
  return <Iso className="ways-iso" items={items} label={`One engine with ${rules} rules behind four ways in: the web app, the API, the CLI and agent files`} />;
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
