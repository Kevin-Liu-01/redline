/* The comic loader from the viewer (src/redline/site/loader.css), for the site's own waits. app.js loaderHTML draws the same markup. */
const LINES = [58, 82, 44, 74, 66, 36];

export function Loader({ label, small = false }: { label: string; small?: boolean }) {
  return (
    <div className={`rl-load${small ? " sm" : ""}`} role="status">
      <div className="rl-sheet" aria-hidden="true" style={{ "--f": 3 } as React.CSSProperties}>
        {LINES.map((w, i) => (
          <i key={i} className={i === 3 ? "f" : undefined} style={{ "--w": `${w}%`, "--i": i } as React.CSSProperties} />
        ))}
        <b className="rl-stamp" />
      </div>
      <span className="rl-cap">
        <span>{label}</span>
        <span className="rl-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>
      </span>
    </div>
  );
}
