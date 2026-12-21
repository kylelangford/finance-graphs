import { expect, it } from 'vitest';
import { findRepeatImports, splitDuplicates } from './duplicates';

const coffee = { date: '2024-01-15', description: 'Coffee', amount: -5 };
const stored = { ...coffee, amount: '-5.00' };

it.each([
  [2, 0, 2],
  [2, 1, 1],
  [2, 2, 0],
  [1, 2, 0],
])('%i incoming against %i stored imports %i', (incoming, existing, expected) => {
  const { fresh, duplicates } = splitDuplicates(Array(incoming).fill(coffee), Array(existing).fill(stored));
  expect(fresh).toHaveLength(expected);
  expect(duplicates).toHaveLength(incoming - expected);
});

it('matches on the original bank text after AI cleaning', () => {
  const cleaned = { ...stored, description: 'Starbucks', originalDescription: 'COFFEE' };
  expect(splitDuplicates([coffee], [cleaned]).fresh).toHaveLength(0);
});

it('keeps repeats from one import and flags only later copies', () => {
  const row = (id: string, day: number, userId = 'u1') => ({ ...stored, id, userId, createdAt: new Date(2024, 0, day) });
  expect(findRepeatImports([row('a', 1), row('b', 1)])).toEqual([]);
  expect(findRepeatImports([row('a', 1), row('b', 2, 'u2')])).toEqual([]);
  const [group] = findRepeatImports([row('a', 1), row('b', 2), row('c', 2)]);
  expect(group.keep.map((t) => t.id)).toEqual(['b', 'c']);
  expect(group.extras.map((t) => t.id)).toEqual(['a']);
});
