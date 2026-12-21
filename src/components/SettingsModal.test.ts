import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

const api = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn() }));
vi.mock('../utils/apiClient', () => ({ settingsAPI: api }));

const saved = { enableAICleaning: true, hasClaudeApiKey: true, customPrompt: 'My prompt' };

async function open(beforeLoad = false) {
  vi.resetModules();
  let resolve!: (v: unknown) => void;
  api.get.mockReturnValue(new Promise((r) => { resolve = r; }));
  const { default: SettingsModal } = await import('./SettingsModal.vue');
  const w = mount(SettingsModal, { props: { isOpen: false } });
  if (!beforeLoad) { resolve(saved); await flushPromises(); }
  await w.setProps({ isOpen: true });
  const click = async (label: string) => {
    await w.findAll('button').find((b) => b.text() === label)!.trigger('click');
    await flushPromises();
  };
  return { w, click, load: async () => { resolve(saved); await flushPromises(); } };
}

beforeEach(() => {
  vi.clearAllMocks();
  api.update.mockResolvedValue(saved);
});

describe('SettingsModal', () => {
  it('sends nothing when saved untouched, even before settings load', async () => {
    const { w, click } = await open(true);
    await click('Save Settings');
    expect(api.update).not.toHaveBeenCalled();
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('shows the saved prompt when settings load after opening', async () => {
    const { w, load } = await open(true);
    await load();
    expect(w.find('textarea').element.value).toBe('My prompt');
  });

  it('saves only a newly typed key', async () => {
    const { w, click } = await open();
    await w.find('input').setValue('sk-ant-new');
    await click('Save Settings');
    expect(api.update.mock.calls).toEqual([[{ claudeApiKey: 'sk-ant-new' }]]);
  });

  it('removes the saved key only after Clear and Save', async () => {
    const { click } = await open();
    await click('Clear');
    expect(api.update).not.toHaveBeenCalled();
    await click('Save Settings');
    expect(api.update.mock.calls).toEqual([[{ claudeApiKey: '' }]]);
  });

  it('stays open when saving fails', async () => {
    const { w, click } = await open();
    api.update.mockRejectedValue(new Error('down'));
    await w.find('textarea').setValue('Changed');
    await click('Save Settings');
    expect(w.emitted('close')).toBeUndefined();
  });
});
