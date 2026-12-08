import { type Item, type Tone, faces, frame, labelPoint, sorted } from "@/lib/iso";

const FILL: Record<Tone, [string, string, string]> = {
  ctx: ["var(--cel-ctx)", "var(--cel-ctx-2)", "var(--cel-ctx-3)"],
  add: ["var(--cel-add)", "var(--cel-add-2)", "var(--cel-add-3)"],
  flag: ["var(--cel-flag)", "var(--cel-flag-2)", "var(--cel-flag-3)"],
  red: ["var(--red)", "var(--cel-red-2)", "var(--cel-red-3)"],
  card: ["var(--raise)", "var(--cel-ctx-2)", "var(--cel-ctx-3)"],
  ink: ["var(--cel-ink)", "var(--cel-ink)", "var(--cel-ink)"],
};

/**
 * Draws boxes as a flat, cel-shaded isometric figure: three tones per box and ink edges. Static SVG, no script.
 * Labels are drawn upright in screen space, beside the box they name.
 */
export function Iso({ items, label, className, pad = 0.5 }: { items: Item[]; label: string; className?: string; pad?: number }) {
  const f = frame(items, pad);
  const labelled = items.filter((i) => i.label);
  const extraH = labelled.length ? 1.1 : 0;
  return (
    <svg className={className} viewBox={`${f.x} ${f.y} ${f.w} ${f.h + extraH}`} role="img" aria-label={label}>
      <g stroke="var(--cel-ink)" strokeWidth={0.045} strokeLinejoin="round">
        {sorted(items).map((it, k) => {
          const [top, side, front] = faces(it.box);
          const [a, b, c] = FILL[it.tone];
          return (
            <g key={k}>
              <polygon points={top} fill={a} />
              <polygon points={side} fill={b} />
              <polygon points={front} fill={c} />
            </g>
          );
        })}
      </g>
      {labelled.map((it, k) => {
        const [x, y] = labelPoint(it.box);
        return (
          <text key={k} x={x} y={y + 0.8} className="iso-label" fontSize={0.56} fill="var(--ink)" textAnchor="middle">
            {it.label}
          </text>
        );
      })}
    </svg>
  );
}
