"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";

/** A one-line command with a copy button that says so for a moment after you press it. */
export function CopyLine({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* clipboard blocked */ }
  };
  return (
    <div className="copy-line">
      <code>{text}</code>
      <button onClick={copy} aria-label={done ? "Copied" : "Copy the install command"}><Icon name={done ? "check" : "copy"} /></button>
    </div>
  );
}
