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

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:[ T].*)?$/;
const ISO_DATE = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[ T].*)?$/;

function toISO(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Convert a column of bank dates to YYYY-MM-DD, with null for any that can't be read.
 * Numeric dates are read as month/day unless the column proves otherwise
 * (a first number above 12), so the whole column is needed to decide.
 */
export function normalizeDates(values: string[]): (string | null)[] {
  const dayFirst = values.some(v => Number(NUMERIC_DATE.exec(v.trim())?.[1]) > 12);

  return values.map(raw => {
    const value = raw.trim();

    const iso = ISO_DATE.exec(value);
    if (iso) return toISO(+iso[1], +iso[2], +iso[3]);

    const numeric = NUMERIC_DATE.exec(value);
    if (numeric) {
      const [first, second] = [+numeric[1], +numeric[2]];
      const year = numeric[3].length === 2 ? 2000 + +numeric[3] : +numeric[3];
      return dayFirst ? toISO(year, second, first) : toISO(year, first, second);
    }

    // Written months, such as "Jan 15, 2024" or "15 Jan 2024"
    if (/[a-z]{3}/i.test(value) && /\b\d{4}\b/.test(value)) {
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) return toISO(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
    }
    return null;
  });
}
