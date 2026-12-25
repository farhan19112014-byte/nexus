/**
 * Creation Studio — Document Maker: brief → section plan → written sections → edit (light Markdown) / rewrite one
 * section → Word or PDF with headers, footers and page numbers. The page view is a faithful reading preview; page
 * breaks are decided when the file is built.
 */
import { DocStylePanel } from './StylePanel';
import { fontInfo } from '../../shared/look';
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { useStore } from '../components/hooks';
import { DOC_KIND_LABEL, DOC_KINDS, blocksToMd, docPlaceholders, docWords, mdToBlocks, type DocDraft, type DocKind, type DocSection } from '../../shared/docDraft';
import type { DocBlock } from '../../shared/docSpec';
import { docCtl } from './docController';
import { CommandBar, Field, SourcePick, Status, Txt } from './ui';

/* ------------------------------------------------------------------ 1 · brief */
function Brief() {
  const s = docCtl.s; const b = s.brief;
  return (
    <section className="cs-panel cs-brief" aria-labelledby="cs-doc-brief-h">
      <h2 id="cs-doc-brief-h">New document</h2>
      <p className="muted">Describe it. NEXUS plans the sections for you to review before writing. Details you give are used exactly; anything missing is left as a [placeholder] for you to fill — never made up.</p>
      <div className="cs-row">
        <Field label="Type"><select value={b.kind} onChange={(e) => docCtl.setBrief({ kind: e.target.value as DocKind, ...(e.target.value === 'letter' ? { length: 'short' as const } : {}) })}>{DOC_KINDS.map((k) => <option key={k} value={k}>{DOC_KIND_LABEL[k]}</option>)}</select></Field>
        <Field label="Length"><select value={b.length} onChange={(e) => docCtl.setBrief({ length: e.target.value as typeof b.length })}><option value="short">Short</option><option value="medium">Medium</option><option value="long">Long</option></select></Field>
        <Field label="Tone"><select value={b.tone} onChange={(e) => docCtl.setBrief({ tone: e.target.value as typeof b.tone })}><option value="formal">Formal</option><option value="neutral">Neutral</option><option value="friendly">Friendly</option></select></Field>
      </div>
      <Field label="What should it say?"><Txt rows={4} max={2000} value={b.prompt} onChange={(v) => docCtl.setBrief({ prompt: v })} placeholder="e.g. A project proposal for a solar-powered water pump for our village school" /></Field>
      <Field label="Facts to include (optional)" hint="Names, dates, amounts, attendees, contact details, experience — used word for word"><Txt rows={3} max={4000} value={b.details} onChange={(v) => docCtl.setBrief({ details: v })} /></Field>
      <Field label="Audience (optional)"><Txt max={120} value={b.audience} onChange={(v) => docCtl.setBrief({ audience: v })} placeholder="e.g. the school principal, investors" /></Field>
      <SourcePick name={b.sourceName} onText={(t, n) => docCtl.setBrief({ source: t, sourceName: n })} onClear={() => docCtl.setBrief({ source: '', sourceName: '' })} />
      <div className="cs-actions">
        <button className="btn btn-primary" disabled={b.prompt.trim().length < 3 || !!s.busy} onClick={() => void docCtl.makePlan()}><Icon name="spark" /> Plan the sections</button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 2 · plan */
function Plan() {
  const s = docCtl.s; const p = s.plan; if (!p) return null;
  const letter = s.brief.kind === 'letter';
  return (
    <section className="cs-panel" aria-labelledby="cs-doc-plan-h">
      <div className="cs-panel-head"><h2 id="cs-doc-plan-h">Review the plan</h2><span className="muted small">{p.sections.length} sections · edit, reorder or remove before writing</span></div>
      <div className="cs-row">
        <Field label={letter ? 'Subject' : 'Title'}><Txt max={200} value={p.title} onChange={(v) => docCtl.editPlan((x) => ({ ...x, title: v }))} /></Field>
        <Field label={letter ? 'Recipient and address (one per line)' : 'Subtitle'}><Txt rows={letter ? 2 : undefined} max={300} value={p.subtitle} onChange={(v) => docCtl.editPlan((x) => ({ ...x, subtitle: v }))} /></Field>
      </div>
      <ol className="cs-outline">
        {p.sections.map((sec, i) => (
          <li key={i} className="cs-outline-item cs-outline-doc">
            <span className="cs-num">{i + 1}</span>
            <div className="cs-outline-body">
              {!letter && <input value={sec.heading} maxLength={200} onChange={(e) => docCtl.planSection(i, { heading: e.target.value })} aria-label={`Section ${i + 1} heading`} />}
              <input className="small" value={sec.intent} maxLength={300} placeholder="What this section should say" onChange={(e) => docCtl.planSection(i, { intent: e.target.value })} aria-label={`Section ${i + 1} purpose`} />
            </div>
            <div className="cs-tools">
              <button className="icon-btn" aria-label={`Move section ${i + 1} up`} disabled={i === 0} onClick={() => docCtl.planMove(i, -1)}>↑</button>
              <button className="icon-btn" aria-label={`Move section ${i + 1} down`} disabled={i === p.sections.length - 1} onClick={() => docCtl.planMove(i, 1)}>↓</button>
              <button className="icon-btn" aria-label={`Add a section after ${i + 1}`} disabled={p.sections.length >= 20} onClick={() => docCtl.planAdd(i)}><Icon name="plus" size={14} /></button>
              <button className="icon-btn" aria-label={`Remove section ${i + 1}`} disabled={p.sections.length <= 1} onClick={() => docCtl.planRemove(i)}><Icon name="trash" size={14} /></button>
            </div>
          </li>
        ))}
      </ol>
      <div className="cs-actions">
        <button className="btn btn-ghost" onClick={() => docCtl.reset()} disabled={!!s.busy}>Start over</button>
        <button className="btn" onClick={() => void docCtl.makePlan()} disabled={!!s.busy}><Icon name="retry" /> Re-plan</button>
        <button className="btn btn-primary" onClick={() => void docCtl.write()} disabled={!!s.busy}><Icon name="spark" /> Write the document</button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 3 · editor */
function Block({ b, shift }: { b: DocBlock; shift: number }) {
  switch (b.type) {
    case 'heading': { const L = Math.min(3, b.level + shift); return L === 1 ? <h2>{b.text}</h2> : L === 2 ? <h3>{b.text}</h3> : <h4>{b.text}</h4>; }
    case 'paragraph': return <>{b.text.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</>;
    case 'bullets': return b.ordered ? <ol>{b.items.map((x, i) => <li key={i}>{x}</li>)}</ol> : <ul>{b.items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
    case 'table': { const w = Math.max(b.header.length, ...b.rows.map((r) => r.length), 1); return <table>{b.header.length > 0 && <thead><tr>{Array.from({ length: w }, (_, k) => <th key={k}>{b.header[k] ?? ''}</th>)}</tr></thead>}<tbody>{b.rows.map((r, i) => <tr key={i}>{Array.from({ length: w }, (_, k) => <td key={k}>{r[k] ?? ''}</td>)}</tr>)}</tbody></table>; }
    default: return null;
  }
}
/** highlights [placeholders] so they are easy to spot in the preview */
function Page({ d, selected }: { d: DocDraft; selected: number }) {
  const st = d.style;
  return (
    <article className={`cs-paper cs-paper-${st.font} cs-kind-${st.kind}`} style={{ ['--doc-accent' as string]: `#${st.accent}`, ...(st.paper ? { background: `#${st.paper}` } : {}), ...(st.ink ? { color: `#${st.ink}` } : {}), ...(st.face ? { fontFamily: fontInfo(st.face).css } : {}) }} aria-label="Document preview">
      {st.header && <div className="cs-paper-header">{st.header}</div>}
      {st.kind === 'letter' ? (
        <header className="cs-paper-letter">
          {st.author && <p><strong>{st.author}</strong></p>}
          {st.date && <p className="cs-right">{st.date}</p>}
          {d.subtitle && d.subtitle.split(/\n+/).map((l, i) => <p key={i}>{l}</p>)}
          <p className="cs-subject"><strong>Subject: {d.title}</strong></p>
        </header>
      ) : st.kind === 'resume' ? (
        <header className="cs-paper-resume"><h1>{d.title}</h1>{d.subtitle && <p>{d.subtitle}</p>}</header>
      ) : (
        <header><h1>{d.title}</h1>{d.subtitle && <p className="cs-paper-sub">{d.subtitle}</p>}{(st.author || st.date) && <p className="cs-paper-meta">{[st.author, st.date].filter(Boolean).join(' · ')}</p>}</header>
      )}
      {d.sections.map((s, i) => (
        <section key={s.id || i} className={`cs-paper-sec ${i === selected ? 'on' : ''}`} onClick={() => docCtl.select(i)}>
          {s.pageBreak && i > 0 && <div className="cs-paper-break" aria-label="Page break">page break</div>}
          {s.heading && <h2>{s.heading}</h2>}
          {s.blocks.map((b, k) => <Block key={k} b={b} shift={s.heading ? 1 : 0} />)}
        </section>
      ))}
      {(st.footer || st.pageNumbers) && <div className="cs-paper-footer"><span>{st.footer}</span>{st.pageNumbers && <span>Page 1 of …</span>}</div>}
    </article>
  );
}

function SectionPanel({ d, i }: { d: DocDraft; i: number }) {
  const sec: DocSection | undefined = d.sections[i]; const busy = !!docCtl.s.busy; const rev = docCtl.s.rev;
  const [md, setMd] = useState(() => (sec ? blocksToMd(sec.blocks) : ''));
  const [ask, setAsk] = useState('');
  // reload the text when another section is chosen or the AI replaced it — not on every keystroke
  useEffect(() => { setMd(sec ? blocksToMd(sec.blocks) : ''); setAsk(''); }, [sec?.id, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!sec) return null;
  const letter = d.style.kind === 'letter';
  return (
    <aside className="cs-inspector" aria-label={`Edit section ${i + 1}`}>
      <div className="cs-panel-head"><h3>Section {i + 1}</h3><span className="muted small">of {d.sections.length}</span></div>
      {!letter && <Field label="Heading"><Txt max={200} value={sec.heading} onChange={(v) => docCtl.patchSection(i, { heading: v })} /></Field>}
      <Field label="Text" hint="## sub-heading · - bullet · 1. numbered · | table | rows (first row = header, then | --- |)">
        <textarea className="cs-md" rows={16} value={md} maxLength={40_000} onChange={(e) => { setMd(e.target.value); docCtl.patchSection(i, { blocks: mdToBlocks(e.target.value) }); }} spellCheck />
      </Field>
      <label className="cs-check"><input type="checkbox" checked={sec.pageBreak} onChange={(e) => docCtl.patchSection(i, { pageBreak: e.target.checked })} disabled={i === 0} /> Start on a new page</label>
      <fieldset className="cs-fs"><legend>Rewrite with AI</legend>
        <Txt rows={2} max={400} value={ask} onChange={setAsk} placeholder="e.g. more formal, shorter, add a table of risks" />
        <div className="cs-actions cs-actions-left">
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void docCtl.rewrite(i, ask.trim())}><Icon name="retry" size={14} /> {ask.trim() ? 'Rewrite' : 'Improve'}</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void docCtl.rewrite(i, ask.trim(), true)}>Write from scratch</button>
        </div>
      </fieldset>
    </aside>
  );
}

function StyleBar({ d }: { d: DocDraft }) {
  const st = d.style;
  return (
    <details className="cs-style">
      <summary><Icon name="palette" size={14} /> Page style — {DOC_KIND_LABEL[st.kind]}, {st.font === 'serif' ? 'serif' : 'sans-serif'}{st.pageNumbers ? ', page numbers' : ''}</summary>
      <div className="cs-row">
        <Field label="Type"><select value={st.kind} onChange={(e) => docCtl.setStyle({ kind: e.target.value as DocKind })}>{DOC_KINDS.map((k) => <option key={k} value={k}>{DOC_KIND_LABEL[k]}</option>)}</select></Field>
        <Field label="Font"><select value={st.font} onChange={(e) => docCtl.setStyle({ font: e.target.value as 'sans' | 'serif' })}><option value="sans">Sans-serif (Calibri / Helvetica)</option><option value="serif">Serif (Cambria / Times)</option></select></Field>
        <Field label="Heading colour"><input type="color" className="cs-color" value={`#${st.accent}`} onChange={(e) => docCtl.setStyle({ accent: e.target.value.slice(1).toUpperCase() })} /></Field>
        <label className="cs-check cs-check-field"><input type="checkbox" checked={st.pageNumbers} onChange={(e) => docCtl.setStyle({ pageNumbers: e.target.checked })} /> Page numbers</label>
      </div>
      <DocStylePanel style={st} />
      <div className="cs-row">
        <Field label="Header text"><Txt max={120} value={st.header} onChange={(v) => docCtl.setStyle({ header: v })} placeholder="e.g. Confidential — draft" /></Field>
        <Field label="Footer text"><Txt max={120} value={st.footer} onChange={(v) => docCtl.setStyle({ footer: v })} placeholder="e.g. Your organisation" /></Field>
        <Field label="Author"><Txt max={80} value={st.author} onChange={(v) => docCtl.setStyle({ author: v })} /></Field>
        <Field label="Date"><Txt max={40} value={st.date} onChange={(v) => docCtl.setStyle({ date: v })} placeholder={new Date().toLocaleDateString(undefined, { dateStyle: 'long' })} /></Field>
      </div>
    </details>
  );
}

function Editor() {
  const s = docCtl.s; const d = s.doc; if (!d) return null;
  const i = Math.min(s.selected, d.sections.length - 1); const busy = !!s.busy;
  const ph = docPlaceholders(d); const letter = d.style.kind === 'letter';
  return (
    <div className="cs-editor">
      <div className="cs-toolbar">
        <input className="cs-title-input" value={d.title} maxLength={200} onChange={(e) => docCtl.setMeta({ title: e.target.value || ' ' })} aria-label={letter ? 'Subject' : 'Document title'} />
        {letter
          ? <textarea className="cs-sub-input" rows={2} value={d.subtitle} maxLength={300} placeholder="Recipient and address (one per line)" onChange={(e) => docCtl.setMeta({ subtitle: e.target.value })} aria-label="Recipient" />
          : <input className="cs-sub-input" value={d.subtitle} maxLength={300} placeholder="Subtitle" onChange={(e) => docCtl.setMeta({ subtitle: e.target.value })} aria-label="Subtitle" />}
        <label className="cs-inline">Project <input value={d.project} maxLength={80} placeholder="none" onChange={(e) => docCtl.setMeta({ project: e.target.value })} /></label>
        <span className="cs-spacer" />
        <span className="small muted">{docWords(d).toLocaleString()} words</span>
        <button className="btn" disabled={busy} onClick={() => void docCtl.exportFile('docx')}><Icon name="download" /> Word</button>
        <button className="btn" disabled={busy} onClick={() => void docCtl.exportFile('pdf')}><Icon name="download" /> PDF</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm('Start a new document? This one stays in My files.')) docCtl.reset(); }}><Icon name="plus" /> New</button>
      </div>
      <StyleBar d={d} />
      {ph.length > 0 && <p className="cs-issues" role="note">To fill in before sending: {ph.slice(0, 8).map((p) => <button key={p.text} className="linkish" onClick={() => p.section >= 0 && docCtl.select(p.section)}>{p.text}</button>).reduce<ReactNode[]>((a, x, k) => (k ? [...a, ', ', x] : [x]), [])}{ph.length > 8 ? ` and ${ph.length - 8} more` : ''}</p>}
      <div className="cs-work cs-work-doc">
        <ol className="cs-sections" aria-label="Sections">
          {d.sections.map((sec, k) => (
            <li key={sec.id || k} className={k === i ? 'on' : ''}>
              <button className="cs-sec-btn" onClick={() => docCtl.select(k)} aria-current={k === i}><span className="cs-num">{k + 1}</span><span className="cs-sec-name">{sec.heading || (blocksToMd(sec.blocks).slice(0, 40) || 'Untitled')}</span></button>
              {k === i && <div className="cs-thumb-tools">
                <button className="icon-btn" aria-label="Move up" disabled={k === 0 || busy} onClick={() => docCtl.moveSection(k, k - 1)}>↑</button>
                <button className="icon-btn" aria-label="Move down" disabled={k === d.sections.length - 1 || busy} onClick={() => docCtl.moveSection(k, k + 1)}>↓</button>
                <button className="icon-btn" aria-label="Delete section" disabled={d.sections.length <= 1 || busy} onClick={() => docCtl.removeSection(k)}><Icon name="trash" size={14} /></button>
              </div>}
            </li>
          ))}
          <li><button className="btn btn-ghost btn-sm cs-add" disabled={d.sections.length >= 30 || busy} onClick={() => docCtl.addSection(i)}><Icon name="plus" size={14} /> Add section</button></li>
        </ol>
        <div className="cs-stage cs-stage-doc"><Page d={d} selected={i} /></div>
        <SectionPanel d={d} i={i} />
      </div>
    </div>
  );
}

export function DocumentMaker() {
  useStore(docCtl); const s = docCtl.s;
  return (
    <div className="cs-maker">
      <CommandBar busy={!!s.busy} onCommand={(t) => docCtl.command(t)} placeholder={s.doc ? 'e.g. “make section 2 more formal”, “use a serif font”, “export as Word”' : 'e.g. “write a leave application letter to my class teacher”'} />
      <Status busy={s.busy} err={s.error} note={s.note} progress={s.progress} onStop={() => docCtl.cancel()} />
      {s.phase === 'brief' && <Brief />}
      {s.phase === 'plan' && <Plan />}
      {s.phase === 'doc' && <Editor />}
    </div>
  );
}
