"use client";

import { Icon } from "@/components/icon";

/* Shares the viewer's storage key, so a choice made in either place holds in both. */
export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("rl:theme", JSON.stringify(root.dataset.theme)); } catch { /* private mode */ }
  };
  return (
    <button className="ibtn" onClick={toggle} aria-label="Toggle theme" title="Theme">
      <Icon name="moon" />
    </button>
  );
}
