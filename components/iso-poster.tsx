import { type Box, CARD, FRAME, SLABS, STRIKES, TETHER, iso } from "@/lib/scene-model";

type Tone = { top: string; side: string; front: string };
const TONES: Record<string, Tone> = {
  ctx: { top: "var(--cel-ctx)", side: "var(--cel-ctx-2)", front: "var(--cel-ctx-3)" },
  add: { top: "var(--cel-add)", side: "var(--cel-add-2)", front: "var(--cel-add-3)" },
  flag: { top: "var(--cel-flag)", side: "var(--cel-flag-2)", front: "var(--cel-flag-3)" },
  red: { top: "var(--red)", side: "var(--cel-red-2)", front: "var(--cel-red-3)" },
  card: { top: "var(--raise)", side: "var(--cel-ctx-2)", front: "var(--cel-ctx-3)" },
};

function faces(b: Box, tone: Tone, key: string) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.h / 2, y1 = b.y + b.h / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const poly = (pts: [number, number, number][]) => pts.map(([x, y, z]) => iso(x, y, z).map((v) => v.toFixed(3)).join(",")).join(" ");
  return (
    <g key={key}>
      <polygon points={poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]])} fill={tone.top} />
      <polygon points={poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]])} fill={tone.side} />
      <polygon points={poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])} fill={tone.front} />
    </g>
  );
}

/** The still frame of the hero object: same model and projection as the live scene, drawn as flat cel-shaded polygons. */
export function IsoPoster({ className }: { className?: string }) {
  const items: [Box, Tone, string][] = [
    ...SLABS.map((s) => [s, TONES[s.kind], `s${s.line}`] as [Box, Tone, string]),
    ...STRIKES.map((s, i) => [s, TONES.red, `r${i}`] as [Box, Tone, string]),
    [TETHER, TONES.red, "t"],
    [CARD, TONES.card, "c"],
  ];
  items.sort((a, b) => a[0].x + a[0].y + a[0].z - (b[0].x + b[0].y + b[0].z));
  return (
    <svg className={className} viewBox={`${FRAME.x} ${FRAME.y} ${FRAME.w} ${FRAME.h}`} role="img" aria-label="A file drawn as a stack of code lines, with a red line struck through two flagged lines and a comment card beside one">
      <g stroke="var(--cel-ink)" strokeWidth="0.045" strokeLinejoin="round">
        {items.map(([b, t, k]) => faces(b, t, k))}
      </g>
    </svg>
  );
}
