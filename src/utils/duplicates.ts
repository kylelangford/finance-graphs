interface Fingerprinted {
  date: string;
  description: string;
  originalDescription?: string | null;
  amount: number | string;
}

/** Identity of a bank transaction. Uses the raw bank text, so AI cleaning doesn't change it. */
export function getFingerprint(t: Fingerprinted): string {
  const desc = (t.originalDescription || t.description || '').toLowerCase().trim();
  return `${t.date}|${desc}|${Number(t.amount).toFixed(2)}`;
}

/**
 * Split incoming transactions into new ones and duplicates by comparing counts.
 * Two identical rows against one existing copy yields one duplicate and one new,
 * so real repeat purchases are kept while re-importing a file adds nothing.
 * The first matching rows are the ones treated as duplicates.
 */
export function splitDuplicates<T extends Fingerprinted>(
  incoming: T[],
  existing: Fingerprinted[]
): { fresh: T[]; duplicates: T[] } {
  const remaining = new Map<string, number>();
  for (const t of existing) {
    const key = getFingerprint(t);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const fresh: T[] = [];
  const duplicates: T[] = [];
  for (const t of incoming) {
    const key = getFingerprint(t);
    const count = remaining.get(key) ?? 0;
    if (count > 0) {
      remaining.set(key, count - 1);
      duplicates.push(t);
    } else {
      fresh.push(t);
    }
  }
  return { fresh, duplicates };
}

/**
 * Find stored rows that came from importing the same transactions more than once.
 * Rows inserted together share a createdAt, so identical rows within one import are
 * real repeats. The largest import is kept (oldest on a tie) and the rest are extras.
 *
 * Only reliable for rows stored before imports compared counts. Since then, a repeat
 * added by a later import is real but looks the same as an old duplicate.
 */
export function findRepeatImports<T extends Fingerprinted & { userId: string; createdAt: Date }>(
  rows: T[]
): { keep: T[]; extras: T[] }[] {
  const groups = new Map<string, Map<number, T[]>>();
  for (const row of rows) {
    const key = `${row.userId}|${getFingerprint(row)}`;
    const imports = groups.get(key) ?? new Map<number, T[]>();
    const time = row.createdAt.getTime();
    imports.set(time, [...(imports.get(time) ?? []), row]);
    groups.set(key, imports);
  }

  return [...groups.values()]
    .filter(imports => imports.size > 1)
    .map(imports => {
      const [keep, ...rest] = [...imports.entries()]
        .sort(([timeA, a], [timeB, b]) => b.length - a.length || timeA - timeB)
        .map(([, group]) => group);
      return { keep, extras: rest.flat() };
    });
}
