/**
 * Creation Studio — "My files": everything made here, saved on this device. Preview, open to edit, rename, download
 * (the file is rebuilt by the server each time), rebuild from the original request, or delete.
 */
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { useStore } from '../components/hooks';
import { DeckSchema, deckFileName, tidyDeck, type Deck, type DeckBrief } from '../../shared/deck';
import { saveBlob } from '../studios/api';
import { creations, KIND_LABEL, type Creation, type CreationKind } from './store';
import { deckCtl, deckFile } from './deckController';
import { docCtl, docFile, type DocData } from './docController';
import { DocDraftSchema, docFileName, DOC_KIND_LABEL } from '../../shared/docDraft';
import { BookSchema, bookFileName, fmtCell, computeSheet } from '../../shared/sheetBook';
import { sheetCtl, sheetFile, type SheetData } from './sheetController';
import { designCtl, svgToPng, type DesignData } from './designController';
import { DesignSchema, designFileName, designToSvg, DESIGN_KIND_LABEL } from '../../shared/design';
import { mediaCtl, type MediaData } from './mediaController';
import { clock, totalSeconds, MEDIA_FORMAT_LABEL } from '../../shared/media';
import { SlideView } from './SlideView';

type DeckData = { deck: Deck; brief?: DeckBrief };
const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Preview({ c }: { c: Creation }) {
  if (c.kind === 'deck') {
    const p = DeckSchema.safeParse(tidyDeck((c.data as DeckData).deck));
    if (!p.success) return <div className="cs-file-ph">Cannot preview</div>;
    return <SlideView slide={p.data.slides[0]} deck={p.data} index={0} label={`First slide of ${c.name}`} />;
  }
  if (c.kind === 'document') {
    const p = DocDraftSchema.safeParse((c.data as DocData).doc);
    if (!p.success) return <div className="cs-file-ph">Cannot preview</div>;
    const first = p.data.sections[0];
    const text = first?.blocks.map((b) => (b.type === 'paragraph' ? b.text : b.type === 'bullets' ? b.items.join(' · ') : b.type === 'heading' ? b.text : '')).join(' ').slice(0, 260);
    return <div className="cs-file-doc" style={{ ['--doc-accent' as string]: `#${p.data.style.accent}` }}><strong>{p.data.title}</strong>{first?.heading && <em>{first.heading}</em>}<span>{text}</span></div>;
  }
  if (c.kind === 'sheet') {
    const p = BookSchema.safeParse((c.data as SheetData).book);
    if (!p.success) return <div className="cs-file-ph">Cannot preview</div>;
    const sh = p.data.sheets[0]; const vals = computeSheet(sh).slice(0, 6); const cols = sh.columns.slice(0, 5);
    return <div className="cs-file-sheet"><table><thead><tr>{cols.map((x) => <th key={x.name}>{x.name}</th>)}</tr></thead><tbody>{vals.map((r, i) => <tr key={i}>{cols.map((x, k) => <td key={k}>{fmtCell(r[k], x)}</td>)}</tr>)}</tbody></table></div>;
  }
  if (c.kind === 'design') {
    const p = DesignSchema.safeParse((c.data as DesignData).design);
    if (!p.success) return <div className="cs-file-ph">Cannot preview</div>;
    return <DesignThumb svg={designToSvg(p.data).svg} />;
  }
  if (c.kind === 'media') {
    const d = c.data as MediaData;
    if (d.type === 'audio') return <div className="cs-file-doc"><strong>{d.note.summary?.title || d.note.name}</strong><em>Audio notes</em><span>{(d.note.summary?.summary || d.note.transcript).slice(0, 240)}</span></div>;
    return <div className="cs-file-doc"><strong>{d.plan.title}</strong><em>{MEDIA_FORMAT_LABEL[d.plan.format]} · {clock(totalSeconds(d.plan))}</em><span>{d.plan.scenes.slice(0, 5).map((s, i) => `${i + 1}. ${s.heading}`).join('  ')}</span></div>;
  }
  return <div className="cs-file-ph">{KIND_LABEL[c.kind]}</div>;
}
function DesignThumb({ svg }: { svg: string }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), [svg]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <div className="cs-file-design"><img src={url} alt="" /></div>;
}
type Fmt = 'pptx' | 'pdf' | 'docx' | 'xlsx' | 'png' | 'svg';
const FORMATS: Partial<Record<CreationKind, Fmt[]>> = { deck: ['pptx', 'pdf'], document: ['docx', 'pdf'], sheet: ['xlsx'], design: ['png', 'svg'] };
const FMT_LABEL: Record<Fmt, string> = { pptx: 'PPTX', pdf: 'PDF', docx: 'Word', xlsx: 'Excel', png: 'PNG', svg: 'SVG' };

