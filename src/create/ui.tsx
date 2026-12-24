/** Creation Studio — small pieces shared by every maker. */
import { useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { useSnapshot } from '../components/hooks';
import { companion } from '../core/runtime';
import { extract } from '../studios/api';

export function Status({ busy, err, note, progress, onStop }: { busy: string | null; err: string | null; note?: string | null; progress?: { done: number; total: number } | null; onStop?: () => void }) {
  return (
    <div className="cs-status" aria-live="polite">
      {busy && <p className="st-busy" role="status"><span className="spinner" aria-hidden /> {busy}{progress ? ` — ${progress.done} of ${progress.total}` : ''}…{onStop && <button className="btn btn-ghost btn-sm" onClick={onStop}><Icon name="stop" /> Stop</button>}</p>}
      {progress && <div className="cs-progress" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}><span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} /></div>}
      {err && <p className="st-err" role="alert">{err}</p>}
      {!busy && !err && note && <p className="cs-note">{note}</p>}
    </div>
  );
}

/** Reads a picked file on the server (text only; nothing is stored). */
export function SourcePick({ name, onText, onClear }: { name: string; onText: (text: string, name: string) => void; onClear: () => void }) {
  const ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const pick = async (f?: File) => {
    if (!f) return; setBusy(true); setErr(null);
    try { const x = await extract(f); onText(x.text.slice(0, 60_000), x.name); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="st-file" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files?.[0]); }}>
      <button type="button" className="btn" onClick={() => ref.current?.click()} disabled={busy}><Icon name="upload" /> {name ? 'Replace source file' : 'Add a source file'}</button>
      <span className="small muted">{busy ? 'Reading…' : name ? <>Using <strong>{name}</strong> <button type="button" className="linkish" onClick={onClear}>remove</button></> : 'Optional — PDF, Word, PowerPoint, Excel, CSV or text, up to 10 MB'}</span>
      <input ref={ref} type="file" hidden accept=".pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md,.json" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      {err && <p className="st-err" role="alert">{err}</p>}
    </div>
  );
}

/** Downscale a picked picture to a JPEG data URL (≤1600 px) so decks stay small. */
export async function imageToDataUrl(f: File, max = 1600): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) throw new Error('Choose a PNG, JPEG, WebP or GIF picture.');
  if (f.size > 20 * 1024 * 1024) throw new Error('That picture is larger than 20 MB.');
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d'); if (!g) throw new Error('This browser cannot process pictures.');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const url = c.toDataURL('image/jpeg', 0.85);
  if (url.length > 3_900_000) throw new Error('That picture is still too large after resizing.');
  return url;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="cs-field"><span>{label}</span>{children}{hint && <small className="muted">{hint}</small>}</label>;
}
export const Txt = ({ value, onChange, max, rows, placeholder }: { value: string; onChange: (v: string) => void; max: number; rows?: number; placeholder?: string }) =>
  rows ? <textarea value={value} maxLength={max} rows={rows} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /> : <input value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;


/** when the last Creation Studio command was spoken (0 = typed): replies are spoken only after a spoken command */
export const voiceTurn = { at: 0 };

/** One line for typed or spoken instructions ("make section 2 shorter"); the mic feeds the same handler. */
export function CommandBar({ placeholder, onCommand, busy }: { placeholder: string; onCommand: (text: string) => Promise<unknown>; busy: boolean }) {
  const cs = useSnapshot(); const [text, setText] = useState('');
  const send = async () => { const t = text.trim(); if (!t) return; setText(''); voiceTurn.at = 0; await onCommand(t); };
  return (
    <form className="cs-command" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <Icon name="spark" />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={cs.listening ? (cs.interim || 'Listening…') : placeholder} aria-label="Tell NEXUS what to make or change" maxLength={500} />
      <button type="button" className={`icon-btn ${cs.listening ? 'on' : ''}`} aria-pressed={cs.listening} aria-label={cs.listening ? 'Stop listening' : 'Speak a command'} onClick={() => (cs.listening ? companion.stopListening() : companion.startListening())}><Icon name="mic" /></button>
      <button className="btn btn-primary btn-sm" disabled={!text.trim() || busy}><Icon name="send" size={14} /> Go</button>
    </form>
  );
}
