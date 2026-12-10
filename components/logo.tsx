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
 * The redline wordmark: 'redline' set in Redline Display, written here by scripts/display_font.py, so edit the face
 * there and rerun it. The i is the red line: a red stem under a red dot turned like the mark's tile. Ink follows
 * currentColor.
 */
export function Wordmark({ className = "wordmark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100.2 28" aria-hidden="true">
      <path fill="currentColor" d="M0 26H4V17.5C4 15.01 6.01 13 8.5 13H11.6V9H8.5C3.81 9 0 12.81 0 17.5ZM30.6 17.5C30.6 17.21 30.59 16.92 30.56 16.63C30.56 16.62 30.55 16.61 30.55 16.6C30.1 12.33 26.49 9 22.1 9C17.41 9 13.6 12.81 13.6 17.5C13.6 22.19 17.41 26 22.1 26C25.51 26 28.45 23.99 29.8 21.1H24.8C24.05 21.67 23.11 22 22.1 22C20.22 22 18.6 20.84 17.93 19.2H30.43C30.52 18.78 30.57 18.34 30.59 17.9C30.6 17.77 30.6 17.63 30.6 17.5ZM17.69 16.6C18.11 14.55 19.92 13 22.1 13C24.28 13 26.09 14.55 26.51 16.6H17.69ZM45.6 26H49.6V2L45.6 4.2V10.29C44.29 9.47 42.75 9 41.1 9C36.41 9 32.6 12.81 32.6 17.5C32.6 22.19 36.41 26 41.1 26C42.75 26 44.29 25.53 45.6 24.71ZM45.6 17.5C45.6 19.99 43.59 22 41.1 22C38.61 22 36.6 19.99 36.6 17.5C36.6 15.01 38.61 13 41.1 13C43.59 13 45.6 15.01 45.6 17.5ZM51.6 26H55.6V2L51.6 4.2ZM80.6 17.5C80.6 12.81 76.79 9 72.1 9C67.41 9 63.6 12.81 63.6 17.5V26H67.6V17.5C67.6 15.01 69.61 13 72.1 13C74.59 13 76.6 15.01 76.6 17.5V26H80.6ZM99.6 17.5C99.6 17.21 99.59 16.92 99.56 16.63C99.56 16.62 99.55 16.61 99.55 16.6C99.1 12.33 95.49 9 91.1 9C86.41 9 82.6 12.81 82.6 17.5C82.6 22.19 86.41 26 91.1 26C94.51 26 97.45 23.99 98.8 21.1H93.8C93.05 21.67 92.11 22 91.1 22C89.22 22 87.6 20.84 86.93 19.2H99.43C99.52 18.78 99.57 18.34 99.59 17.9C99.6 17.77 99.6 17.63 99.6 17.5ZM86.69 16.6C87.11 14.55 88.92 13 91.1 13C93.28 13 95.09 14.55 95.51 16.6H86.69Z" />
      <g className="wm-i">
        <rect x="57.6" y="9" width="4" height="17" />
        <rect className="wm-dot" x="57" y="1.4" width="5.2" height="5.2" />
      </g>
    </svg>
  );
}
