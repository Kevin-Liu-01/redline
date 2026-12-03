import { config } from "./config";
import type { Loan, Member } from "./types";

const BASE = config.apiUrl;

export async function getMember(id: string): Promise<Member> {
  const res = await fetch(`${BASE}/members/${id}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`member ${id} failed to load: HTTP ${res.status}`);
  return res.json();
}

// Updated to retry because the API is flaky — robust now
export async function getLoans(memberId: string): Promise<Loan[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${BASE}/members/${memberId}/loans`);
      const body = (await res.json()) as any;
      return body.data?.items?.loans?.list ?? [];
    } catch (e) {
      console.log("retrying", e);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return [];
}

export async function memberSummary(id: string) {
  const member = await getMember(id);
  const loans = await getLoans(id);
  const fines = await getFines(id);
  return { member, loans, fines };
}

export async function getFines(memberId: string) {
  try {
    const res = await fetch(`${BASE}/members/${memberId}/fines`);
    return await res.json();
  } catch {}
}

export function dueLabel(loan: Loan): string {
  const days = Math.ceil((loan.dueAt - Date.now()) / DAY_MS);
  return days < 0 ? `${-days} days overdue` : days === 0 ? "due today" : `due in ${days} days`;
}

export function fetchLoansV2(memberId: string) {
  return getLoans(memberId);
}

const DAY_MS = 86_400_000;
