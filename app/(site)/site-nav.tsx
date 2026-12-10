"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Icon } from "@/components/icon";
import { ThemeToggle } from "./theme-toggle";

/*
 * The header's tabs share one sheet. A chip slides under whichever tab the pointer is on, the page you are on prints
 * in ink, and the demo is the one red tab.
 */
export function SiteNav({ repo, rules }: { repo: string; rules: number }) {
  const path = usePathname();
  const on = (href: string) => (path === href || path.startsWith(`${href}/`) ? "page" : undefined);
  const hl = useRef<HTMLSpanElement>(null);

  const slide = (e: React.PointerEvent) => {
    const tab = (e.target as Element).closest<HTMLElement>(".tt");
    const el = hl.current;
    if (!tab || !el || !tab.parentElement?.classList.contains("tt-strip")) return;
    const first = el.style.opacity !== "1";
    el.style.transition = first ? "none" : "";
    el.style.width = `${tab.offsetWidth}px`;
    el.style.transform = `translateX(${tab.offsetLeft}px)`;
    el.style.opacity = "1";
  };
  const hide = () => { if (hl.current) hl.current.style.opacity = "0"; };

  return (
    <nav className="tabs-top" aria-label="Main">
      <div className="tt-strip" onPointerOver={slide} onPointerLeave={hide}>
        <span className="tt-hl" ref={hl} aria-hidden="true" />
        <Link href="/rules" className="tt" aria-current={on("/rules")}>Rules<span className="tt-n num">{rules}</span></Link>
        <Link href="/docs" className="tt" aria-current={on("/docs")}>Docs</Link>
        <a href={repo} className="tt" aria-label="GitHub repository"><Icon name="github" /><span className="wide">GitHub</span></a>
        <ThemeToggle />
      </div>
      <a href="/review?demo" className="tt tt-go"><Icon name="c-eye" className="cicon" /><span className="wide">Try the demo</span><span className="tt-k" aria-hidden="true">→</span></a>
    </nav>
  );
}
