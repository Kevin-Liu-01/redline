import { Iso } from "@/components/iso";
import type { Item } from "@/lib/iso";
import { CARD, SLABS, STRIKES, TETHER } from "@/lib/scene-model";

const ITEMS: Item[] = [
  ...SLABS.map((s) => ({ box: s, tone: s.kind })),
  ...STRIKES.map((s) => ({ box: s, tone: "red" as const })),
  { box: TETHER, tone: "red" },
  { box: CARD, tone: "card" },
];

/** The still frame of the hero object: the same model and projection as the live three.js scene. */
export function IsoPoster({ className }: { className?: string }) {
  return <Iso items={ITEMS} className={className} label="A file drawn as a stack of code lines, with a red line struck through two flagged lines and a comment card beside one" />;
}
