import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Category } from '../types/transaction';

const api = vi.hoisted(() => ({ getAll: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() }));
vi.mock('../utils/apiClient', () => ({ categoriesAPI: api }));

import { useCategories } from './useCategories';

const groceries: Category = { id: 'c1', name: 'Groceries', color: 'green', isDefault: true, createdAt: '2024-01-01' };
const pets: Category = { id: 'c2', name: 'Pets', color: 'red', isDefault: false, createdAt: '2024-01-02' };

const store = useCategories();

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  store.categories.value = [groceries, pets];
});

describe('loading', () => {
  it('loads categories from the server', async () => {
    store.categories.value = [];
    api.getAll.mockResolvedValue([groceries, pets]);
    await store.initializeDefaultCategories();
    expect(store.getCategories()).toEqual([groceries, pets]);
  });

  it('keeps the current list when loading fails', async () => {
    api.getAll.mockRejectedValue(new Error('down'));
    await store.initializeDefaultCategories();
    expect(store.getCategories()).toEqual([groceries, pets]);
  });

  it('shares one list between callers', () => {
    expect(useCategories().categories).toBe(store.categories);
  });
});

describe('addCategory', () => {
  it('adds the category the server created', async () => {
    const travel = { ...pets, id: 'c3', name: 'Travel' };
    api.create.mockResolvedValue(travel);
    expect(await store.addCategory('Travel', 'red')).toEqual(travel);
    expect(api.create).toHaveBeenCalledWith({ name: 'Travel', color: 'red' });
    expect(store.getCategoryById('c3')).toEqual(travel);
  });

  it('returns null and adds nothing when saving fails', async () => {
    api.create.mockRejectedValue(new Error('down'));
    expect(await store.addCategory('Travel', 'red')).toBeNull();
    expect(store.getCategories()).toHaveLength(2);
  });
});

describe('updateCategory', () => {
  it('replaces the category with the saved version', async () => {
    api.update.mockResolvedValue({ ...pets, name: 'Animals' });
    expect(await store.updateCategory('c2', { name: 'Animals' })).toBe(true);
    expect(store.getCategoryById('c2')?.name).toBe('Animals');
  });

  it('returns false and changes nothing when saving fails', async () => {
    api.update.mockRejectedValue(new Error('down'));
    expect(await store.updateCategory('c2', { name: 'Animals' })).toBe(false);
    expect(store.getCategoryById('c2')?.name).toBe('Pets');
  });
});

describe('deleteCategory', () => {
  it('deletes a custom category', async () => {
    expect(await store.deleteCategory('c2')).toBe(true);
    expect(api.delete).toHaveBeenCalledWith('c2');
    expect(store.categoryExists('c2')).toBe(false);
  });

  it.each(['c1', 'missing'])('refuses to delete %s', async (id) => {
    expect(await store.deleteCategory(id)).toBe(false);
    expect(api.delete).not.toHaveBeenCalled();
    expect(store.getCategories()).toHaveLength(2);
  });

  it('keeps the category when the server refuses', async () => {
    api.delete.mockRejectedValue(new Error('down'));
    expect(await store.deleteCategory('c2')).toBe(false);
    expect(store.categoryExists('c2')).toBe(true);
  });
});

it('looks categories up by ID and type', () => {
  expect(store.getCategoryById('missing')).toBeUndefined();
  expect(store.categoryExists('c1')).toBe(true);
  expect(store.categoryExists('missing')).toBe(false);
  expect(store.getCategoriesByType(true)).toEqual([groceries]);
  expect(store.getCategoriesByType(false)).toEqual([pets]);
});

it('resets by deleting only custom categories', async () => {
  await store.resetToDefaults();
  expect(api.delete.mock.calls).toEqual([['c2']]);
  expect(store.getCategories()).toEqual([groceries]);
});
