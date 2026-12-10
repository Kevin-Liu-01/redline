"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";

/* How long the button says "Copied" after a copy. */
const CONFIRM_MS = 2200;

/** Copies the prompt that has a coding agent install redline and run it on its own work; the label confirms for a moment. */
export function AgentStart({ prompt, className = "btn" }: { prompt: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setDone(true);
      setTimeout(() => setDone(false), CONFIRM_MS);
    } catch {
      // The browser refused the clipboard, so show the prompt where it can be copied by hand.
      window.prompt("Copy this prompt into your coding agent", prompt);
    }
  };
  return (
    <button className={`${className} agent-start`} onClick={copy} title="Copies a setup prompt for Claude Code, Codex, Cursor or any coding agent">
      <Icon name={done ? "check" : "c-agents"} className={done ? "icon" : "cicon"} />
      {done ? "Copied. Paste it into your agent" : "Setup for Agents"}
      {done ? null : <Icon name="copy" className="icon as-copy" />}
    </button>
  );
}
