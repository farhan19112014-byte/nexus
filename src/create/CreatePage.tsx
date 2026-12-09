/**
 * NEXUS Creation Studio — make files people keep: presentations (first), then documents, spreadsheets, designs and
 * media scripts, all saved to "My files" on this device. Every control here calls the real controller or server.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { ThemeToggle } from '../components/ThemeToggle';
import { companion, memory } from '../core/runtime';
import { useSnapshot, useStore } from '../components/hooks';
import { Link, PATHS, useTitle } from '../router';
import { Logo } from '../site/Site';
import { PRODUCT_NAME } from '../../shared/identity';
import { DECK_THEMES, LAYOUT_LABEL, LAYOUTS, exportIssues, themeFor, type Deck, type Layout, type Slide, type SlideOf } from '../../shared/deck';
import { extract } from '../studios/api';
import { deckCtl } from './deckController';
import { SlideView } from './SlideView';
import { FilesPanel } from './FilesPanel';
import { CREATE_TABS, type CreateTab } from './tabs';

/* ------------------------------------------------------------------ small pieces */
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

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="cs-field"><span>{label}</span>{children}{hint && <small className="muted">{hint}</small>}</label>;
}
const Txt = ({ value, onChange, max, rows, placeholder }: { value: string; onChange: (v: string) => void; max: number; rows?: number; placeholder?: string }) =>
  rows ? <textarea value={value} maxLength={max} rows={rows} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /> : <input value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;

/** An editable list of strings (bullets). Empty lines are dropped when saved. */
function Lines({ value, onChange, max, len }: { value: string[]; onChange: (v: string[]) => void; max: number; len: number }) {
  return (
    <div className="cs-lines">
      {value.map((v, i) => (
        <div key={i} className="cs-line">
          <input value={v} maxLength={len} onChange={(e) => onChange(value.map((x, k) => (k === i ? e.target.value : x)))} aria-label={`Point ${i + 1}`} />
          <button type="button" className="icon-btn" aria-label={`Remove point ${i + 1}`} onClick={() => onChange(value.filter((_, k) => k !== i))} disabled={value.length <= 1}><Icon name="close" size={14} /></button>
        </div>
      ))}
      {value.length < max && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange([...value, ''])}><Icon name="plus" size={14} /> Add a point</button>}
    </div>
  );
}

/* ------------------------------------------------------------------ voice + text commands */
function CommandBar({ placeholder }: { placeholder: string }) {
  const cs = useSnapshot(); const [text, setText] = useState('');
  const send = async () => { const t = text.trim(); if (!t) return; setText(''); await deckCtl.command(t); };
  return (
    <form className="cs-command" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <Icon name="spark" />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={cs.listening ? (cs.interim || 'Listening…') : placeholder} aria-label="Tell NEXUS what to change" maxLength={500} />
      <button type="button" className={`icon-btn ${cs.listening ? 'on' : ''}`} aria-pressed={cs.listening} aria-label={cs.listening ? 'Stop listening' : 'Speak a command'} onClick={() => (cs.listening ? companion.stopListening() : companion.startListening())}><Icon name="mic" /></button>
      <button className="btn btn-primary btn-sm" disabled={!text.trim() || !!deckCtl.s.busy}><Icon name="send" size={14} /> Go</button>
    </form>
  );
}

