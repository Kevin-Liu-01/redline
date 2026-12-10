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
 * The redline wordmark, drawn rather than set: geometric lowercase on a 100.2 × 28 grid. Strokes are 4 wide on an
 * x-height of 17 and bowls are circles. The e's crossbar is thinner and sits low so both counters stay open. The r's
 * shoulder matches the mark's, and the tops of d and l are cut on a slant.
 * The i is the red line: a red stem under a red dot turned like the mark's tile. Ink follows currentColor.
 */
export function Wordmark({ className = "wordmark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100.2 28" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="4">
        <path d="M2 26V17.5a6.5 6.5 0 0 1 6.5-6.5H11.6" />
        <path d="M28.6 17.5A6.5 6.5 0 1 0 25.35 23.13" />
        <path d="M47.6 17.5a6.5 6.5 0 1 1-13 0a6.5 6.5 0 1 1 13 0" />
        <path d="M65.6 26V17.5a6.5 6.5 0 0 1 13 0V26" />
        <path d="M97.6 17.5A6.5 6.5 0 1 0 94.35 23.13" />
      </g>
      <path fill="currentColor" d="M15.6 16.8H30.45V19.4H15.6ZM45.6 4.2L49.6 2V26H45.6ZM51.6 4.2L55.6 2V26H51.6ZM84.6 16.8H99.45V19.4H84.6Z" />
      <g className="wm-i">
        <rect x="57.6" y="9" width="4" height="17" />
        <rect className="wm-dot" x="57.2" y="1.4" width="5.2" height="5.2" />
      </g>
    </svg>
  );
}
