"use client";

import { Icon } from "@/components/icon";

/* Shares the viewer's storage key, so a choice made in either place holds in both. CSS shows the sun in dark. */
export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    // Every control recolors at once; skip their colour transitions for the frame the new theme lands in.
    root.classList.add("restyling");
    root.dataset.theme = dark ? "light" : "dark";
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("restyling")));
    try { localStorage.setItem("rl:theme", JSON.stringify(root.dataset.theme)); } catch { /* private mode */ }
  };
  return (
    <button className="tt tt-sq theme-tt" onClick={toggle} aria-label="Toggle theme" title="Theme">
      <Icon name="moon" className="icon i-moon" />
      <Icon name="sun" className="icon i-sun" />
    </button>
  );
}