/* ------------------------------------------------------------------ 1 · brief */
function BriefForm() {
  const s = deckCtl.s; const b = s.brief;
  return (
    <section className="cs-panel cs-brief" aria-labelledby="cs-brief-h">
      <h2 id="cs-brief-h">New presentation</h2>
      <p className="muted">Describe the deck. NEXUS plans an outline you can review before any slide is written.</p>
      <Field label="What is it about?"><Txt rows={4} max={2000} value={b.prompt} onChange={(v) => deckCtl.setBrief({ prompt: v })} placeholder="e.g. A 12-slide introduction to artificial intelligence for first-year college students" /></Field>
      <div className="cs-row">
        <Field label="Slides"><input type="number" min={3} max={30} value={b.slides} onChange={(e) => deckCtl.setBrief({ slides: Math.max(3, Math.min(30, Number(e.target.value) || 10)) })} /></Field>
        <Field label="Audience (optional)"><Txt max={120} value={b.audience} onChange={(v) => deckCtl.setBrief({ audience: v })} placeholder="e.g. investors, Class 10 students" /></Field>
        <Field label="Purpose (optional)"><Txt max={160} value={b.purpose} onChange={(v) => deckCtl.setBrief({ purpose: v })} placeholder="e.g. win funding, teach a lesson" /></Field>
      </div>
      <SourcePick name={b.sourceName} onText={(t, n) => deckCtl.setBrief({ source: t, sourceName: n })} onClear={() => deckCtl.setBrief({ source: '', sourceName: '' })} />
      <div className="cs-actions">
        <button className="btn btn-primary" disabled={b.prompt.trim().length < 3 || !!s.busy} onClick={() => void deckCtl.makeOutline()}><Icon name="spark" /> Plan the outline</button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 2 · outline */
function OutlineEditor() {
  const s = deckCtl.s; const o = s.outline; if (!o) return null;
  return (
    <section className="cs-panel" aria-labelledby="cs-outline-h">
      <div className="cs-panel-head">
        <h2 id="cs-outline-h">Review the outline</h2>
        <span className="muted small">{o.slides.length} slides · edit, reorder or remove before writing</span>
      </div>
      <Field label="Deck title"><Txt max={140} value={o.title} onChange={(v) => deckCtl.editOutline((x) => ({ ...x, title: v }))} /></Field>
      <ol className="cs-outline">
        {o.slides.map((sl, i) => (
          <li key={i} className="cs-outline-item">
            <span className="cs-num">{i + 1}</span>
            <div className="cs-outline-body">
              <input value={sl.title} maxLength={140} onChange={(e) => deckCtl.outlineSlide(i, { title: e.target.value })} aria-label={`Slide ${i + 1} title`} />
              <input className="small" value={sl.intent} maxLength={240} placeholder="What this slide should say" onChange={(e) => deckCtl.outlineSlide(i, { intent: e.target.value })} aria-label={`Slide ${i + 1} purpose`} />
            </div>
            <select value={sl.layout} onChange={(e) => deckCtl.outlineSlide(i, { layout: e.target.value as Layout })} aria-label={`Slide ${i + 1} layout`}>
              {LAYOUTS.map((l) => <option key={l} value={l}>{LAYOUT_LABEL[l]}</option>)}
            </select>
            <div className="cs-tools">
              <button className="icon-btn" aria-label={`Move slide ${i + 1} up`} disabled={i === 0} onClick={() => deckCtl.outlineMove(i, -1)}>↑</button>
              <button className="icon-btn" aria-label={`Move slide ${i + 1} down`} disabled={i === o.slides.length - 1} onClick={() => deckCtl.outlineMove(i, 1)}>↓</button>
              <button className="icon-btn" aria-label={`Add a slide after ${i + 1}`} disabled={o.slides.length >= 30} onClick={() => deckCtl.outlineAdd(i)}><Icon name="plus" size={14} /></button>
              <button className="icon-btn" aria-label={`Remove slide ${i + 1}`} disabled={o.slides.length <= 2} onClick={() => deckCtl.outlineRemove(i)}><Icon name="trash" size={14} /></button>
            </div>
          </li>
        ))}
      </ol>
      <div className="cs-actions">
        <button className="btn btn-ghost" onClick={() => deckCtl.reset()} disabled={!!s.busy}>Start over</button>
        <button className="btn" onClick={() => void deckCtl.makeOutline()} disabled={!!s.busy}><Icon name="retry" /> Re-plan</button>
        <button className="btn btn-primary" onClick={() => void deckCtl.makeSlides()} disabled={!!s.busy}><Icon name="spark" /> Write the slides</button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 3 · deck editor */
function Inspector({ slide, i }: { slide: Slide; i: number }) {
  const up = (p: Partial<Slide>) => deckCtl.patchSlide(i, p);
  const set = <L extends Layout>(f: (s: SlideOf<L>) => Partial<SlideOf<L>>) => up(f(slide as SlideOf<L>) as Partial<Slide>);
  switch (slide.layout) {
    case 'title': case 'section': return <Field label="Subtitle"><Txt rows={2} max={slide.layout === 'title' ? 200 : 160} value={slide.subtitle} onChange={(v) => up({ subtitle: v })} /></Field>;
    case 'bullets': return <Field label="Points"><Lines value={slide.bullets} max={8} len={160} onChange={(v) => set<'bullets'>(() => ({ bullets: v.length ? v : [''] }))} /></Field>;
    case 'two-column': case 'comparison': return (
      <>{(['left', 'right'] as const).map((side) => (
        <fieldset key={side} className="cs-fs"><legend>{side === 'left' ? 'Left' : 'Right'} column</legend>
          <Field label="Heading"><Txt max={60} value={slide[side].heading} onChange={(v) => up({ [side]: { ...slide[side], heading: v } } as Partial<Slide>)} /></Field>
          <Lines value={slide[side].bullets.length ? slide[side].bullets : ['']} max={6} len={140} onChange={(v) => up({ [side]: { ...slide[side], bullets: v } } as Partial<Slide>)} />
        </fieldset>))}</>);
    case 'stats': return (
      <>{slide.stats.map((st, k) => (
        <div key={k} className="cs-row cs-row-tight">
          <Field label={`Number ${k + 1}`}><Txt max={16} value={st.value} onChange={(v) => set<'stats'>((x) => ({ stats: x.stats.map((y, j) => (j === k ? { ...y, value: v } : y)) }))} /></Field>
          <Field label="Label"><Txt max={90} value={st.label} onChange={(v) => set<'stats'>((x) => ({ stats: x.stats.map((y, j) => (j === k ? { ...y, label: v } : y)) }))} /></Field>
          <button className="icon-btn" aria-label={`Remove number ${k + 1}`} disabled={slide.stats.length <= 1} onClick={() => set<'stats'>((x) => ({ stats: x.stats.filter((_, j) => j !== k) }))}><Icon name="close" size={14} /></button>
        </div>))}
        {slide.stats.length < 4 && <button className="btn btn-ghost btn-sm" onClick={() => set<'stats'>((x) => ({ stats: [...x.stats, { value: '0', label: 'Label' }] }))}><Icon name="plus" size={14} /> Add a number</button>}
        <Field label="Source" hint="Where these numbers come from"><Txt max={160} value={slide.source} onChange={(v) => up({ source: v })} /></Field>
      </>);
    case 'chart': return <ChartEditor slide={slide} i={i} />;
    case 'table': return <TableEditor slide={slide} i={i} />;
    case 'timeline': return (
      <>{slide.items.map((it, k) => (
        <div key={k} className="cs-row cs-row-tight">
          <Field label={`When ${k + 1}`}><Txt max={24} value={it.label} onChange={(v) => set<'timeline'>((x) => ({ items: x.items.map((y, j) => (j === k ? { ...y, label: v } : y)) }))} /></Field>
          <Field label="What"><Txt max={100} value={it.text} onChange={(v) => set<'timeline'>((x) => ({ items: x.items.map((y, j) => (j === k ? { ...y, text: v } : y)) }))} /></Field>
          <button className="icon-btn" aria-label={`Remove item ${k + 1}`} disabled={slide.items.length <= 2} onClick={() => set<'timeline'>((x) => ({ items: x.items.filter((_, j) => j !== k) }))}><Icon name="close" size={14} /></button>
        </div>))}
        {slide.items.length < 6 && <button className="btn btn-ghost btn-sm" onClick={() => set<'timeline'>((x) => ({ items: [...x.items, { label: 'Next', text: '' }] }))}><Icon name="plus" size={14} /> Add a milestone</button>}
      </>);
    case 'process': return (
      <>{slide.steps.map((it, k) => (
        <div key={k} className="cs-row cs-row-tight">
          <Field label={`Step ${k + 1}`}><Txt max={40} value={it.title} onChange={(v) => set<'process'>((x) => ({ steps: x.steps.map((y, j) => (j === k ? { ...y, title: v } : y)) }))} /></Field>
          <Field label="Detail"><Txt max={100} value={it.text} onChange={(v) => set<'process'>((x) => ({ steps: x.steps.map((y, j) => (j === k ? { ...y, text: v } : y)) }))} /></Field>
          <button className="icon-btn" aria-label={`Remove step ${k + 1}`} disabled={slide.steps.length <= 2} onClick={() => set<'process'>((x) => ({ steps: x.steps.filter((_, j) => j !== k) }))}><Icon name="close" size={14} /></button>
        </div>))}
        {slide.steps.length < 6 && <button className="btn btn-ghost btn-sm" onClick={() => set<'process'>((x) => ({ steps: [...x.steps, { title: 'Step', text: '' }] }))}><Icon name="plus" size={14} /> Add a step</button>}
      </>);
    case 'quote': return <><Field label="Quote"><Txt rows={3} max={300} value={slide.quote} onChange={(v) => up({ quote: v })} /></Field><Field label="Who said it"><Txt max={100} value={slide.attribution} onChange={(v) => up({ attribution: v })} /></Field></>;
    case 'image': return <Field label="Caption"><Txt rows={2} max={220} value={slide.caption} onChange={(v) => up({ caption: v })} /></Field>;
    case 'closing': return <><Field label="Subtitle"><Txt rows={2} max={200} value={slide.subtitle} onChange={(v) => up({ subtitle: v })} /></Field><Field label="Points (optional)"><Lines value={slide.bullets.length ? slide.bullets : ['']} max={4} len={140} onChange={(v) => up({ bullets: v })} /></Field></>;
  }
}

function ChartEditor({ slide, i }: { slide: SlideOf<'chart'>; i: number }) {
  const c = slide.chart;
  const put = (chart: typeof c, extra: Partial<SlideOf<'chart'>> = {}) => {
    const filled = chart.series.every((s) => s.values.every((v) => v !== null));
    deckCtl.patchSlide(i, { chart, needsData: !filled, ...extra } as Partial<Slide>);
  };
  const pie = c.type === 'pie' || c.type === 'doughnut';
  return (
    <>
      {slide.needsData && <p className="cs-warn" role="note"><Icon name="alarm" size={14} /> Enter the real values — NEXUS leaves numbers it does not know empty instead of inventing them.</p>}
      <div className="cs-row">
        <Field label="Chart type"><select value={c.type} onChange={(e) => { const t = e.target.value as typeof c.type; put({ ...c, type: t, series: t === 'pie' || t === 'doughnut' ? c.series.slice(0, 1) : c.series }); }}>
          {(['column', 'bar', 'line', 'pie', 'doughnut'] as const).map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</select></Field>
        <Field label="Unit"><Txt max={16} value={c.unit} onChange={(v) => put({ ...c, unit: v })} placeholder="%, ₹ lakh, users" /></Field>
      </div>
      <div className="cs-grid-wrap">
        <table className="cs-grid">
          <thead><tr><th>Label</th>{c.series.map((s, k) => <th key={k}><input value={s.name} maxLength={40} aria-label={`Series ${k + 1} name`} onChange={(e) => put({ ...c, series: c.series.map((x, j) => (j === k ? { ...x, name: e.target.value || ' ' } : x)) })} /></th>)}<th /></tr></thead>
          <tbody>{c.labels.map((l, r) => (
            <tr key={r}>
              <td><input value={l} maxLength={30} aria-label={`Label ${r + 1}`} onChange={(e) => put({ ...c, labels: c.labels.map((x, j) => (j === r ? e.target.value || ' ' : x)) })} /></td>
              {c.series.map((s, k) => <td key={k}><input inputMode="decimal" value={s.values[r] ?? ''} placeholder="—" aria-label={`${s.name}, ${l}`} onChange={(e) => { const t = e.target.value.trim(); const v = t === '' ? null : Number(t.replace(/,/g, '')); if (t !== '' && !Number.isFinite(v)) return; put({ ...c, series: c.series.map((x, j) => (j === k ? { ...x, values: x.values.map((y, q) => (q === r ? v : y)) } : x)) }); }} /></td>)}
              <td><button className="icon-btn" aria-label={`Remove row ${r + 1}`} disabled={c.labels.length <= 2} onClick={() => put({ ...c, labels: c.labels.filter((_, j) => j !== r), series: c.series.map((x) => ({ ...x, values: x.values.filter((_, j) => j !== r) })) })}><Icon name="close" size={12} /></button></td>
            </tr>))}</tbody>
        </table>
      </div>
      <div className="cs-actions cs-actions-left">
        {c.labels.length < 12 && <button className="btn btn-ghost btn-sm" onClick={() => put({ ...c, labels: [...c.labels, `Item ${c.labels.length + 1}`], series: c.series.map((x) => ({ ...x, values: [...x.values, null] })) })}><Icon name="plus" size={14} /> Row</button>}
        {!pie && c.series.length < 4 && <button className="btn btn-ghost btn-sm" onClick={() => put({ ...c, series: [...c.series, { name: `Series ${c.series.length + 1}`, values: c.labels.map(() => null) }] })}><Icon name="plus" size={14} /> Series</button>}
        {c.series.length > 1 && <button className="btn btn-ghost btn-sm" onClick={() => put({ ...c, series: c.series.slice(0, -1) })}>Remove last series</button>}
      </div>
      <Field label="Takeaway"><Txt rows={2} max={220} value={slide.takeaway} onChange={(v) => deckCtl.patchSlide(i, { takeaway: v } as Partial<Slide>)} /></Field>
      <Field label="Source" hint="Where the numbers come from"><Txt max={160} value={slide.source} onChange={(v) => deckCtl.patchSlide(i, { source: v } as Partial<Slide>)} /></Field>
    </>
  );
}

function TableEditor({ slide, i }: { slide: SlideOf<'table'>; i: number }) {
  const put = (p: Partial<SlideOf<'table'>>) => deckCtl.patchSlide(i, p as Partial<Slide>);
  const cols = slide.header.length;
  return (
    <>
      <div className="cs-grid-wrap">
        <table className="cs-grid">
          <thead><tr>{slide.header.map((h, k) => <th key={k}><input value={h} maxLength={40} aria-label={`Column ${k + 1} heading`} onChange={(e) => put({ header: slide.header.map((x, j) => (j === k ? e.target.value : x)) })} /></th>)}<th /></tr></thead>
          <tbody>{slide.rows.map((r, ri) => (
            <tr key={ri}>{Array.from({ length: cols }, (_, k) => <td key={k}><input value={r[k] ?? ''} maxLength={120} aria-label={`Row ${ri + 1}, ${slide.header[k]}`} onChange={(e) => put({ rows: slide.rows.map((x, j) => (j === ri ? Array.from({ length: cols }, (_, q) => (q === k ? e.target.value : x[q] ?? '')) : x)) })} /></td>)}
              <td><button className="icon-btn" aria-label={`Remove row ${ri + 1}`} disabled={slide.rows.length <= 1} onClick={() => put({ rows: slide.rows.filter((_, j) => j !== ri) })}><Icon name="close" size={12} /></button></td></tr>))}</tbody>
        </table>
      </div>
      <div className="cs-actions cs-actions-left">
        {slide.rows.length < 8 && <button className="btn btn-ghost btn-sm" onClick={() => put({ rows: [...slide.rows, Array(cols).fill('')] })}><Icon name="plus" size={14} /> Row</button>}
        {cols < 6 && <button className="btn btn-ghost btn-sm" onClick={() => put({ header: [...slide.header, `Column ${cols + 1}`], rows: slide.rows.map((r) => [...r, '']) })}><Icon name="plus" size={14} /> Column</button>}
        {cols > 1 && <button className="btn btn-ghost btn-sm" onClick={() => put({ header: slide.header.slice(0, -1), rows: slide.rows.map((r) => r.slice(0, cols - 1)) })}>Remove last column</button>}
      </div>
      <Field label="Source"><Txt max={160} value={slide.source} onChange={(v) => put({ source: v })} /></Field>
    </>
  );
}

/** layouts that draw slide.image (shared/deckLayout.ts) */
const PICTURE_LAYOUTS: Layout[] = ['title', 'bullets', 'image', 'closing'];

function ImageControl({ slide, i }: { slide: Slide; i: number }) {
  const ref = useRef<HTMLInputElement>(null); const [err, setErr] = useState<string | null>(null);
  const pick = async (f?: File) => { if (!f) return; setErr(null); try { deckCtl.patchSlide(i, { image: { data: await imageToDataUrl(f), alt: slide.image?.alt || f.name.replace(/\.[^.]+$/, '') } }); } catch (e) { setErr((e as Error).message); } };
  if (!PICTURE_LAYOUTS.includes(slide.layout)) return <p className="small muted">This layout has no picture. Change the layout to “Image”, “Key points”, “Title” or “Closing” to add one.</p>;
  return (
    <div className="cs-image">
      {slide.image && <img src={slide.image.data} alt="" />}
      <div className="cs-actions cs-actions-left">
        <button className="btn btn-sm" onClick={() => ref.current?.click()}><Icon name="image" size={14} /> {slide.image ? 'Replace picture' : 'Add a picture'}</button>
        {slide.image && <button className="btn btn-ghost btn-sm" onClick={() => { const { image: _img, ...rest } = slide; deckCtl.updateSlide(i, rest as Slide); }}><Icon name="trash" size={14} /> Remove</button>}
      </div>
      {slide.image && <Field label="Describe the picture" hint="Read aloud by screen readers"><Txt max={200} value={slide.image.alt} onChange={(v) => deckCtl.patchSlide(i, { image: { ...slide.image!, alt: v } })} /></Field>}
      <input ref={ref} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      {err && <p className="st-err" role="alert">{err}</p>}
    </div>
  );
}

function SlidePanel({ deck, i }: { deck: Deck; i: number }) {
  const slide = deck.slides[i]; const busy = !!deckCtl.s.busy;
  const [ask, setAsk] = useState('');
  useEffect(() => setAsk(''), [i]);
  if (!slide) return null;
  return (
    <aside className="cs-inspector" aria-label={`Edit slide ${i + 1}`}>
      <div className="cs-panel-head"><h3>Slide {i + 1}</h3><span className="muted small">{LAYOUT_LABEL[slide.layout]}</span></div>
      <Field label="Layout"><select value={slide.layout} disabled={busy} onChange={(e) => deckCtl.setLayout(i, e.target.value as Layout)}>{LAYOUTS.map((l) => <option key={l} value={l}>{LAYOUT_LABEL[l]}</option>)}</select></Field>
      <Field label="Title"><Txt max={140} value={slide.title} onChange={(v) => deckCtl.patchSlide(i, { title: v })} /></Field>
      <Inspector slide={slide} i={i} />
      <fieldset className="cs-fs"><legend>Picture</legend><ImageControl slide={slide} i={i} /></fieldset>
      <Field label="Speaker notes"><Txt rows={3} max={2000} value={slide.notes} onChange={(v) => deckCtl.patchSlide(i, { notes: v })} /></Field>
      <fieldset className="cs-fs"><legend>Rewrite with AI</legend>
        <Txt rows={2} max={400} value={ask} onChange={setAsk} placeholder="e.g. make it more professional, shorter, add an example" />
        <div className="cs-actions cs-actions-left">
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void deckCtl.regenerate(i, ask.trim())}><Icon name="retry" size={14} /> {ask.trim() ? 'Rewrite' : 'Regenerate'}</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void deckCtl.regenerate(i, ask.trim(), undefined, true)}>Write from scratch</button>
        </div>
      </fieldset>
    </aside>
  );
}

function DeckEditor() {
  const s = deckCtl.s; const d = s.deck; if (!d) return null;
  const i = Math.min(s.selected, d.slides.length - 1); const issues = exportIssues(d); const busy = !!s.busy;
  const th = themeFor(d.theme, d.accent);
  return (
    <div className="cs-editor">
      <div className="cs-toolbar">
        <input className="cs-title-input" value={d.title} maxLength={140} onChange={(e) => deckCtl.setMeta({ title: e.target.value || ' ' })} aria-label="Presentation title" />
        <label className="cs-inline">Project <input value={d.project} maxLength={80} placeholder="none" onChange={(e) => deckCtl.setMeta({ project: e.target.value })} /></label>
        <label className="cs-inline">Theme <select value={d.theme} onChange={(e) => deckCtl.setTheme(e.target.value)}>{DECK_THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="cs-inline">Accent <input type="color" value={`#${th.accent}`} onChange={(e) => deckCtl.setAccent(e.target.value)} />{d.accent && <button className="linkish" onClick={() => deckCtl.setAccent(undefined)}>reset</button>}</label>
        <span className="cs-spacer" />
        <button className="btn" disabled={busy || issues.length > 0} onClick={() => void deckCtl.exportFile('pptx')} title={issues[0]}><Icon name="download" /> PowerPoint</button>
        <button className="btn" disabled={busy || issues.length > 0} onClick={() => void deckCtl.exportFile('pdf')} title={issues[0]}><Icon name="download" /> PDF</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm('Start a new presentation? This one stays in My files.')) deckCtl.reset(); }}><Icon name="plus" /> New</button>
      </div>
      {issues.length > 0 && <ul className="cs-issues" role="note">{issues.map((x) => <li key={x}><button className="linkish" onClick={() => deckCtl.select(Number(/Slide (\d+)/.exec(x)?.[1] ?? 1) - 1)}>{x}</button></li>)}</ul>}
      <div className="cs-work">
        <ol className="cs-thumbs" aria-label="Slides">
          {d.slides.map((sl, k) => (
            <li key={sl.id || k} className={k === i ? 'on' : ''}>
              <button className="cs-thumb" onClick={() => deckCtl.select(k)} aria-current={k === i} aria-label={`Slide ${k + 1}: ${sl.title || LAYOUT_LABEL[sl.layout]}`}>
                <SlideView slide={sl} deck={d} index={k} label="" />
              </button>
              <span className="cs-thumb-n" aria-hidden>{k + 1}</span>
              {k === i && <div className="cs-thumb-tools">
                <button className="icon-btn" aria-label="Move up" disabled={k === 0 || busy} onClick={() => deckCtl.moveSlide(k, k - 1)}>↑</button>
                <button className="icon-btn" aria-label="Move down" disabled={k === d.slides.length - 1 || busy} onClick={() => deckCtl.moveSlide(k, k + 1)}>↓</button>
                <button className="icon-btn" aria-label="Duplicate" disabled={d.slides.length >= 40 || busy} onClick={() => deckCtl.duplicate(k)}><Icon name="layers" size={14} /></button>
                <button className="icon-btn" aria-label="Delete slide" disabled={d.slides.length <= 1 || busy} onClick={() => deckCtl.removeSlide(k)}><Icon name="trash" size={14} /></button>
              </div>}
            </li>
          ))}
          <li><button className="btn btn-ghost btn-sm cs-add" disabled={d.slides.length >= 40 || busy} onClick={() => deckCtl.addSlide(i)}><Icon name="plus" size={14} /> Add slide</button></li>
        </ol>
        <div className="cs-stage">
          <SlideView slide={d.slides[i]} deck={d} index={i} />
          <p className="small muted cs-stage-cap">Slide {i + 1} of {d.slides.length} · the downloaded files are drawn from the same layout and stay editable in PowerPoint.</p>
        </div>
        <SlidePanel deck={d} i={i} />
      </div>
    </div>
  );
}

function PresentationMaker() {
  const s = deckCtl.s;
  return (
    <div className="cs-maker">
      <CommandBar placeholder={s.deck ? 'e.g. “make slide 4 more professional”, “change to a blue theme”, “export as PDF”' : 'e.g. “create a 15-slide presentation about artificial intelligence”'} />
      <Status busy={s.busy} err={s.error} note={s.note} progress={s.progress} onStop={() => deckCtl.cancel()} />
      {s.phase === 'brief' && <BriefForm />}
      {s.phase === 'outline' && <OutlineEditor />}
      {s.phase === 'deck' && <DeckEditor />}
    </div>
  );
}

/* ------------------------------------------------------------------ page */
const ICONS: Record<CreateTab, IconName> = { presentations: 'layers', files: 'save' };

export default function CreatePage() {
  useStore(memory); useStore(deckCtl); const cs = useSnapshot();
  useTitle(`Creation Studio · ${PRODUCT_NAME}`);
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null;
  const [tab, setTab] = useState<CreateTab>(CREATE_TABS.some(([t]) => t === q) ? (q as CreateTab) : 'presentations');
  useEffect(() => { void companion.init(); }, []);
  // spoken commands go to the open maker; finished work is announced (and spoken if voice is on)
  useEffect(() => {
    deckCtl.onAnnounce = (t) => companion.announce(t, { speak: true });
    companion.transcriptHandler = (t) => { if (tab !== 'presentations') return false; void deckCtl.command(t); return true; };
    return () => { deckCtl.onAnnounce = null; companion.transcriptHandler = null; };
  }, [tab]);
  // keep the saved copy current as the deck is edited
  const v = deckCtl.version;
  useEffect(() => { if (!deckCtl.s.deck || deckCtl.s.busy) return; const h = setTimeout(() => void deckCtl.save(), 800); return () => clearTimeout(h); }, [v]);
  const go = (t: CreateTab) => { setTab(t); history.replaceState(null, '', `?tab=${t}`); };
  const st = memory.settings; const ai = cs.caps ? cs.caps.isLLM : null;
  return (
    <div className={`app studios create ${st.highContrast ? 'hc' : ''} ${st.largeText ? 'lt' : ''} ${st.reducedMotion ? 'rm' : ''}`}>
      <header className="top">
        <Link to={PATHS.home} className="brand" aria-label={`${PRODUCT_NAME} home page`}><Logo size={24} /><span>{PRODUCT_NAME}</span></Link>
        <span className="holo-title"><Icon name="spark" /> CREATION STUDIO</span>
        <div className="chips-row">{ai === false && <span className="badge cap-needs_config" title="Writing content needs an AI model on the NEXUS server">no AI model connected</span>}</div>
        <ThemeToggle />
        <Link to={PATHS.app} className="btn btn-ghost"><Icon name="chat" /> Talk to {st.robotName}</Link>
      </header>
      <nav className="st-tabs" role="tablist" aria-label="Creation Studio">
        {CREATE_TABS.map(([t, label]) => <button key={t} role="tab" aria-selected={tab === t} className={`st-tab ${tab === t ? 'on' : ''}`} onClick={() => go(t)}><Icon name={ICONS[t]} /> {label}</button>)}
      </nav>
      <main className="st-main cs-main">
        {tab === 'presentations' && <PresentationMaker />}
        {tab === 'files' && <FilesPanel open={(kind) => go(kind === 'deck' ? 'presentations' : 'files')} />}
      </main>
    </div>
  );
}
