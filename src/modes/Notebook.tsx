/** What the active specialist mode has of its own: where it looks things up, and its notebook. Loads with the mode panel. */
import { useEffect, useReducer, useRef, useState } from 'react';
import { companion, memory, notebooks } from '../core/runtime';
import { fmtDate } from '../components/hooks';
import type { ModeDef } from '../../shared/modes';
import { NOTE_LIMITS } from './notebooks';

const isText = (f: File) => /^text\//.test(f.type) || /\.(?:txt|md|csv|json|ts|tsx|js|py|java|c|cpp|css|html|sql)$/i.test(f.name);
export default function Notebook({ mode }: { mode: ModeDef }) {
  const [, tick] = useReducer((n: number) => n + 1, 0); useEffect(() => notebooks.subscribe(tick), []);
  const [title, setTitle] = useState(''); const [text, setText] = useState(''); const [open, setOpen] = useState(false); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setOpen(false); setMsg(''); setTitle(''); setText(''); }, [mode.id]);
  const book = notebooks.book(mode.id); const mine = memory.active().filter((m) => m.mode === mode.id).length;
  const keep = async (t: string, body: string) => { setBusy(true); try { const r = await notebooks.add(mode.id, t, body); setTitle(''); setText(''); setOpen(false); setMsg(r.cut ? `Saved, but only the first ${NOTE_LIMITS.text.toLocaleString('en')} characters fit.` : 'Saved in this notebook.'); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  const pick = async (f?: File) => {
    if (!f) return; setBusy(true); setMsg(`Reading ${f.name.slice(0, 60)}…`);
    try { const body = isText(f) && f.size < 2_000_000 ? await f.text() : (await (await import('../studios/api')).extract(f)).text; await keep(f.name, body); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const guard = (p: Promise<unknown>) => void p.catch((e) => companion.notifications.push('error', `Not saved: ${(e as Error).message}`, { react: false }));
  return (
    <section className="mode-own" aria-label={`What ${mode.name} mode has of its own`} data-testid="mode-own">
      <label className="mo-look"><input type="checkbox" checked={book.lookUp} onChange={(e) => guard(notebooks.lookUp(mode.id, e.target.checked))} data-testid="mode-lookup" /><span><b>Looks things up</b><small>{mode.shelf?.replace(/^./, (c) => c.toUpperCase())}. Only the subject of your question is sent there.</small></span></label>
      <div className="mo-book"><b>{mode.name} notebook</b><small>{mode.permissions.memory ? `Only ${mode.name} mode reads it${mine ? `, together with ${mine} ${mine === 1 ? 'thing' : 'things'} it remembers about you` : ''}.` : `Only ${mode.name} mode reads it. It holds what you add here; nothing from the conversation is saved.`} It stays on this device, and passages that fit a question go to the AI with it.</small>
        {book.notes.length > 0 && <ul>{book.notes.map((n) => <li key={n.id}><span>{n.title}<small>{fmtDate(n.at)}</small></span><button type="button" onClick={() => guard(notebooks.remove(mode.id, n.id))} aria-label={`Delete ${n.title}`}>Delete</button></li>)}</ul>}
        {open ? <form onSubmit={(e) => { e.preventDefault(); void keep(title, text); }}><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={NOTE_LIMITS.title} placeholder="Title" aria-label="Title of the note" /><textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={NOTE_LIMITS.text} placeholder="Write or paste something" aria-label="Text of the note" data-testid="note-text" /><span className="mo-acts"><button type="submit" className="primary" disabled={busy || !text.trim()}>Save note</button><button type="button" onClick={() => setOpen(false)}>Cancel</button></span></form>
          : <span className="mo-acts"><button type="button" onClick={() => { setOpen(true); setMsg(''); }} data-testid="note-new">Write a note</button><button type="button" disabled={busy} onClick={() => file.current?.click()}>Add a file</button></span>}
        <input ref={file} type="file" hidden accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.json,text/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f); }} data-testid="note-file" />
        {msg && <p className="small" role="status">{msg}</p>}</div>
    </section>);
}
