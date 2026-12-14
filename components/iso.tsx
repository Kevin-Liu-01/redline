import { type Item, type Tone, faces, frame, labelPoint, sorted } from "@/lib/iso";

const FILL: Record<Tone, string> = {
  ctx: "var(--cel-ctx)",
  add: "var(--cel-add)",
  flag: "var(--cel-flag)",
  red: "var(--red)",
  card: "var(--raise)",
  ink: "var(--cel-ink)",
  term: "var(--cel-term)",
  "term-ink": "var(--cel-term-ink)",
};
// Faces that turn from the light are printed with Ben-Day dots over the same fill, the way a comic shades.
const DOTS = { side: { r: 0.06, gap: 0.26, o: 0.32 }, front: { r: 0.085, gap: 0.24, o: 0.48 } };
const SHADOW = 0.16;
const EDGE = 0.07;
const CHAR_W = 0.58;

function idFor(label: string): string {
  let h = 0;
  for (const c of label) h = (h * 31 + c.charCodeAt(0)) | 0;
  return `iso${(h >>> 0).toString(36)}`;
}

/** A label as comic lettering on a tilted ink tab. */
function Tab({ x, y, text, size, anchor }: { x: number; y: number; text: string; size: number; anchor: "middle" | "end" }) {
  const w = text.length * size * CHAR_W + size * 0.9;
  const h = size * 1.55;
  const x0 = anchor === "middle" ? x - w / 2 : x - w;
  return (
    <g transform={`rotate(-3 ${x} ${y})`}>
      <rect x={x0} y={y - h * 0.68} width={w} height={h} fill="var(--cap)" />
      <text x={x0 + w / 2} y={y} className="iso-label" fontSize={size} fill="var(--cap-ink)" textAnchor="middle">{text}</text>
    </g>
  );
}

/**
 * Draws boxes as a flat isometric comic panel: one fill per box, Ben-Day dots on the faces turned from the light,
 * heavy ink edges and a print shadow set off down and right. Static SVG, no script. Labels are lettered on ink tabs.
 */
export function Iso({ items, label, className, pad = 0.5 }: { items: Item[]; label: string; className?: string; pad?: number }) {
  const f = frame(items, pad + SHADOW);
  const id = idFor(label);
  const labelled = items.filter((i) => i.label);
  const left = labelled.some((i) => i.labelSide === "left");
  const extraH = labelled.some((i) => (i.labelSide ?? "under") === "under") ? 1.3 : 0;
  const extraTop = labelled.some((i) => i.labelSide === "above") ? 1.3 : 0;
  const extraW = left ? 5 : 0;
  const order = sorted(items);
  return (
    <svg className={className} viewBox={`${f.x - extraW} ${f.y - extraTop} ${f.w + extraW} ${f.h + extraH + extraTop}`} role="img" aria-label={label}>
      <defs>
        {(["side", "front"] as const).map((k) => (
          <pattern key={k} id={`${id}-${k}`} width={DOTS[k].gap} height={DOTS[k].gap} patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
            <circle cx={DOTS[k].gap / 2} cy={DOTS[k].gap / 2} r={DOTS[k].r} fill="var(--ci-k, #161514)" fillOpacity={DOTS[k].o} />
          </pattern>
        ))}
      </defs>
      <g transform={`translate(${SHADOW} ${SHADOW})`} fill="var(--ci-sh, #161514)" stroke="var(--ci-sh, #161514)" strokeWidth={EDGE} strokeLinejoin="round">
        {order.map((it, k) => (
          <g key={k} fillOpacity={it.alpha}>{faces(it.box).map((p, j) => <polygon key={j} points={p} />)}</g>
        ))}
      </g>
      <g stroke="var(--ci-k, #161514)" strokeWidth={EDGE} strokeLinejoin="round">
        {order.map((it, k) => {
          const [top, side, front] = faces(it.box);
          const fill = FILL[it.tone];
          const flat = it.tone === "ink" || it.tone === "term" || it.tone === "red";
          const b = it.box;
          // No dots on a thin panel's face (a screen, a page) or on parts too small to carry a pattern.
          const dotSide = !flat && b.w >= 0.3 && b.h * b.d >= 0.5;
          const dotFront = !flat && b.d >= 0.3 && b.w * b.h >= 0.5;
          return (
            <g key={k} fillOpacity={it.alpha}>
              <polygon points={top} fill={fill} />
              <polygon points={side} fill={fill} />
              {dotSide && <polygon points={side} fill={`url(#${id}-side)`} stroke="none" />}
              <polygon points={front} fill={fill} />
              {dotFront && <polygon points={front} fill={`url(#${id}-front)`} stroke="none" />}
              {flat && <polygon points={front} fill="var(--ci-sh, #161514)" fillOpacity={0.28} stroke="none" />}
              <polygon points={side} fill="none" />
              <polygon points={front} fill="none" />
            </g>
          );
        })}
      </g>
      {labelled.map((it, k) => {
        const side = it.labelSide ?? "under";
        const [x, y] = labelPoint(it.box, side);
        if (side === "left") return <Tab key={k} x={x - 0.5} y={y + 0.25} text={it.label!} size={Math.max(0.55, f.w * 0.042)} anchor="end" />;
        return <Tab key={k} x={x} y={side === "above" ? y - 0.55 : y + 0.95} text={it.label!} size={0.52} anchor="middle" />;
      })}
    </svg>
  );
}
