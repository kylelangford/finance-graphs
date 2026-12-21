// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  findSettings: vi.fn(),
  where: vi.fn(),
  findTransactions: vi.fn(),
  insert: vi.fn(),
  anthropic: vi.fn(),
  createMessage: vi.fn(),
}));

vi.mock('../utils/auth', () => ({ requireAuth: m.requireAuth }));
vi.mock('../utils/encryption', () => ({
  decryptIfNeeded: (v: string | null) => (v ? v.replace('enc:', '') : ''),
  encryptIfNeeded: (v: string) => `enc:${v}`,
}));
vi.mock('../db/client', () => ({
  db: {
    query: { userSettings: { findFirst: m.findSettings }, transactions: { findMany: m.findTransactions } },
    insert: () => ({ values: (rows: unknown[]) => { m.insert(rows); return { returning: async () => rows }; } }),
    delete: () => ({ where: (w: unknown) => { m.where(w); return { returning: async () => [{ id: 'a' }] }; } }),
  },
}));
vi.mock('@anthropic-ai/sdk', () => {
  class Anthropic {
    static APIError = class extends Error {};
    messages = { create: m.createMessage };
    constructor(opts: unknown) { m.anthropic(opts); }
  }
  return { default: Anthropic };
});

import { POST as categorize } from '../pages/api/ai-categorize';
import { POST as clean } from '../pages/api/clean-descriptions';
import { POST as insights } from '../pages/api/spending-insights';
import { GET as getSettings } from '../pages/api/settings';
import { DELETE as deleteTransactions, POST as createTransactions } from '../pages/api/transactions/index';

const call = (handler: any, body?: string, method = 'POST') =>
  handler({ cookies: {}, request: new Request('http://localhost/', { method, body }) }) as Promise<Response>;

beforeEach(() => {
  vi.clearAllMocks();
  m.requireAuth.mockResolvedValue('user-1');
  m.findSettings.mockResolvedValue({ enableAiCleaning: true, claudeApiKey: 'enc:sk-ant-saved', customPrompt: null });
  m.createMessage.mockResolvedValue({ content: [{ type: 'text', text: '1. Starbucks' }] });
});

describe('AI endpoints', () => {
  it.each([['ai-categorize', categorize], ['clean-descriptions', clean], ['spending-insights', insights]])(
    '%s rejects unauthenticated requests without calling Claude',
    async (_name, handler) => {
      m.requireAuth.mockResolvedValue(null);
      const res = await call(handler, JSON.stringify({ descriptions: ['x'], transactions: [{}], userApiKey: 'sk-ant-x' }));
      expect(res.status).toBe(401);
      expect(m.anthropic).not.toHaveBeenCalled();
    }
  );

  it("uses the user's saved key", async () => {
    const res = await call(clean, JSON.stringify({ descriptions: ['POS STARBUCKS'] }));
    expect(res.status).toBe(200);
    expect(m.anthropic).toHaveBeenCalledWith({ apiKey: 'sk-ant-saved' });
  });

  it('uses a current model with thinking off', async () => {
    await call(clean, JSON.stringify({ descriptions: ['x'] }));
    expect(m.createMessage).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'claude-haiku-5-5', max_tokens: 16000, thinking: { type: 'disabled' } })
    );
  });

  it('reports a refusal as an error', async () => {
    m.createMessage.mockResolvedValue({ stop_reason: 'refusal', content: [] });
    const res = await call(clean, JSON.stringify({ descriptions: ['x'] }));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain('declined');
  });

  it('prefers a key supplied for testing', async () => {
    await call(clean, JSON.stringify({ descriptions: ['x'], userApiKey: 'sk-ant-typed' }));
    expect(m.anthropic).toHaveBeenCalledWith({ apiKey: 'sk-ant-typed' });
  });
});

it('GET /api/settings never returns the key', async () => {
  const text = await (await call(getSettings, undefined, 'GET')).text();
  expect(text).not.toContain('sk-ant');
  expect(JSON.parse(text).hasClaudeApiKey).toBe(true);
});

describe('DELETE /api/transactions', () => {
  it.each([undefined, 'not json', 'null', '{}', '{"ids":[]}', '{"ids":"a"}', '{"ids":[1]}', '{"all":"true"}', '{"all":true,"ids":[]}'])(
    'rejects %s without deleting',
    async (body) => {
      expect((await call(deleteTransactions, body, 'DELETE')).status).toBe(400);
      expect(m.where).not.toHaveBeenCalled();
    }
  );

  it.each(['{"ids":["a"]}', '{"all":true}'])('accepts %s', async (body) => {
    expect((await call(deleteTransactions, body, 'DELETE')).status).toBe(200);
    expect(m.where).toHaveBeenCalledOnce();
  });
});

describe('POST /api/transactions', () => {
  const coffee = { date: '2024-01-15', description: 'Coffee', amount: -5, transactionType: 'Debit' };

  it('imports only the copies that are not stored yet', async () => {
    m.findTransactions.mockResolvedValue([{ ...coffee, amount: '-5.00', originalDescription: null }]);
    const res = await call(createTransactions, JSON.stringify([coffee, coffee]));
    expect(await res.json()).toMatchObject({ imported: 1, skipped: 1 });
    expect(m.insert.mock.calls[0][0]).toHaveLength(1);
  });

  it('rejects dates in any other format', async () => {
    const res = await call(createTransactions, JSON.stringify([{ ...coffee, date: '01/15/2024' }]));
    expect(res.status).toBe(400);
    expect(m.insert).not.toHaveBeenCalled();
  });
});
