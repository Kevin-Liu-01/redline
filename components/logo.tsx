/*
 * The redline mark: a lowercase r on a tilted ink tile, whose arm turns red and runs out past the tile as the line.
 * Built on a 44 × 32 grid: tile 26 square turned 5°, stem 6 wide, shoulder radius 7, arm 6 thick on the x-height.
 * The viewer (src/redline/site/app.js) and the favicon (app/icon.svg) draw the same shapes.
 */
export function LogoMark({ className = "logo-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 44 32" aria-hidden="true">
      <rect className="lm-tile" x="2" y="3" width="26" height="26" rx="1.5" transform="rotate(-5 15 16)" />
      <path className="lm-r" d="M8 26V17A7 7 0 0 1 15 10H18V16H16A2 2 0 0 0 14 18V26Z" />
      <rect className="lm-line" x="18" y="10" width="25" height="6" />
    </svg>
  );
}

/*
 * The redline wordmark, drawn rather than set: geometric lowercase on a 101 × 28 grid. Strokes are 4.4 wide on an
 * x-height of 15, bowls are circles, the r's shoulder matches the mark's, and the tops of d and l are cut on a slant.
 * The i is the red line: a red stem under a red dot turned like the mark's tile. Ink follows currentColor.
 */
export function Wordmark({ className = "wordmark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 101 28" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="4.4">
        <path d="M2.2 26V18.5a5.3 5.3 0 0 1 5.3-5.3H10.6" />
        <path d="M16.4 18.5H27A5.3 5.3 0 1 0 25.76 21.91" />
        <path d="M45.6 18.5a5.3 5.3 0 1 1-10.6 0a5.3 5.3 0 1 1 10.6 0" />
        <path d="M69.6 26V18.5a5.3 5.3 0 0 1 10.6 0V26" />
        <path d="M88.2 18.5H98.8A5.3 5.3 0 1 0 97.56 21.91" />
      </g>
      <path fill="currentColor" d="M43.4 4.2L47.8 2V26H43.4ZM51.4 4.2L55.8 2V26H51.4Z" />
      <g className="wm-i">
        <rect x="59.4" y="11" width="4.4" height="15" />
        <rect className="wm-dot" x="59" y="2.4" width="5.2" height="5.2" />
      </g>
    </svg>
  );
}
