import { expect, it } from 'vitest';
import { normalizeDates } from './dates';
import { parseCsvWithMapping } from './csvParser';

it.each([
  ['2024-01-05', '2024-01-05'],
  ['2024-01-05T23:30:00Z', '2024-01-05'],
  ['2024/1/5', '2024-01-05'],
  ['01/05/2024', '2024-01-05'],
  ['1/5/24', '2024-01-05'],
  ['1/5/2024 11:30 PM', '2024-01-05'],
  ['Jan 5, 2024', '2024-01-05'],
  ['5 Jan 2024', '2024-01-05'],
  ['02/30/2024', null],
  ['Pending', null],
  ['', null],
])('reads %j as %j', (input, expected) => {
  expect(normalizeDates([input])).toEqual([expected]);
});

it('reads a column as day first when a first number is above 12', () => {
  expect(normalizeDates(['05/01/2024', '25/01/2024'])).toEqual(['2024-01-05', '2024-01-25']);
});

const parse = (date: string) =>
  parseCsvWithMapping(new File([`Date,Description,Amount\n${date},Coffee,-5\n`], 'a.csv'), {
    date: 'Date', description: 'Description', amount: 'Amount',
  });

it('imports US dates in the stored format', async () => {
  expect((await parse('01/15/2024')).data?.[0].date).toBe('2024-01-15');
});

it('names the row when a date cannot be read', async () => {
  expect(await parse('Pending')).toEqual({ success: false, error: 'Row 1 has a date that couldn\'t be read: "Pending"' });
});
