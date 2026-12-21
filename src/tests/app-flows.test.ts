process.env.TZ = 'America/New_York';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';

const rent = { id: '1', date: '2024-03-01', description: 'Rent', amount: -5, transactionType: 'Debit', category: 'c1' };
let routes: Record<string, unknown>;
let calls: { key: string; body: any }[];
let w: VueWrapper;

const bodyOf = (key: string) => calls.find((c) => c.key === key)?.body;

async function mountApp() {
  vi.resetModules();
  const { default: App } = await import('../components/App.vue');
  w = mount(App);
  await flushPromises();
  await flushPromises();
  return w;
}

beforeEach(() => {
  calls = [];
  routes = {
    'GET /api/auth/me': { user: { id: 'u', email: 'a@b.c' } },
    'GET /api/settings': { enableAICleaning: true, hasClaudeApiKey: false },
    'GET /api/categories': [],
    'GET /api/rules': [],
    'GET /api/transactions': { transactions: [rent], pagination: { hasMore: false } },
    'PATCH /api/transactions/1': { ...rent, category: undefined },
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.split('?')[0]}`;
    calls.push({ key, body: init.body ? JSON.parse(init.body as string) : undefined });
    const res = routes[key];
    return new Response(JSON.stringify(res ?? { error: 'x' }), { status: res ? 200 : 401 });
  }));
});

afterEach(() => {
  w.unmount();
  vi.unstubAllGlobals();
});

const list = () => w.findComponent({ name: 'TransactionList' });

it('shows the calendar day stored for a transaction', async () => {
  await mountApp();
  expect(list().text()).toContain('Mar 1, 2024');
  expect(list().text()).not.toContain('Feb 29');
});

it('sends an explicit empty category when clearing it', async () => {
  await mountApp();
  list().vm.$emit('updateCategory', '1', undefined);
  await flushPromises();
  expect(bodyOf('PATCH /api/transactions/1')).toEqual({ category: '' });
});

it('adds a manual transaction to the list', async () => {
  const added = { ...rent, id: '2', description: 'Coffee' };
  routes['POST /api/transactions'] = { imported: 1, skipped: 0, duplicates: [], transactions: [added] };
  await mountApp();
  list().vm.$emit('addTransaction', added);
  await flushPromises();
  expect(w.text()).toContain('Transaction added successfully');
  expect(list().text()).toContain('Coffee');
});

it('explains when a manual transaction is a duplicate', async () => {
  routes['POST /api/transactions'] = { imported: 0, skipped: 1, duplicates: [], transactions: [] };
  await mountApp();
  list().vm.$emit('addTransaction', rent);
  await flushPromises();
  expect(w.text()).toContain('identical transaction already exists');
});

it('saves AI-cleaned descriptions on import', async () => {
  routes['POST /api/clean-descriptions'] = { success: true, cleanedDescriptions: ['Starbucks'] };
  routes['POST /api/transactions'] = { imported: 1, skipped: 0, duplicates: [], transactions: [{ ...rent, id: '3' }] };
  await mountApp();
  await (w.vm as any).$.setupState.handleUpload([{ ...rent, id: 'x', description: 'POS STARBUCKS #1' }]);
  expect(bodyOf('POST /api/transactions')[0]).toMatchObject({
    description: 'Starbucks',
    originalDescription: 'POS STARBUCKS #1',
  });
});

it('keeps the login window open to confirm the email was sent', async () => {
  delete routes['GET /api/auth/me'];
  routes['POST /api/auth/login'] = { success: true, message: 'Check your email for a login link.' };
  await mountApp();
  await w.findAll('button').find((b) => b.text() === 'Sign in')!.trigger('click');
  const modal = () => w.findComponent({ name: 'LoginModal' });
  await modal().find('input').setValue('a@b.c');
  await modal().find('form').trigger('submit');
  await flushPromises();
  expect(modal().text()).toContain('Check your email for a login link.');
});

it('totals every page of transactions while showing 50 rows', async () => {
  const page = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ ...rent, id: `t${from + i}`, description: `Item ${from + i}` }));
  const responses = [
    { transactions: page(0, 40), pagination: { hasMore: true, nextCursor: '2024-03-01', nextCursorId: 't39' } },
    { transactions: page(40, 20), pagination: { hasMore: false } },
  ];
  Object.defineProperty(routes, 'GET /api/transactions', { get: () => responses.shift() });
  await mountApp();
  expect(list().text()).toContain('60 transactions');
  expect(list().text()).toContain('Total Spending: $300.00');
  expect(list().text()).toContain('Show More (10 remaining)');

  (list().vm as any).$.setupState.toggleSelectAll();
  expect((list().vm as any).$.setupState.selectedTransactionIds.size).toBe(50);
});

it('sends known copies first so the server keeps the cleaned repeat', async () => {
  routes['POST /api/clean-descriptions'] = { success: true, cleanedDescriptions: ['Rent Co'] };
  routes['POST /api/transactions'] = { imported: 1, skipped: 1, duplicates: [], transactions: [{ ...rent, id: '4' }] };
  await mountApp();
  await (w.vm as any).$.setupState.handleUpload([{ ...rent, id: 'x' }, { ...rent, id: 'y' }]);
  expect(bodyOf('POST /api/clean-descriptions').descriptions).toEqual(['Rent']);
  expect(bodyOf('POST /api/transactions').map((t: any) => t.description)).toEqual(['Rent', 'Rent Co']);
});

it('sends category names to AI insights', async () => {
  routes['GET /api/categories'] = [{ id: 'c1', name: 'Housing', color: 'blue', isDefault: true, createdAt: '' }];
  routes['POST /api/spending-insights'] = { success: true, insights: 'ok' };
  await mountApp();
  (w.vm as any).$.setupState.showSpendingInsights = true;
  await flushPromises();
  expect(bodyOf('POST /api/spending-insights').transactions).toEqual([
    { date: '2024-03-01', description: 'Rent', amount: -5, transactionType: 'Debit', category: 'Housing' },
  ]);
});

it('shows the landing page when logged out', async () => {
  delete routes['GET /api/auth/me'];
  await mountApp();
  expect(w.findComponent({ name: 'LandingPage' }).exists()).toBe(true);
  expect(calls.map((c) => c.key)).not.toContain('GET /api/transactions');
});

it('imports a first file and opens the list', async () => {
  routes['GET /api/settings'] = { enableAICleaning: false, hasClaudeApiKey: false };
  routes['GET /api/transactions'] = { transactions: [], pagination: { hasMore: false } };
  routes['POST /api/transactions'] = { imported: 1, skipped: 0, duplicates: [], transactions: [rent] };
  await mountApp();
  expect(list().exists()).toBe(false);

  const input = w.find('input[type="file"]');
  Object.defineProperty(input.element, 'files', { value: [new File(['Date,Description,Amount\n03/01/2024,Rent,-5'], 'a.csv')] });
  await input.trigger('change');
  await vi.waitFor(() => expect(w.text()).toContain('Map Your Columns'));
  await w.findAll('button').find((b) => b.text() === 'Import Transactions')!.trigger('click');
  await vi.waitFor(() => expect(list().exists()).toBe(true));

  expect(bodyOf('POST /api/transactions')).toMatchObject([{ date: '2024-03-01', description: 'Rent', amount: -5 }]);
  expect(w.text()).toContain('Imported 1 transaction');
});
