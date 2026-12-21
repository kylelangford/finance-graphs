import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import CsvUpload from './CsvUpload.vue';
import { useNotifications } from '../composables/useNotifications';
import type { Transaction } from '../types/transaction';

const { notifications } = useNotifications();
const csv = (content: string, name = 'bank.csv') => new File([content], name, { type: 'text/csv' });
const dropZone = (w: VueWrapper) => w.find('.border-dashed');
const importButton = (w: VueWrapper) => w.findAll('button').find((b) => b.text() === 'Import Transactions')!;
const selected = (w: VueWrapper) => w.findAll('select').map((s) => (s.element as HTMLSelectElement).value);

async function chooseFile(w: VueWrapper, file: File) {
  const input = w.find('input[type="file"]');
  Object.defineProperty(input.element, 'files', { value: [file] });
  await input.trigger('change');
}

async function openMapping(content: string) {
  const w = mount(CsvUpload);
  await chooseFile(w, csv(content));
  await vi.waitFor(() => expect(w.text()).toContain('Map Your Columns'));
  return w;
}

async function importRows(w: VueWrapper) {
  await importButton(w).trigger('click');
  await vi.waitFor(() => expect(w.emitted('upload')).toBeTruthy());
  return w.emitted('upload')![0][0] as Transaction[];
}

beforeEach(() => {
  notifications.value = [];
});

describe('choosing a file', () => {
  it('explains what to do and accepts only CSV files', () => {
    const w = mount(CsvUpload);
    expect(w.text()).toContain('Drag and drop your banking statement CSV here');
    expect(w.find('input[type="file"]').attributes('accept')).toBe('.csv');
  });

  it('opens the file picker when the area is clicked', async () => {
    const w = mount(CsvUpload);
    const click = vi.spyOn(w.find('input[type="file"]').element as HTMLInputElement, 'click');
    await dropZone(w).trigger('click');
    expect(click).toHaveBeenCalled();
  });

  it('highlights the area only while dragging over it', async () => {
    const w = mount(CsvUpload);
    await dropZone(w).trigger('dragover');
    expect(dropZone(w).classes()).toContain('border-indigo-500');
    await dropZone(w).trigger('dragleave');
    expect(dropZone(w).classes()).not.toContain('border-indigo-500');
  });

  it('shows the file name and locks the input while reading', async () => {
    const w = mount(CsvUpload);
    await chooseFile(w, csv('Date,Description,Amount\n2024-01-15,Coffee,-5'));
    expect(w.text()).toContain('Reading file...');
    expect(w.text()).toContain('bank.csv');
    expect(w.find('input[type="file"]').attributes('disabled')).toBeDefined();
  });

  it('accepts a dropped file', async () => {
    const w = mount(CsvUpload);
    await dropZone(w).trigger('drop', { dataTransfer: { files: [csv('Date,Description,Amount\n2024-01-15,Coffee,-5')] } });
    await vi.waitFor(() => expect(w.text()).toContain('Map Your Columns'));
  });

  it('ignores a drop without files', async () => {
    const w = mount(CsvUpload);
    await dropZone(w).trigger('drop', { dataTransfer: { files: [] } });
    expect(w.text()).toContain('Upload CSV File');
  });

  it('rejects other file types and can be used again', async () => {
    const w = mount(CsvUpload);
    await chooseFile(w, csv('text', 'notes.txt'));
    await vi.waitFor(() => expect(notifications.value[0]?.type).toBe('error'));
    expect(notifications.value[0].message).toBe('Please upload a CSV file');
    expect(w.find('input[type="file"]').attributes('disabled')).toBeUndefined();
  });
});

describe('mapping columns', () => {
  it('detects a single amount column and imports the rows', async () => {
    const w = await openMapping('Date,Description,Amount\n2024-01-15,Coffee Shop,-5.50\n2024-01-16,Salary,2500');
    expect(selected(w)).toEqual(['Date', 'Description', 'Amount', '']);
    expect(await importRows(w)).toMatchObject([
      { date: '2024-01-15', description: 'Coffee Shop', amount: -5.5, transactionType: 'Debit' },
      { date: '2024-01-16', description: 'Salary', amount: 2500, transactionType: 'Credit' },
    ]);
    expect(w.text()).toContain('Upload CSV File');
  });

  it('detects separate debit and credit columns', async () => {
    const w = await openMapping('Date,Description,Debit,Credit\n2024-01-15,Coffee,5.50,\n2024-01-16,Refund,,10');
    expect(selected(w)).toEqual(['Date', 'Description', 'Debit', 'Credit', '']);
    expect((await importRows(w)).map((t) => t.transactionType)).toEqual(['Debit', 'Credit']);
  });

  it('needs every required column before importing', async () => {
    const w = await openMapping('When,What,Value\n2024-01-15,Coffee,-5');
    expect(importButton(w).attributes('disabled')).toBeDefined();
    const [date, description, amount] = w.findAll('select');
    await date.setValue('When');
    await description.setValue('What');
    await amount.setValue('Value');
    expect(importButton(w).attributes('disabled')).toBeUndefined();
    expect(await importRows(w)).toHaveLength(1);
  });

  it('stays on the mapping step when a date cannot be read', async () => {
    const w = await openMapping('Date,Description,Amount\nPending,Coffee,-5');
    await importButton(w).trigger('click');
    await vi.waitFor(() => expect(notifications.value[0]?.message).toContain('Row 1 has a date'));
    expect(w.emitted('upload')).toBeUndefined();
    expect(w.text()).toContain('Map Your Columns');
  });

  it('goes back when cancelled', async () => {
    const w = await openMapping('Date,Description,Amount\n2024-01-15,Coffee,-5');
    await w.findAll('button').find((b) => b.text() === 'Cancel')!.trigger('click');
    expect(w.text()).toContain('Upload CSV File');
  });
});
