import { describe, expect, it, vi } from 'vitest';

/** the first request, while the creation tools are still downloading */
const h = vi.hoisted(() => ({ open: null as null | ((ok: boolean) => void), handle: vi.fn(async () => {}) }));

vi.mock('../../core/runtime', () => {
  type M = { id: string; role: string; text: string; status: string; creation?: unknown; meta?: unknown }; let messages: M[] = []; let n = 0;
  const push = (m: Omit<M, 'id' | 'status'>) => { const id = `m${++n}`; messages = [...messages, { ...m, id, status: 'complete' }]; return id; };
  return { companion: {
    getSnapshot: () => ({ messages, attachment: null }), localTurn: (text: string) => push({ role: 'user', text }), speakOnly: () => {},
    localReply: (text: string, _to?: string, creation?: unknown) => push({ role: 'assistant', text, creation, meta: { provider: 'on-device' } }),
    updateReply: (id: string, p: Partial<M>) => { messages = messages.map((m) => (m.id === id ? { ...m, ...p } : m)); return true; },
  } };
});
const start = async () => { vi.resetModules(); vi.doMock('../../create/chatCreate', async () => { await new Promise<void>((res, rej) => { h.open = (ok) => (ok ? res() : rej(new Error('offline'))); }); return { chatCreate: { handle: h.handle } }; }); h.handle.mockClear(); h.open = null; const { companion } = await import('../../core/runtime'); const { interceptCreation } = await import('../../create/chatBridge'); return { say: interceptCreation, said: () => companion.getSnapshot().messages.filter((m) => m.role === 'assistant').map((m) => m.text) }; };
const finish = async (ok = true) => { await vi.waitFor(() => expect(h.open).toBeTruthy()); h.open!(ok); await new Promise((r) => setTimeout(r, 30)); };

describe('while the tools are still downloading', () => {
  it('says so at once, and an early yes stays with the creation', async () => {
    const t = await start(); expect(t.say('make a 5 slide presentation about solar energy')).toBe(true);
    expect(t.said().at(-1)).toBe('Planning the outline…'); expect(t.say('yes')).toBe(true); expect(t.said().at(-1)).toMatch(/still working on the presentation/);
    await finish(); expect(h.handle).toHaveBeenCalledTimes(1);
  });
  it('stop means it is never made', async () => { const t = await start(); t.say('make a 5 slide presentation about solar energy'); expect(t.say('stop')).toBe(true); expect(t.said().at(-1)).toBe('Stopped.'); await finish(); expect(h.handle).not.toHaveBeenCalled(); });
  it('says when they could not be loaded', async () => { const t = await start(); t.say('make a 5 slide presentation about solar energy'); await finish(false); expect(t.said().at(-1)).toMatch(/could not load the tools/); });
});
