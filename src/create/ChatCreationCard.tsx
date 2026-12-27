/** A creation inside its chat message: progress, the outline to approve, or the finished thing with a preview and its file. */
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Markdown } from '../components/Markdown';
import { useSnapshot, useStore } from '../components/hooks';
import { companion } from '../core/runtime';
import { navigate, PATHS } from '../router';
import type { UIMessage } from '../ai/context';
import { CREATION_NOUN, type ChatCreation, type ChatCreationKind } from '../../shared/chatCreation';
import { DeckSchema, OutlineSchema, tidyDeck, type Deck } from '../../shared/deck';
import { blocksToMd, DocDraftSchema, DocPlanSchema, type DocDraft } from '../../shared/docDraft';
import { BookSchema, computeSheet, fmtCell, sheetInks, type Book } from '../../shared/sheetBook';
import { DesignSchema, designFonts, designToFree, designToSvg, type Design } from '../../shared/design';
import { clock, MediaPlanSchema, type MediaPlan } from '../../shared/media';
import { chatCreate, CONTROLLERS, type ChatFormat } from './chatCreate';
import { approveOutline, tryAgain } from './chatBridge';
import { creations } from './store';
import { SlideView } from './SlideView';
import { DeckStyle, DesignStyle, StyleModes, DocStylePanel, SheetStylePanel } from './StylePanel';
import { DeckArrange, DesignArrange } from './Arrange';
import { docCtl } from './docController';
import { sheetCtl } from './sheetController';
import { fontCss, fontStore, needFont } from './fonts';
import { fontInfo, type StyleId } from '../../shared/look';
import { deckCtl } from './deckController';
import type { CreateTab } from './tabs';

const TAB: Record<ChatCreationKind, CreateTab> = { deck: 'presentations', document: 'documents', sheet: 'spreadsheets', design: 'designs', media: 'media' };
const FILES: Record<ChatCreationKind, [ChatFormat, string][]> = { deck: [['pdf', 'Download PDF']], document: [['pdf', 'Download PDF'], ['docx', 'Word']], sheet: [['xlsx', 'Download Excel'], ['pdf', 'PDF'], ['csv', 'CSV']], design: [['png', 'Download PNG'], ['pdf', 'PDF'], ['svg', 'SVG']], media: [['pdf', 'Download PDF'], ['docx', 'Word']] };
const EXAMPLE: Record<ChatCreationKind, string> = { deck: 'Make slide 3 ', document: 'Make section 2 ', sheet: 'Add a column for ', design: 'Change the headline to ', media: 'Make scene 1 ' };

