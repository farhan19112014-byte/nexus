/**
 * Theme: 'auto' (default: light by day, dark by night, on the visitor's own clock), 'dark', 'light', or 'system' (follows the OS). The saved setting is the source of truth;
 * a copy is cached in localStorage only so the first paint uses the right theme (no flash) before IndexedDB loads.
 */
import { initPalette } from './theme/studio';

export type Shown = 'dark' | 'light';
export type ThemePref = Shown | 'system' | 'auto';
const KEY = 'nexus-theme';
const mq = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null);

/** Light mode belongs to the day, dark mode to the night. index.html repeats these hours for the first paint. */
export const DAY_FROM = 6, DAY_TO = 18;
export const byClock = (now = new Date()): Shown => (now.getHours() >= DAY_FROM && now.getHours() < DAY_TO ? 'light' : 'dark');
/** the next morning or evening change */
export function nextChange(now = new Date()): number { const h = now.getHours(); return new Date(now.getFullYear(), now.getMonth(), now.getDate() + (h >= DAY_TO ? 1 : 0), h >= DAY_FROM && h < DAY_TO ? DAY_TO : DAY_FROM).getTime(); }
/** the sun/moon button under 'auto': the choice holds until the next change ("light|time"), then the clock takes over again */
const HOLD = 'nexus-theme-hold';
function held(): Shown | null {
  try { const [v, until] = (localStorage.getItem(HOLD) ?? '').split('|'); if ((v === 'light' || v === 'dark') && Number(until) > Date.now()) return v; } catch { /* storage blocked */ }
  return null;
}
const hold = (v: string | null) => { try { if (v) localStorage.setItem(HOLD, v); else localStorage.removeItem(HOLD); } catch { /* storage blocked */ } };

export function resolveTheme(p: ThemePref): Shown { return p === 'auto' ? held() ?? byClock() : p === 'system' ? (mq()?.matches ? 'light' : 'dark') : p; }

let current: ThemePref | null = null, forced = false;
/** forceDark: high contrast is a dark look, whatever the choice is */
export function applyTheme(p: ThemePref, forceDark = forced) {
  if (p === 'auto' && current && current !== 'auto') hold(null);   // chosen anew: start with the clock
  current = p; forced = forceDark;
  if (typeof document === 'undefined') return;
  const t = forced ? 'dark' : resolveTheme(p);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#F4F8FF' : '#07111F');
  try { localStorage.setItem(KEY, p); } catch { /* storage blocked: fine, the setting itself is saved elsewhere */ }
}
const PENDING = 'nexus-theme-pending';
/**
 * A theme picked with the one-click toggle: shown at once, then saved to the settings (the source of truth). Until that
 * save has finished the choice is also kept as "pending", so a page change or reload in that moment cannot bring the
 * older saved theme back (see settledTheme).
 */
export function chooseTheme(p: Shown, persist: (p: ThemePref) => Promise<unknown>) {
  if (current === 'auto') { hold(p === byClock() ? null : `${p}|${nextChange()}`); applyTheme('auto'); return; }   // the setting stays 'auto'
  applyTheme(p);
  const mark = `${p}|${Date.now()}`;
  try { localStorage.setItem(PENDING, mark); } catch { /* storage blocked */ }
  void persist(p).then(() => { try { if (localStorage.getItem(PENDING) === mark) localStorage.removeItem(PENDING); } catch { /* ignore */ } }, () => {});
}
/** The theme to show for the saved setting: an unfinished toggle (pending) wins and is saved now. */
export function settledTheme(saved: ThemePref, persist: (p: ThemePref) => Promise<unknown>): ThemePref {
  let raw: string | null = null; try { raw = localStorage.getItem(PENDING); } catch { return saved; }
  if (!raw) return saved;
  const [v, at] = raw.split('|'); const clear = () => { try { localStorage.removeItem(PENDING); } catch { /* ignore */ } };
  // only a moment-old choice counts: a newer choice made in Settings (or a long-failed save) is never overridden
  if ((v !== 'dark' && v !== 'light' && v !== 'system') || !(Date.now() - Number(at) < 10_000) || v === saved) { clear(); return saved; }
  const p = v as ThemePref;
  void persist(p).then(() => { try { if (localStorage.getItem(PENDING) === raw) localStorage.removeItem(PENDING); } catch { /* ignore */ } }, () => {});
  return p;
}
export function cachedTheme(): ThemePref {
  try { const v = localStorage.getItem(KEY); if (v === 'dark' || v === 'light' || v === 'system' || v === 'auto') return v; } catch { /* ignore */ }
  return 'auto';
}
/** Call once at startup: applies the cached theme, then follows the clock ('auto') or the OS ('system'). */
export function initTheme() {
  applyTheme(cachedTheme());
  initPalette();
  mq()?.addEventListener('change', () => { if (current === 'system') applyTheme('system'); });
  const tick = () => { if (current === 'auto' && !forced && resolveTheme('auto') !== document.documentElement.dataset.theme) applyTheme('auto'); };
  setInterval(tick, 20_000); document.addEventListener('visibilitychange', tick);   // a laptop opened in the morning changes at once
}
