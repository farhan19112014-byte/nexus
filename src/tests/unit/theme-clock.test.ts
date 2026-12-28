import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const at = (h: number, m = 0, d = 10) => new Date(2027, 0, d, h, m);
const shown = () => document.documentElement.dataset.theme;
describe('[A203] light mode in the morning, dark mode in the evening', () => {
  const store = new Map<string, string>();
  beforeEach(() => { store.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }); vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelector: () => null, addEventListener: () => {} }); vi.mock('../../theme/studio', () => ({ initPalette: () => {} })); vi.useFakeTimers(); vi.resetModules(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('changes at 6 and 18 o\'clock while the page is open', async () => {
    vi.setSystemTime(at(5, 59)); const { initTheme } = await import('../../theme'); initTheme(); expect(shown()).toBe('dark');
    vi.advanceTimersByTime(90_000); expect(shown()).toBe('light');
    vi.setSystemTime(at(17, 59)); vi.advanceTimersByTime(20_000); expect(shown()).toBe('light'); vi.advanceTimersByTime(60_000); expect(shown()).toBe('dark');
  });
  it('the sun/moon button wins until the next change, over a reload too, and the setting stays automatic', async () => {
    vi.setSystemTime(at(20)); let T = await import('../../theme'); T.initTheme(); const persist = vi.fn(async () => {});
    T.chooseTheme('light', persist); expect(shown()).toBe('light'); expect(persist).not.toHaveBeenCalled();
    vi.resetModules(); T = await import('../../theme'); T.initTheme(); T.applyTheme('auto', false); expect(shown()).toBe('light');
    vi.setSystemTime(at(6, 1, 11)); vi.advanceTimersByTime(20_000); expect(shown()).toBe('light');
    vi.setSystemTime(at(18, 1, 11)); vi.advanceTimersByTime(20_000); expect(shown()).toBe('dark');
  });
  it('a fixed choice ignores the clock and is still saved by the button; choosing automatic again starts with the clock', async () => {
    vi.setSystemTime(at(12)); const T = await import('../../theme'); T.applyTheme('dark'); expect(shown()).toBe('dark'); const persist = vi.fn(async () => {});
    T.chooseTheme('light', persist); expect(persist).toHaveBeenCalledWith('light'); store.set('nexus-theme-hold', `dark|${Date.now() + 1e7}`); T.applyTheme('auto'); expect(shown()).toBe('light');
  });
  it('high contrast is dark at any hour, and the button cannot undo that', async () => { vi.setSystemTime(at(12)); const T = await import('../../theme'); T.applyTheme('auto', true); expect(shown()).toBe('dark'); T.chooseTheme('light', async () => {}); expect(shown()).toBe('dark'); T.applyTheme('auto', false); expect(shown()).toBe('light'); });
  it('the first paint in index.html uses the same hours', async () => { const { readFileSync } = await import('node:fs'); const T = await import('../../theme'); expect(readFileSync('index.html', 'utf8')).toContain(`n>=${T.DAY_FROM}&&n<${T.DAY_TO}?'light':'dark'`); });
});