export function FilesPanel({ open }: { open: (kind: CreationKind) => void }) {
  const v = useStore(creations);
  const [items, setItems] = useState<Creation[] | null>(null);
  const [q, setQ] = useState(''); const [kind, setKind] = useState<CreationKind | 'all'>('all');
  const [editing, setEditing] = useState<string | null>(null); const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { let live = true; void creations.list().then((x) => { if (live) setItems(x); }).catch(() => live && setItems([])); return () => { live = false; }; }, [v]);
  const shown = useMemo(() => (items ?? []).filter((c) => (kind === 'all' || c.kind === kind) && `${c.name} ${c.project}`.toLowerCase().includes(q.trim().toLowerCase())), [items, q, kind]);
  const act = async (label: string, f: () => Promise<void>) => { setBusy(label); setErr(null); try { await f(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };

  const openIt = (c: Creation) => {
    if (c.kind === 'deck') { deckCtl.load(c.id, c.data as DeckData); open('deck'); }
    else if (c.kind === 'document') { docCtl.load(c.id, c.data as DocData); open('document'); }
    else if (c.kind === 'sheet') { sheetCtl.load(c.id, c.data as SheetData); open('sheet'); }
    else if (c.kind === 'design') { designCtl.load(c.id, c.data as DesignData); open('design'); }
    else if (c.kind === 'media') { mediaCtl.load(c.id, c.data as MediaData); open('media'); }
  };
  const download = (c: Creation, format: Fmt) => act(`Creating ${c.name}.${format}`, async () => {
    if (c.kind === 'deck' && (format === 'pptx' || format === 'pdf')) {
      const p = DeckSchema.safeParse(tidyDeck((c.data as DeckData).deck)); if (!p.success) throw new Error('That saved presentation is damaged and cannot be exported.');
      saveBlob(await deckFile(p.data, format), deckFileName(p.data.title, format));
    } else if (c.kind === 'design' && (format === 'png' || format === 'svg')) {
      const p = DesignSchema.safeParse((c.data as DesignData).design); if (!p.success) throw new Error('That saved design is damaged and cannot be exported.');
      const { svg, width, height } = designToSvg(p.data); const name = designFileName(c.name, format);
      saveBlob(format === 'svg' ? new Blob([svg], { type: 'image/svg+xml' }) : await svgToPng(svg, width, height), name);
    } else if (c.kind === 'sheet') {
      const p = BookSchema.safeParse((c.data as SheetData).book); if (!p.success) throw new Error('That saved spreadsheet is damaged and cannot be exported.');
      saveBlob(await sheetFile(p.data), bookFileName(p.data.title, 'xlsx'));
    } else if (c.kind === 'document' && (format === 'docx' || format === 'pdf')) {
      const p = DocDraftSchema.safeParse((c.data as DocData).doc); if (!p.success) throw new Error('That saved document is damaged and cannot be exported.');
      saveBlob(await docFile(p.data, format), docFileName(p.data.title, format));
    }
  });
  const rename = (c: Creation) => act('Renaming', async () => {
    const n = name.trim().slice(0, 140); setEditing(null); if (!n || n === c.name) return;
    if (c.kind === 'deck') {
      const d = c.data as DeckData; await creations.put({ ...c, name: n, updatedAt: Date.now(), data: { ...d, deck: { ...d.deck, title: n } } });
      if (deckCtl.s.artifactId === c.id) deckCtl.setMeta({ title: n });
    } else if (c.kind === 'media' && (c.data as MediaData).type === 'plan') {
      const d = c.data as Extract<MediaData, { type: 'plan' }>; await creations.put({ ...c, name: n, updatedAt: Date.now(), data: { ...d, plan: { ...d.plan, title: n } } });
      if (mediaCtl.s.artifactId === c.id) mediaCtl.setPlan({ title: n });
    } else if (c.kind === 'design') {
      const d = c.data as DesignData; await creations.put({ ...c, name: n, updatedAt: Date.now(), data: { ...d, design: { ...d.design, title: n.slice(0, 120) } } });
      if (designCtl.s.artifactId === c.id) designCtl.patch({ title: n.slice(0, 120) });
    } else if (c.kind === 'sheet') {
      const d = c.data as SheetData; await creations.put({ ...c, name: n, updatedAt: Date.now(), data: { ...d, book: { ...d.book, title: n } } });
      if (sheetCtl.s.artifactId === c.id) sheetCtl.setMeta({ title: n });
    } else if (c.kind === 'document') {
      const d = c.data as DocData; await creations.put({ ...c, name: n, updatedAt: Date.now(), data: { ...d, doc: { ...d.doc, title: n } } });
      if (docCtl.s.artifactId === c.id) docCtl.setMeta({ title: n });
    } else await creations.rename(c.id, n);
  });
  const remove = (c: Creation) => act('Deleting', async () => {
    if (!confirm(`Delete “${c.name}” from this device? This cannot be undone.`)) return;
    if (deckCtl.s.artifactId === c.id) deckCtl.reset();
    if (docCtl.s.artifactId === c.id) docCtl.reset();
    if (sheetCtl.s.artifactId === c.id) sheetCtl.reset();
    if (designCtl.s.artifactId === c.id) designCtl.reset();
    if (mediaCtl.s.artifactId === c.id) mediaCtl.resetVideo();
    if (mediaCtl.s.audioId === c.id) mediaCtl.resetAudio();
    await creations.remove(c.id);
  });
  const rebuild = (c: Creation) => {
    if (!confirm(`Write a new ${KIND_LABEL[c.kind].toLowerCase()} from the original request for “${c.name}”? The current one stays in My files.`)) return;
    if (c.kind === 'deck') { const d = c.data as DeckData; if (!d.brief) return; deckCtl.reset(); deckCtl.setBrief({ ...d.brief }); open('deck'); void deckCtl.makeOutline(); }
    else if (c.kind === 'document') { const d = c.data as DocData; if (!d.brief) return; docCtl.reset(); docCtl.setBrief({ ...d.brief }); open('document'); void docCtl.makePlan(); }
    else if (c.kind === 'design') { const d = c.data as DesignData; if (!d.brief?.prompt) return; designCtl.reset(); designCtl.setBrief({ ...d.brief }); open('design'); void designCtl.make(); }
    else if (c.kind === 'sheet') { const d = c.data as SheetData; if (!d.brief?.prompt) return; sheetCtl.reset(); sheetCtl.setBrief({ ...d.brief }); open('sheet'); void sheetCtl.make(); }
  };
  const hasBrief = (c: Creation) => { const b = (c.data as { brief?: { prompt?: string } }).brief; return !!b && ((c.kind !== 'sheet' && c.kind !== 'design') || !!b.prompt?.trim()); };

  const kinds = [...new Set((items ?? []).map((c) => c.kind))];
  return (
    <section className="cs-panel cs-files" aria-labelledby="cs-files-h">
      <div className="cs-panel-head">
        <h2 id="cs-files-h">My files</h2>
        <span className="muted small">Saved in this browser only{creations.persistent ? '' : ' — storage is blocked here, so files last until the page closes'}. Downloads are rebuilt each time.</span>
      </div>
      <div className="cs-row">
        <input type="search" placeholder="Search by name or project" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search files" />
        {kinds.length > 1 && <select value={kind} onChange={(e) => setKind(e.target.value as CreationKind | 'all')} aria-label="Type"><option value="all">All types</option>{kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>}
      </div>
      {busy && <p className="st-busy" role="status"><span className="spinner" aria-hidden /> {busy}…</p>}
      {err && <p className="st-err" role="alert">{err}</p>}
      {items === null ? <p className="muted">Loading…</p> : shown.length === 0 ? <p className="muted">{items.length ? 'Nothing matches.' : 'Nothing yet — anything you make in the Creation Studio appears here.'}</p> : (
        <ul className="cs-file-grid">
          {shown.map((c) => (
            <li key={c.id} className="cs-file">
              <button className="cs-file-prev" onClick={() => openIt(c)} aria-label={`Open ${c.name}`}><Preview c={c} /></button>
              <div className="cs-file-meta">
                {editing === c.id
                  ? <form onSubmit={(e) => { e.preventDefault(); void rename(c); }}><input autoFocus value={name} maxLength={140} onChange={(e) => setName(e.target.value)} onBlur={() => void rename(c)} aria-label="New name" /></form>
                  : <strong className="cs-file-name" title={c.name}>{c.name}</strong>}
                <span className="small muted">{c.kind === 'media' ? ((c.data as MediaData).type === 'audio' ? 'Audio notes' : 'Video plan') : c.kind === 'design' ? DESIGN_KIND_LABEL[(c.data as DesignData).design?.kind ?? 'poster'] : c.kind === 'document' ? DOC_KIND_LABEL[(c.data as DocData).doc?.style?.kind ?? 'general'] : KIND_LABEL[c.kind]}{c.kind === 'deck' ? ` · ${(c.data as DeckData).deck?.slides?.length ?? 0} slides` : c.kind === 'document' ? ` · ${(c.data as DocData).doc?.sections?.length ?? 0} sections` : c.kind === 'sheet' ? ` · ${(c.data as SheetData).book?.sheets?.length ?? 0} sheet${((c.data as SheetData).book?.sheets?.length ?? 0) === 1 ? '' : 's'}` : ''}{c.project ? ` · ${c.project}` : ''}</span>
                <span className="small muted">Created {when(c.createdAt)}{c.updatedAt - c.createdAt > 60_000 ? ` · edited ${when(c.updatedAt)}` : ''}</span>
              </div>
              <div className="cs-file-actions">
                <button className="btn btn-sm" onClick={() => openIt(c)}><Icon name="pen" size={14} /> Edit</button>
                {(FORMATS[c.kind] ?? []).map((f) => <button key={f} className="btn btn-sm" disabled={!!busy} onClick={() => void download(c, f)}><Icon name="download" size={14} /> {FMT_LABEL[f]}</button>)}
                <button className="icon-btn" aria-label={`Rename ${c.name}`} onClick={() => { setEditing(c.id); setName(c.name); }}><Icon name="pen" size={14} /></button>
                {hasBrief(c) && <button className="icon-btn" aria-label={`Rebuild ${c.name} from its original request`} title="Rebuild from the original request" onClick={() => rebuild(c)}><Icon name="retry" size={14} /></button>}
                <button className="icon-btn" aria-label={`Delete ${c.name}`} onClick={() => void remove(c)}><Icon name="trash" size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
