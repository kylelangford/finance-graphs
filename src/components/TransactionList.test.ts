import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import TransactionList from './TransactionList.vue';
import { useCategories } from '../composables/useCategories';
import type { Category, Transaction } from '../types/transaction';

const categories: Category[] = [
  { id: 'food', name: 'Food', color: 'green', isDefault: true, createdAt: '2024-01-01' },
  { id: 'home', name: 'Home', color: 'blue', isDefault: true, createdAt: '2024-01-01' },
];

const tx = (id: string, date: string, description: string, amount: number, category = ''): Transaction => ({
  id, date, description, amount, category, transactionType: amount < 0 ? 'Debit' : 'Credit',
});

const coffee = tx('1', '2024-01-15', 'Coffee Shop', -5.5, 'home');
const salary = tx('2', '2024-01-16', 'Salary', 2500);
const groceries = tx('3', '2024-01-14', 'Groceries', -45, 'food');
const all = [coffee, salary, groceries];

const render = (transactions: Transaction[]) => mount(TransactionList, { props: { transactions, categories } });
const rows = (w: VueWrapper) => w.findAll('tbody tr');
const header = (w: VueWrapper, name: string) => w.findAll('th').find((th) => th.text().startsWith(name))!;
const order = (w: VueWrapper) => rows(w).map((r) => ['Coffee Shop', 'Groceries'].find((d) => r.text().includes(d)));

beforeEach(() => {
  useCategories().categories.value = categories;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('what is listed', () => {
  it('lists spending and leaves income out', () => {
    const w = render(all);
    expect(rows(w)).toHaveLength(2);
    expect(w.text()).toContain('2 transactions');
    expect(w.text()).not.toContain('Salary');
  });

  it('uses the singular for one transaction', () => {
    expect(render([coffee]).text()).toContain('1 transaction');
    expect(render([coffee]).text()).not.toContain('1 transactions');
  });

  it('says so when there is nothing to list', () => {
    const w = render([]);
    expect(w.text()).toContain('No transactions to display');
    expect(rows(w)).toHaveLength(0);
  });

  it('formats dates and amounts, and shows an unreadable date as it is', () => {
    const w = render([tx('1', '2024-01-15', 'House', -1000000.5), tx('2', 'invalid-date', 'Odd', 0)]);
    expect(w.text()).toContain('Jan 15, 2024');
    expect(w.text()).toContain('$1,000,000.50');
    expect(render([{ ...coffee, date: 'invalid-date' }]).text()).toContain('invalid-date');
  });

  it('shows 50 rows at a time while totalling all of them', async () => {
    const w = render(Array.from({ length: 60 }, (_, i) => tx(`${i}`, '2024-01-15', `Item ${i}`, -1)));
    expect(rows(w)).toHaveLength(50);
    expect(w.text()).toContain('Total Spending: $60.00');
    await w.findAll('button').find((b) => b.text().startsWith('Show More'))!.trigger('click');
    expect(rows(w)).toHaveLength(60);
  });
});

describe('totals', () => {
  it('adds up spending only and follows changes', async () => {
    const w = render([coffee]);
    expect(w.text()).toContain('Total Spending: $5.50');
    await w.setProps({ transactions: all });
    expect(w.text()).toContain('Total Spending: $50.50');
  });

  it('follows the search box', async () => {
    const w = render(all);
    await w.find('input[type="text"]').setValue('coffee');
    expect(order(w)).toEqual(['Coffee Shop']);
    expect(w.text()).toContain('Total Spending: $5.50');
  });

  it('includes both ends of a date range', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2024, 0, 20) });
    const w = render([
      tx('1', '2023-12-31', 'Before', -1), tx('2', '2024-01-01', 'First', -10),
      tx('3', '2024-01-31', 'Last', -100), tx('4', '2024-02-01', 'After', -1000),
    ]);
    await w.findAll('button').find((b) => b.text() === 'This Month')!.trigger('click');
    expect(w.text()).toContain('Total Spending: $110.00');
  });
});

describe('sorting', () => {
  it('starts with the newest and reverses on click', async () => {
    const w = render(all);
    expect(header(w, 'Date').text()).toContain('↓');
    expect(order(w)).toEqual(['Coffee Shop', 'Groceries']);
    await header(w, 'Date').trigger('click');
    expect(header(w, 'Date').text()).toContain('↑');
    expect(order(w)).toEqual(['Groceries', 'Coffee Shop']);
  });

  it.each([
    ['Description', ['Groceries', 'Coffee Shop']],
    ['Category', ['Coffee Shop', 'Groceries']],
    ['Amount', ['Coffee Shop', 'Groceries']],
  ])('sorts by %s', async (column, expected) => {
    const w = render(all);
    await header(w, 'Date').trigger('click'); // Start from the opposite order where it matters
    await header(w, column).trigger('click');
    expect(order(w)).toEqual(expected);
    await header(w, column).trigger('click');
    expect(order(w)).toEqual([...expected].reverse());
  });
});

describe('actions', () => {
  it('asks to delete only the selected rows', async () => {
    const w = render(all);
    await rows(w)[1].find('input[type="checkbox"]').setValue(true);
    await w.findAll('button').find((b) => /delete/i.test(b.text()))!.trigger('click');
    expect(w.emitted('bulkDelete')).toEqual([[['3']]]);
  });
});
