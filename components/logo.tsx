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
