import { config } from "./config";
import type { Loan, Member } from "./types";

const BASE = config.apiUrl;

export async function getMember(id: string): Promise<Member> {
  const res = await fetch(`${BASE}/members/${id}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`member ${id} failed to load: HTTP ${res.status}`);
  return res.json();
}

export async function getLoans(memberId: string): Promise<Loan[]> {
  const res = await fetch(`${BASE}/members/${memberId}/loans`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`loans for ${memberId} failed to load: HTTP ${res.status}`);
  return res.json();
}

export function dueLabel(loan: Loan): string {
  const days = Math.ceil((loan.dueAt - Date.now()) / DAY_MS);
  return days < 0 ? `${-days} days overdue` : `due in ${days} days`;
}

const DAY_MS = 86_400_000;
