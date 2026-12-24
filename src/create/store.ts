/**
 * Creation Studio — the artifact workspace. Every creation is saved on this device only (IndexedDB, in its own small
 * database so the main NEXUS data is never touched); files are rebuilt by the server on each download and never
 * stored on the server.
 */
export type CreationKind = 'deck' | 'document' | 'sheet' | 'design' | 'media';
export interface Creation<T = unknown> { id: string; kind: CreationKind; name: string; project: string; createdAt: number; updatedAt: number; data: T; prompt?: string }

const DB = 'nexus-creations', STORE = 'creations';
type Sub = () => void;
class CreationStore {
  version = 0;
  private subs = new Set<Sub>();
  private mem = new Map<string, Creation>();
  private dbp: Promise<IDBDatabase | null>;
  /** false when this browser keeps nothing (private mode, blocked storage) */
  persistent = true;
  constructor() {
    this.dbp = new Promise((res) => {
      if (typeof indexedDB === 'undefined') { this.persistent = false; res(null); return; }
      try {
        const o = indexedDB.open(DB, 1);
        o.onupgradeneeded = () => { if (!o.result.objectStoreNames.contains(STORE)) o.result.createObjectStore(STORE, { keyPath: 'id' }); };
        o.onsuccess = () => res(o.result);
        o.onerror = () => { this.persistent = false; res(null); };
      } catch { this.persistent = false; res(null); }
    });
  }
  subscribe(f: Sub) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private bump() { this.version++; this.subs.forEach((f) => f()); }
  private async tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await this.dbp; if (!db) return undefined;
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode); let out: T | undefined;
      const r = f(t.objectStore(STORE)); if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error ?? new Error('storage error')); t.onabort = () => rej(t.error ?? new Error('storage aborted'));
    });
  }
  async list(): Promise<Creation[]> {
    const all = (await this.tx<Creation[]>('readonly', (s) => s.getAll())) ?? [...this.mem.values()];
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async get<T>(id: string): Promise<Creation<T> | undefined> { return ((await this.tx<Creation>('readonly', (s) => s.get(id))) ?? this.mem.get(id)) as Creation<T> | undefined; }
  async put(c: Creation) { this.mem.set(c.id, c); try { await this.tx('readwrite', (s) => s.put(c)); } finally { this.bump(); } }
  async rename(id: string, name: string) { const c = await this.get(id); if (c) await this.put({ ...c, name: name.slice(0, 140) || c.name, updatedAt: Date.now() }); }
  async remove(id: string) { this.mem.delete(id); try { await this.tx('readwrite', (s) => s.delete(id)); } finally { this.bump(); } }
}
export const creations = new CreationStore();
export const KIND_LABEL: Record<CreationKind, string> = { deck: 'Presentation', document: 'Document', sheet: 'Spreadsheet', design: 'Design', media: 'Media script' };

/** Saves at most every 600 ms while the user types (a deck with pictures is megabytes), and once more when the page is hidden. */
export function debouncedSave(save: () => Promise<void>, ms = 600) {
  let t: ReturnType<typeof setTimeout> | null = null;
  const flush = () => { if (t) { clearTimeout(t); t = null; void save(); } };
  if (typeof window !== 'undefined') { window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); }
  return { soon: () => { if (t) clearTimeout(t); t = setTimeout(() => { t = null; void save(); }, ms); }, flush };
}
