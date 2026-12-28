/**
 * A notebook for each specialist mode: text the user puts in himself (typed, pasted, or read from a file). It stays on this
 * device; with a question, only the passages that fit it are sent, and only in that notebook's own mode. Default has none.
 */
import { z } from 'zod';
import { MODE_IDS, type ModeId } from '../../shared/modes';
import type { KV } from '../storage/db';
import { rankMemories } from '../memory/retrieval';
import { redact } from '../security/validation';

export const NOTE_LIMITS = { notes: 30, title: 80, text: 40_000, passages: 4, passage: 900 };
const NoteSchema = z.object({ id: z.string().max(40), title: z.string().min(1).max(NOTE_LIMITS.title), text: z.string().min(1).max(NOTE_LIMITS.text), at: z.number() });
const BookSchema = z.object({ notes: z.array(NoteSchema).max(NOTE_LIMITS.notes).catch([]), lookUp: z.boolean().catch(true) });
export type Note = z.infer<typeof NoteSchema>; export type Book = z.infer<typeof BookSchema>;
const EMPTY: Book = { notes: [], lookUp: true };

/** a long text in passages that end where a paragraph or sentence ends */
export function passages(text: string, max = NOTE_LIMITS.passage): string[] {
  const out: string[] = []; let cur = '';
  for (const part of text.split(/\n\s*\n|(?<=[.!?।])\s+/).flatMap((x) => x.trim().match(new RegExp(`[\\s\\S]{1,${max}}`, 'g')) ?? [])) { if (cur && cur.length + part.length + 1 > max) { out.push(cur); cur = ''; } cur = cur ? `${cur} ${part}` : part; }
  return cur ? [...out, cur] : out;
}
export class Notebooks {
  private books = new Map<ModeId, Book>(); private subs = new Set<() => void>(); ready: Promise<void>;
  constructor(private kv: KV) { this.ready = Promise.all(MODE_IDS.filter((m) => m !== 'default').map(async (m) => { const r = BookSchema.safeParse(await kv.get('kv', `notebook.${m}`).catch(() => undefined)); if (r.success) this.books.set(m, r.data); })).then(() => this.tell()); }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private tell() { this.subs.forEach((f) => f()); }
  book(m: ModeId): Book { return this.books.get(m) ?? EMPTY; }
  private async save(m: ModeId, b: Book) { if (m === 'default') return; await this.kv.put('kv', b, `notebook.${m}`); this.books.set(m, b); this.tell(); }
  /** card numbers, passwords and ID numbers are taken out before anything is kept; returns whether the end was cut off */
  async add(m: ModeId, title: string, text: string): Promise<{ cut: boolean }> {
    await this.ready; const b = this.book(m); if (b.notes.length >= NOTE_LIMITS.notes) throw new Error(`This notebook is full (${NOTE_LIMITS.notes} notes). Delete one first.`);
    const clean = redact(text).trim(); if (!clean) throw new Error('There is no text in it.');
    await this.save(m, { ...b, notes: [{ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, title: (title.trim() || clean.split('\n')[0]).slice(0, NOTE_LIMITS.title), text: clean.slice(0, NOTE_LIMITS.text), at: Date.now() }, ...b.notes] }); return { cut: clean.length > NOTE_LIMITS.text };
  }
  remove(m: ModeId, id: string) { const b = this.book(m); return this.save(m, { ...b, notes: b.notes.filter((n) => n.id !== id) }); }
  lookUp(m: ModeId, on: boolean) { return this.save(m, { ...this.book(m), lookUp: on }); }
  async wipe() { for (const m of MODE_IDS) if (this.books.has(m)) await this.save(m, { ...this.book(m), notes: [] }); }
  /** the passages of this mode's notebook that fit a question */
  find(m: ModeId, question: string): { title: string; text: string }[] {
    const all = this.book(m).notes.flatMap((n) => passages(n.text).map((text, i) => ({ id: `${n.id}${i}`, title: n.title, text, category: 'note', updatedAt: n.at })));
    return rankMemories(all.map((x) => ({ ...x, text: `${x.title}\n${x.text}` })), question, NOTE_LIMITS.passages).map(({ item }) => { const x = all.find((y) => y.id === item.id)!; return { title: x.title, text: x.text }; });
  }
}
