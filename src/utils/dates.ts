/**
 * Parse a transaction date as a local calendar day.
 * new Date('2024-03-01') means midnight UTC, which is Feb 29 in US time zones.
 */
export function parseLocalDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? new Date(+match[1], +match[2] - 1, +match[3]) : new Date(value);
}

/** Today's local date as YYYY-MM-DD. */
export function todayISO(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