/* ------------------------------------------------------------------ previews */
function DeckPreview({ data, at, setAt }: { data: Deck; at: number; setAt: (i: number) => void }) {
  const n = data.slides.length; const i = Math.min(at, n - 1);
  return (
    <div className="cc-deck">
      <SlideView slide={data.slides[i]} deck={data} index={i} />
      <div className="cc-nav">
        <button className="icon-btn" onClick={() => setAt(Math.max(0, i - 1))} disabled={i === 0} aria-label="Previous slide">‹</button>
        <span aria-live="polite">Slide {i + 1} of {n}</span>
        <button className="icon-btn" onClick={() => setAt(Math.min(n - 1, i + 1))} disabled={i === n - 1} aria-label="Next slide">›</button>
      </div>
    </div>
  );
}
function DocPreview({ d }: { d: DocDraft }) {
  const md = useMemo(() => [`# ${d.title}`, d.subtitle && `*${d.subtitle}*`, ...d.sections.map((s) => `${s.heading ? `## ${s.heading}\n\n` : ''}${blocksToMd(s.blocks)}`)].filter(Boolean).join('\n\n'), [d]);
  useEffect(() => { if (d.style.face) void needFont(d.style.face); }, [d.style.face]);
  return <div className={`cs-paper cc-paper${d.style.font === 'serif' ? ' cs-paper-serif' : ''}`} style={{ ['--doc-accent' as string]: `#${d.style.accent}`, ...(d.style.paper ? { background: `#${d.style.paper}` } : {}), ...(d.style.ink ? { color: `#${d.style.ink}` } : {}), ...(d.style.face ? { fontFamily: fontInfo(d.style.face).css } : {}) }} tabIndex={0} role="region" aria-label={`Preview of ${d.title}`}><Markdown text={md} /></div>;
}
function SheetPreview({ b }: { b: Book }) {
  const [at, setAt] = useState(0); const sh = b.sheets[Math.min(at, b.sheets.length - 1)]; const rows = useMemo(() => computeSheet(sh).slice(0, 8), [sh]); const k = sheetInks(b.style); const font = b.style?.font; useEffect(() => { if (font) void needFont(font); }, [font]);
  return (
    <div>
      {b.sheets.length > 1 && <div className="cc-tabs">{b.sheets.map((s, i) => <button key={s.id || s.name} className={i === at ? 'on' : ''} aria-pressed={i === at} onClick={() => setAt(i)}>{s.name}</button>)}</div>}
      <div className="cc-scroll" tabIndex={0} role="region" aria-label={`Preview of ${sh.name}`}><table className="cc-table" style={{ background: `#${k.paper}`, color: `#${k.ink}`, ...(font ? { fontFamily: fontInfo(font).css } : {}) }}><thead><tr>{sh.columns.map((c) => <th key={c.name} style={{ background: `#${k.head}`, color: `#${k.onHead}` }}>{c.name}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} style={i % 2 ? { background: `#${k.band}` } : undefined}>{sh.columns.map((c, k) => <td key={k}>{fmtCell(r[k], c)}</td>)}</tr>)}</tbody></table></div>
      {sh.rows.length > rows.length && <p className="cc-more">and {sh.rows.length - rows.length} more rows in the file</p>}
    </div>
  );
}
function DesignPreview({ d }: { d: Design }) {
  const v = useStore(fontStore); const used = designFonts(d).join('|'); useEffect(() => { for (const f of used.split('|')) if (f) void needFont(f); }, [used]);
  // drawn again when a font arrives
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const url = useMemo(() => URL.createObjectURL(new Blob([designToSvg(d, fontCss(designFonts(d))).svg], { type: 'image/svg+xml' })), [d, v]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <div className="cc-design"><img src={url} alt={d.title || 'The design'} /></div>;
}
function MediaPreview({ p }: { p: MediaPlan }) {
  return <ol className="cc-list">{p.scenes.map((s, i) => <li key={s.id || i}><span className="cc-n">{i + 1}</span><span><b>{s.heading}</b> <span className="muted">{clock(s.seconds)}</span><small>{s.narration || s.visual}</small></span></li>)}</ol>;
}
function Preview({ kind, data, at, setAt }: { kind: ChatCreationKind; data: unknown; at: number; setAt: (i: number) => void }) {
  // parsed again: what is saved in the browser may come from an older version
  const el = useMemo(() => {
    if (kind === 'deck') { const p = DeckSchema.safeParse(tidyDeck(data as Deck)); return p.success ? <DeckPreview data={p.data} at={at} setAt={setAt} /> : null; }
    if (kind === 'document') { const p = DocDraftSchema.safeParse(data); return p.success ? <DocPreview d={p.data} /> : null; }
    if (kind === 'sheet') { const p = BookSchema.safeParse(data); return p.success ? <SheetPreview b={p.data} /> : null; }
    if (kind === 'design') { const p = DesignSchema.safeParse(data); return p.success ? <DesignPreview d={p.data} /> : null; }
    const p = MediaPlanSchema.safeParse(data); return p.success ? <MediaPreview p={p.data} /> : null;
  }, [kind, data, at, setAt]);
  return el ?? <p className="muted">This can't be previewed.</p>;
}

/** the live thing when its maker has it open, else the saved copy */
function useCreation(c: ChatCreation): { data: unknown; missing: boolean } {
  const ctl = CONTROLLERS[c.kind]; useStore(ctl); const v = useStore(creations);
  const s = ctl.s; const live = c.id && s.artifactId === c.id ? ('deck' in s ? s.deck : 'doc' in s ? s.doc : 'book' in s ? s.book : 'design' in s ? s.design : s.plan) : null;
  const [saved, setSaved] = useState<{ id: string; data: unknown } | null | undefined>(undefined);
  const id = c.id; const need = !live;
  useEffect(() => {
    if (!need || !id) return; let on = true;
    void creations.get(id).then((x) => { if (!on) return; const d = x?.data as Record<string, unknown> | undefined; setSaved(d ? { id, data: d.deck ?? d.doc ?? d.book ?? d.design ?? d.plan } : null); }).catch(() => on && setSaved(null));
    return () => { on = false; };
  }, [need, id, v]);
  return { data: live ?? (saved && saved.id === id ? saved.data : null), missing: !live && (!id || saved === null) };
}

/* ------------------------------------------------------------------ states */
function Working({ c }: { c: ChatCreation }) {
  const s = CONTROLLERS[c.kind].s; useStore(CONTROLLERS[c.kind]); const progress = 'progress' in s ? s.progress : null;
  return (
    <div className="cc-working" role="status">
      <span className="cc-spin" aria-hidden /><span>{chatCreate.job?.stopped ? 'Stopping' : s.busy ?? 'Working'}…</span>
      {!chatCreate.job?.stopped && <button onClick={() => chatCreate.stop()}><Icon name="stop" /> Stop</button>}
      {progress && <div className="cs-progress" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}><span style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} /></div>}
    </div>
  );
}
function OutlineCard({ c }: { c: ChatCreation }) {
  const items = useMemo(() => {
    if (c.kind === 'deck') { const p = OutlineSchema.safeParse(c.plan); return p.success ? p.data.slides.map((s) => ({ title: s.title, note: s.intent })) : []; }
    const p = DocPlanSchema.safeParse(c.plan); return p.success ? p.data.sections.map((s, i) => ({ title: s.heading || `Part ${i + 1}`, note: s.intent })) : [];
  }, [c]);
  const busy = !!chatCreate.job;
  return (
    <>
      <ol className="cc-list cc-outline" tabIndex={0} aria-label="Outline">{items.map((x, i) => <li key={i}><span className="cc-n">{i + 1}</span><span><b>{x.title}</b>{x.note && x.note !== x.title && <small>{x.note}</small>}</span></li>)}</ol>
      <div className="cc-actions">
        <button className="primary" disabled={busy} onClick={() => approveOutline(c)} data-testid="cc-approve"><Icon name="spark" /> Yes, create it</button>
        <button disabled={busy} onClick={() => companion.suggestDraft(c.kind === 'deck' ? 'Change slide 2 to ' : 'Change section 2 to ')}><Icon name="pen" /> Change something</button>
      </div>
    </>
  );
}
function ReadyCard({ c }: { c: ChatCreation }) {
  const { data, missing } = useCreation(c); const [busy, setBusy] = useState<ChatFormat | null>(null); const [err, setErr] = useState<string | null>(null); const [at, setAt] = useState(0); const [tool, setTool] = useState<'style' | 'arrange' | null>(null);
  if (missing) return <p className="muted">This {CREATION_NOUN[c.kind]} is no longer saved in this browser. <button className="link" onClick={() => tryAgain(c)}>Make it again</button></p>;
  if (!data) return <p className="muted">Loading the preview…</p>;
  const locked = !!busy || !!chatCreate.job;
  const held = CONTROLLERS[c.kind].s.artifactId === c.id; const styling = tool === 'style' && !locked && held, arranging = tool === 'arrange' && !locked && held && (c.kind === 'deck' || c.kind === 'design');
  const slide = c.kind === 'deck' ? Math.min(at, (data as Deck).slides.length - 1) : 0; const byHand = c.kind === 'deck' || (c.kind === 'design' && !!designToFree(data as Design));
  const save = async (f: ChatFormat) => { setBusy(f); setErr(null); try { await chatCreate.download(c, f); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  // the maker must hold this creation before its look can be changed
  const use = async (t: 'style' | 'arrange') => { setErr(null); if (tool === t && held) { setTool(null); return; } try { await chatCreate.open(c); setTool(t); } catch (e) { setErr((e as Error).message); } };
  const mode = async (x: StyleId) => { setErr(null); try { await chatCreate.open(c); deckCtl.setStyle(x); await deckCtl.save(); } catch (e) { setErr((e as Error).message); } };
  const edit = async () => { setErr(null); try { await chatCreate.open(c); navigate(`${PATHS.create}?tab=${TAB[c.kind]}`); } catch (e) { setErr((e as Error).message); } };
  return (
    <>
      {arranging ? (c.kind === 'deck' ? <DeckArrange deck={data as Deck} slide={slide} onClose={() => setTool(null)} /> : <DesignArrange design={data as Design} onClose={() => setTool(null)} />) : <Preview kind={c.kind} data={data} at={at} setAt={setAt} />}
      {c.kind === 'deck' && !arranging && !styling && <StyleModes now={(data as Deck).look?.style ?? 'classic'} disabled={locked} onPick={(x) => void mode(x)} />}
      {styling && c.kind === 'deck' && <DeckStyle deck={data as Deck} slide={slide} />}
      {styling && c.kind === 'design' && <DesignStyle design={data as Design} />}
      {styling && c.kind === 'document' && docCtl.s.doc && <DocStylePanel style={docCtl.s.doc.style} />}
      {styling && c.kind === 'sheet' && sheetCtl.s.book && <SheetStylePanel book={sheetCtl.s.book} />}
      <div className="cc-actions">
        {FILES[c.kind].map(([f, label], i) => <button key={f} className={i === 0 ? 'primary' : ''} disabled={locked} onClick={() => void save(f)} data-testid={`cc-get-${f}`}><Icon name="download" /> {busy === f ? 'Creating the file…' : label}</button>)}
        {c.kind !== 'media' && <button disabled={locked} aria-expanded={styling} onClick={() => void use('style')} data-testid="cc-style"><Icon name="palette" /> {styling ? 'Close colours' : 'Colours & fonts'}</button>}
        {byHand && !arranging && <button disabled={locked} onClick={() => void use('arrange')} data-testid="cc-arrange"><Icon name="layers" /> Arrange by hand</button>}
        <button disabled={locked} onClick={() => companion.suggestDraft(EXAMPLE[c.kind])}><Icon name="pen" /> Change something</button>
        <button className="link" disabled={locked} onClick={() => void edit()}>Edit in detail</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </>
  );
}

export default function ChatCreationCard({ m }: { m: UIMessage }) {
  const snap = useSnapshot(); useStore(chatCreate);
  const c = m.creation; if (!c) return null;
  // only the newest message of a creation shows it; the ones before stay as plain text
  const newest = [...snap.messages].reverse().find((x) => x.creation?.ref === c.ref)?.id === m.id;
  if (!newest || c.state === 'cancelled') return null;
  const lost = c.state === 'working' && chatCreate.job?.ref !== c.ref;
  return (
    <section className={`cc-card cc-${c.state}`} aria-label={`Your ${CREATION_NOUN[c.kind]}`} data-testid="creation-card">
      {c.state === 'working' && !lost && <Working c={c} />}
      {c.state === 'outline' && <OutlineCard c={c} />}
      {c.state === 'ready' && <ReadyCard c={c} />}
      {(c.state === 'failed' || lost) && <div className="cc-actions">{lost && <span className="muted">This was interrupted. </span>}<button onClick={() => tryAgain(c)}><Icon name="retry" /> Try again</button></div>}
    </section>
  );
}
