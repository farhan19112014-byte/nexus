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
import { SlideView } from './SlideView';

type DeckData = { deck: Deck; brief?: DeckBrief };
const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Preview({ c }: { c: Creation }) {
  if (c.kind === 'deck') {
    const p = DeckSchema.safeParse(tidyDeck((c.data as DeckData).deck));
    if (!p.success) return <div className="cs-file-ph">Cannot preview</div>;
    return <SlideView slide={p.data.slides[0]} deck={p.data} index={0} label={`First slide of ${c.name}`} />;
  }
  return <div className="cs-file-ph">{KIND_LABEL[c.kind]}</div>;
}

export function FilesPanel({ open }: { open: (kind: CreationKind) => void }) {
  const v = useStore(creations);
  const [items, setItems] = useState<Creation[] | null>(null);
  const [q, setQ] = useState(''); const [kind, setKind] = useState<CreationKind | 'all'>('all');
  const [editing, setEditing] = useState<string | null>(null); const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { let live = true; void creations.list().then((x) => { if (live) setItems(x); }).catch(() => live && setItems([])); return () => { live = false; }; }, [v]);
  const shown = useMemo(() => (items ?? []).filter((c) => (kind === 'all' || c.kind === kind) && `${c.name} ${c.project}`.toLowerCase().includes(q.trim().toLowerCase())), [items, q, kind]);
  const act = async (label: string, f: () => Promise<void>) => { setBusy(label); setErr(null); try { await f(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };

  const openIt = (c: Creation) => { if (c.kind === 'deck') { deckCtl.load(c.id, c.data as DeckData); open('deck'); } };
  const download = (c: Creation, format: 'pptx' | 'pdf') => act(`Creating ${c.name}.${format}`, async () => {
    const p = DeckSchema.safeParse(tidyDeck((c.data as DeckData).deck)); if (!p.success) throw new Error('That saved presentation is damaged and cannot be exported.');
    saveBlob(await deckFile(p.data, format), deckFileName(p.data.title, format));
  });
  const rename = (c: Creation) => act('Renaming', async () => {
    const n = name.trim().slice(0, 140); setEditing(null); if (!n || n === c.name) return;
    if (c.kind === 'deck') {
      const d = c.data as DeckData; await creations.put({ ...c, name: n, updatedAt: Date.now(), data: { ...d, deck: { ...d.deck, title: n } } });
      if (deckCtl.s.artifactId === c.id) deckCtl.setMeta({ title: n });
    } else await creations.rename(c.id, n);
  });
  const remove = (c: Creation) => act('Deleting', async () => {
    if (!confirm(`Delete “${c.name}” from this device? This cannot be undone.`)) return;
    if (deckCtl.s.artifactId === c.id) deckCtl.reset();
    await creations.remove(c.id);
  });
  const rebuild = (c: Creation) => {
    const d = c.data as DeckData; if (!d.brief) return;
    if (!confirm(`Write a new presentation from the original request for “${c.name}”? The current one stays in My files.`)) return;
    deckCtl.reset(); deckCtl.setBrief({ ...d.brief }); open('deck'); void deckCtl.makeOutline();
  };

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
      {items === null ? <p className="muted">Loading…</p> : shown.length === 0 ? <p className="muted">{items.length ? 'Nothing matches.' : 'Nothing yet — make a presentation and it appears here.'}</p> : (
        <ul className="cs-file-grid">
          {shown.map((c) => (
            <li key={c.id} className="cs-file">
              <button className="cs-file-prev" onClick={() => openIt(c)} aria-label={`Open ${c.name}`}><Preview c={c} /></button>
              <div className="cs-file-meta">
                {editing === c.id
                  ? <form onSubmit={(e) => { e.preventDefault(); void rename(c); }}><input autoFocus value={name} maxLength={140} onChange={(e) => setName(e.target.value)} onBlur={() => void rename(c)} aria-label="New name" /></form>
                  : <strong className="cs-file-name" title={c.name}>{c.name}</strong>}
                <span className="small muted">{KIND_LABEL[c.kind]}{c.kind === 'deck' ? ` · ${(c.data as DeckData).deck?.slides?.length ?? 0} slides` : ''}{c.project ? ` · ${c.project}` : ''}</span>
                <span className="small muted">Created {when(c.createdAt)}{c.updatedAt - c.createdAt > 60_000 ? ` · edited ${when(c.updatedAt)}` : ''}</span>
              </div>
              <div className="cs-file-actions">
                <button className="btn btn-sm" onClick={() => openIt(c)}><Icon name="pen" size={14} /> Edit</button>
                {c.kind === 'deck' && <><button className="btn btn-sm" disabled={!!busy} onClick={() => void download(c, 'pptx')}><Icon name="download" size={14} /> PPTX</button><button className="btn btn-sm" disabled={!!busy} onClick={() => void download(c, 'pdf')}><Icon name="download" size={14} /> PDF</button></>}
                <button className="icon-btn" aria-label={`Rename ${c.name}`} onClick={() => { setEditing(c.id); setName(c.name); }}><Icon name="pen" size={14} /></button>
                {c.kind === 'deck' && (c.data as DeckData).brief && <button className="icon-btn" aria-label={`Rebuild ${c.name} from its original request`} title="Rebuild from the original request" onClick={() => rebuild(c)}><Icon name="retry" size={14} /></button>}
                <button className="icon-btn" aria-label={`Delete ${c.name}`} onClick={() => void remove(c)}><Icon name="trash" size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
