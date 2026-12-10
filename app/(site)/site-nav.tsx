"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icon";
import { ThemeToggle } from "./theme-toggle";

/* The header's tabs are cut out like small comic panels, each at its own slant. The page you are on prints in ink, and the demo is the one red panel. */
export function SiteNav({ repo, rules }: { repo: string; rules: number }) {
  const path = usePathname();
  const on = (href: string) => (path === href || path.startsWith(`${href}/`) ? "page" : undefined);

  return (
    <nav className="tabs-top" aria-label="Main">
      <div className="tt-strip">
        <Link href="/rules" className="tt" aria-current={on("/rules")}>Rules<span className="tt-n num">{rules}</span></Link>
        <Link href="/docs" className="tt" aria-current={on("/docs")}>Docs</Link>
        <a href={repo} className="tt" aria-label="GitHub repository"><Icon name="github" /><span className="wide">GitHub</span></a>
        <ThemeToggle />
      </div>
      <a href="/review?demo" className="tt tt-go"><Icon name="c-eye" className="cicon" /><span className="wide">Try the demo</span><span className="tt-k" aria-hidden="true">→</span></a>
    </nav>
  );
}
