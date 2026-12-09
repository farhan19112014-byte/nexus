/**
 * Creation Studio — Design Studio: posters, banners, infographics, flowcharts, mind maps and process diagrams.
 * The preview is the exact SVG that downloads (also as PNG). AI pictures are offered only when the server has an
 * image model configured.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { useSnapshot, useStore } from '../components/hooks';
import { DESIGN_KIND_LABEL, DESIGN_KINDS, DESIGN_SIZES, DesignSchema, designThemes, designToSvg, type Design, type DesignKind, type DesignOf } from '../../shared/design';
import { designCtl } from './designController';
import { CommandBar, Field, Status, Txt } from './ui';

const KIND_HINT: Record<DesignKind, string> = {
  poster: 'Events, notices, campaigns', banner: 'Social posts, headers, covers', infographic: 'Facts and tips at a glance',
  flowchart: 'Decisions and procedures', mindmap: 'Ideas around one topic', process: 'Steps in order',
};
const KIND_ICON: Record<DesignKind, 'image' | 'layers' | 'chart' | 'grid' | 'spark' | 'play'> = { poster: 'image', banner: 'layers', infographic: 'chart', flowchart: 'grid', mindmap: 'spark', process: 'play' };

function Brief() {
  const s = designCtl.s; const b = s.brief;
  return (
    <section className="cs-panel cs-brief" aria-labelledby="cs-design-brief-h">
      <h2 id="cs-design-brief-h">New design</h2>
      <div className="cs-kinds" role="radiogroup" aria-label="Kind of design">
        {DESIGN_KINDS.map((k) => <button key={k} role="radio" aria-checked={b.kind === k} className={`cs-kind ${b.kind === k ? 'on' : ''}`} onClick={() => designCtl.setBrief({ kind: k })}><Icon name={KIND_ICON[k]} /><strong>{DESIGN_KIND_LABEL[k]}</strong><small>{KIND_HINT[k]}</small></button>)}
      </div>
      <Field label="What is it about?"><Txt rows={3} max={2000} value={b.prompt} onChange={(v) => designCtl.setBrief({ prompt: v })} placeholder={b.kind === 'flowchart' ? 'e.g. How a student applies for leave' : b.kind === 'poster' ? 'e.g. Our school science fair' : 'e.g. How to save water at school'} /></Field>
      {(b.kind === 'poster' || b.kind === 'banner' || b.kind === 'infographic') && <Field label="Facts to use (optional)" hint="Dates, place, prices, figures, contact — used exactly; nothing is made up"><Txt rows={2} max={3000} value={b.details} onChange={(v) => designCtl.setBrief({ details: v })} /></Field>}
      <div className="cs-actions"><button className="btn btn-primary" disabled={b.prompt.trim().length < 3 || !!s.busy} onClick={() => void designCtl.make()}><Icon name="spark" /> Create design</button></div>
    </section>
  );
}

/** a list of small records with add / remove / reorder */
function list<T>({ items, render, make, max, min = 0, label }: { items: T[]; render: (x: T, set: (p: Partial<T>) => void, k: number) => ReactNode; make: () => T; max: number; min?: number; label: string }) {
  const put = (k: number, p: Partial<T>) => items.map((x, j) => (j === k ? { ...x, ...p } : x));
  return { node: (onChange: (v: T[]) => void) => (
    <div className="cs-list">
      {items.map((x, k) => (
        <div key={k} className="cs-list-item">
          <div className="cs-list-body">{render(x, (p) => onChange(put(k, p)), k)}</div>
          <div className="cs-tools cs-tools-col">
            <button className="icon-btn" aria-label={`Move ${label} ${k + 1} up`} disabled={k === 0} onClick={() => { const a = items.slice(); [a[k - 1], a[k]] = [a[k], a[k - 1]]; onChange(a); }}>↑</button>
            <button className="icon-btn" aria-label={`Remove ${label} ${k + 1}`} disabled={items.length <= min} onClick={() => onChange(items.filter((_, j) => j !== k))}><Icon name="close" size={12} /></button>
          </div>
        </div>
      ))}
      {items.length < max && <button className="btn btn-ghost btn-sm" onClick={() => onChange([...items, make()])}><Icon name="plus" size={14} /> Add {label}</button>}
    </div>
  ) };
}

function Fields({ d }: { d: Design }) {
  const set = (p: Record<string, unknown>) => designCtl.patch(p as Partial<Design>);
  switch (d.kind) {
    case 'poster': case 'banner': {
      const sizes = Object.entries(DESIGN_SIZES[d.kind]) as [string, readonly [number, number, string]][];
      const poster = d.kind === 'poster' ? d : null;
      return (
        <>
          <Field label="Size"><select value={d.size} onChange={(e) => set({ size: e.target.value })}>{sizes.map(([k, v]) => <option key={k} value={k}>{v[2]}</option>)}</select></Field>
          <Field label="Headline"><Txt rows={2} max={d.kind === 'poster' ? 80 : 60} value={d.headline} onChange={(v) => set({ headline: v })} /></Field>
          <Field label="Subheading"><Txt rows={2} max={d.kind === 'poster' ? 140 : 120} value={d.subhead} onChange={(v) => set({ subhead: v })} /></Field>
          {poster && <Field label="Body"><Txt rows={3} max={400} value={poster.body} onChange={(v) => set({ body: v })} /></Field>}
          {poster && <Field label="Details (date, time, place…)">{list<{ v: string }>({ items: poster.details.map((v) => ({ v })), max: 4, label: 'detail', make: () => ({ v: 'Detail' }), render: (x, put) => <input value={x.v} maxLength={80} onChange={(e) => put({ v: e.target.value })} aria-label="Detail" /> }).node((v) => set({ details: v.map((x) => x.v) }))}</Field>}
          <Field label="Button text"><Txt max={d.kind === 'poster' ? 40 : 30} value={d.cta} onChange={(v) => set({ cta: v })} placeholder="e.g. Register now" /></Field>
          {poster && <Field label="Footer"><Txt max={80} value={poster.footer} onChange={(v) => set({ footer: v })} placeholder="Organiser or contact" /></Field>}
        </>
      );
    }
    case 'infographic': return (
      <>
        <Field label="Headline"><Txt rows={2} max={80} value={d.headline} onChange={(v) => set({ headline: v })} /></Field>
        <Field label="Subheading"><Txt rows={2} max={160} value={d.subhead} onChange={(v) => set({ subhead: v })} /></Field>
        <Field label="Big numbers (only real figures)">{list({ items: d.stats, max: 4, label: 'number', make: () => ({ value: '0', label: 'Label' }), render: (x, put) => <div className="cs-row cs-row-tight"><input value={x.value} maxLength={16} aria-label="Value" onChange={(e) => put({ value: e.target.value })} /><input value={x.label} maxLength={60} aria-label="Label" onChange={(e) => put({ label: e.target.value })} /></div> }).node((v) => set({ stats: v }))}</Field>
        <Field label="Points">{list({ items: d.points, max: 6, min: 1, label: 'point', make: () => ({ heading: 'New point', text: '' }), render: (x, put) => <><input value={x.heading} maxLength={50} aria-label="Heading" onChange={(e) => put({ heading: e.target.value })} /><textarea rows={2} value={x.text} maxLength={160} aria-label="Text" onChange={(e) => put({ text: e.target.value })} /></> }).node((v) => set({ points: v }))}</Field>
        <Field label="Source"><Txt max={160} value={d.source} onChange={(v) => set({ source: v })} placeholder="Where the facts come from" /></Field>
      </>
    );
    case 'process': return <Field label="Steps">{list({ items: d.steps, max: 8, min: 2, label: 'step', make: () => ({ title: 'New step', text: '' }), render: (x, put) => <><input value={x.title} maxLength={40} aria-label="Step" onChange={(e) => put({ title: e.target.value })} /><textarea rows={2} value={x.text} maxLength={120} aria-label="Detail" onChange={(e) => put({ text: e.target.value })} /></> }).node((v) => set({ steps: v }))}</Field>;
    case 'mindmap': return (
      <>
        <Field label="Centre"><Txt max={40} value={d.center} onChange={(v) => set({ center: v })} /></Field>
        <Field label="Branches" hint="Sub-topics separated by commas">{list({ items: d.branches, max: 8, min: 2, label: 'branch', make: () => ({ label: 'Branch', children: [] as string[] }), render: (x, put) => <><input value={x.label} maxLength={40} aria-label="Branch" onChange={(e) => put({ label: e.target.value })} /><BranchKids value={x.children} onChange={(c) => put({ children: c })} /></> }).node((v) => set({ branches: v }))}</Field>
      </>
    );
    case 'flowchart': return <FlowFields d={d} />;
  }
}
function BranchKids({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [t, setT] = useState(value.join(', ')); useEffect(() => setT(value.join(', ')), [value]);
  return <input value={t} placeholder="Sub-topics, separated by commas" aria-label="Sub-topics" onChange={(e) => setT(e.target.value)} onBlur={() => onChange(t.split(',').map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 5))} />;
}
function FlowFields({ d }: { d: DesignOf<'flowchart'> }) {
  const set = (p: Partial<DesignOf<'flowchart'>>) => designCtl.patch(p as Partial<Design>);
  const nextId = () => { let k = d.nodes.length + 1; while (d.nodes.some((n) => n.id === `n${k}`)) k++; return `n${k}`; };
  return (
    <>
      <Field label="Boxes">
        <div className="cs-list">
          {d.nodes.map((n, k) => (
            <div key={n.id} className="cs-row cs-row-tight">
              <input value={n.label} maxLength={60} aria-label={`Box ${k + 1}`} onChange={(e) => set({ nodes: d.nodes.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })} />
              <select value={n.shape} aria-label="Shape" onChange={(e) => set({ nodes: d.nodes.map((x, j) => (j === k ? { ...x, shape: e.target.value as typeof n.shape } : x)) })}><option value="start">Start</option><option value="process">Step</option><option value="decision">Decision</option><option value="io">Input / output</option><option value="end">End</option></select>
              <button className="icon-btn" aria-label={`Remove box ${k + 1}`} disabled={d.nodes.length <= 2} onClick={() => set({ nodes: d.nodes.filter((_, j) => j !== k), edges: d.edges.filter((e) => e.from !== n.id && e.to !== n.id) })}><Icon name="close" size={12} /></button>
            </div>
          ))}
          {d.nodes.length < 16 && <button className="btn btn-ghost btn-sm" onClick={() => set({ nodes: [...d.nodes, { id: nextId(), label: 'New step', shape: 'process' }] })}><Icon name="plus" size={14} /> Add box</button>}
        </div>
      </Field>
      <Field label="Arrows">
        <div className="cs-list">
          {d.edges.map((e, k) => (
            <div key={k} className="cs-row cs-row-tight">
              <select value={e.from} aria-label="From" onChange={(x) => set({ edges: d.edges.map((y, j) => (j === k ? { ...y, from: x.target.value } : y)) })}>{d.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select>
              <span aria-hidden>→</span>
              <select value={e.to} aria-label="To" onChange={(x) => set({ edges: d.edges.map((y, j) => (j === k ? { ...y, to: x.target.value } : y)) })}>{d.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select>
              <input value={e.label} maxLength={20} placeholder="label" aria-label="Arrow label" onChange={(x) => set({ edges: d.edges.map((y, j) => (j === k ? { ...y, label: x.target.value } : y)) })} />
              <button className="icon-btn" aria-label={`Remove arrow ${k + 1}`} onClick={() => set({ edges: d.edges.filter((_, j) => j !== k) })}><Icon name="close" size={12} /></button>
            </div>
          ))}
          {d.edges.length < 24 && <button className="btn btn-ghost btn-sm" onClick={() => set({ edges: [...d.edges, { from: d.nodes[0].id, to: d.nodes[d.nodes.length - 1].id, label: '' }] })}><Icon name="plus" size={14} /> Add arrow</button>}
        </div>
      </Field>
    </>
  );
}

function Picture({ d }: { d: Design }) {
  const caps = useSnapshot().caps; const on = caps?.image?.configured ?? false;
  const ref = useRef<HTMLInputElement>(null); const [ask, setAsk] = useState('');
  const uses = d.kind === 'poster' || d.kind === 'banner' || d.kind === 'infographic';
  if (!uses) return null;
  return (
    <fieldset className="cs-fs"><legend>Picture</legend>
      {d.image && <img className="cs-thumbimg" src={d.image.data} alt="" />}
      <div className="cs-actions cs-actions-left">
        <button className="btn btn-sm" onClick={() => ref.current?.click()}><Icon name="upload" size={14} /> {d.image ? 'Replace' : 'Upload'}</button>
        {d.image && <button className="btn btn-ghost btn-sm" onClick={() => designCtl.removeImage()}><Icon name="trash" size={14} /> Remove</button>}
      </div>
      {d.image && <Field label="Describe the picture"><Txt max={200} value={d.image.alt} onChange={(v) => designCtl.patch({ image: { ...d.image!, alt: v } })} /></Field>}
      {on ? <div className="cs-gen"><Txt rows={2} max={600} value={ask} onChange={setAsk} placeholder="Describe a picture for the AI to draw" /><button className="btn btn-sm" disabled={ask.trim().length < 3 || !!designCtl.s.busy} onClick={() => void designCtl.generateImage(ask.trim())}><Icon name="spark" size={14} /> Generate</button></div>
        : <p className="small muted">{caps?.image?.note ?? 'AI pictures need an image model on the NEXUS server.'} You can still upload your own.</p>}
      <input ref={ref} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const f = e.target.files?.[0]; if (f) void designCtl.setImageFile(f); e.target.value = ''; }} />
    </fieldset>
  );
}

function Editor({ d }: { d: Design }) {
  const busy = !!designCtl.s.busy; const [ask, setAsk] = useState('');
  const valid = DesignSchema.safeParse(d);
  const { svg, width, height } = useMemo(() => designToSvg(valid.success ? valid.data : d), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const url = useMemo(() => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), [svg]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className="cs-editor">
      <div className="cs-toolbar">
        <input className="cs-title-input" value={d.title} maxLength={120} placeholder={DESIGN_KIND_LABEL[d.kind]} onChange={(e) => designCtl.patch({ title: e.target.value })} aria-label="Design name" />
        <label className="cs-inline">Colours <select value={d.theme} onChange={(e) => designCtl.patch({ theme: e.target.value } as Partial<Design>)}>{designThemes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="cs-inline">Accent <input type="color" value={`#${d.accent ?? '2F6BFF'}`} onChange={(e) => designCtl.patch({ accent: e.target.value.slice(1).toUpperCase() })} />{d.accent && <button className="linkish" onClick={() => designCtl.update((x) => { const { accent: _a, ...r } = x as Design & { accent?: string }; return r as Design; })}>reset</button>}</label>
        <span className="cs-spacer" /><span className="small muted">{width} × {height}px</span>
        <button className="btn" disabled={busy || !valid.success} onClick={() => void designCtl.exportFile('png')}><Icon name="download" /> PNG</button>
        <button className="btn" disabled={busy || !valid.success} onClick={() => void designCtl.exportFile('svg')}><Icon name="download" /> SVG</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm('Start a new design? This one stays in My files.')) designCtl.reset(); }}><Icon name="plus" /> New</button>
      </div>
      {!valid.success && <p className="cs-issues" role="alert">{valid.error.issues[0].path.join(' › ')}: {valid.error.issues[0].message}</p>}
      <div className="cs-work cs-work-design">
        <div className="cs-stage cs-design-stage"><img src={url} alt={`Preview: ${DESIGN_KIND_LABEL[d.kind]}`} style={{ aspectRatio: `${width} / ${height}` }} /></div>
        <aside className="cs-inspector">
          <Fields d={d} />
          <Picture d={d} />
          <fieldset className="cs-fs"><legend>Rewrite with AI</legend>
            <Txt rows={2} max={400} value={ask} onChange={setAsk} placeholder="e.g. shorter headline, more formal, add a step for review" />
            <button className="btn btn-primary btn-sm" disabled={busy || ask.trim().length < 3} onClick={() => void designCtl.rewrite(ask.trim())}><Icon name="retry" size={14} /> Rewrite</button>
          </fieldset>
        </aside>
      </div>
    </div>
  );
}

export function DesignStudio() {
  useStore(designCtl); const s = designCtl.s;
  return (
    <div className="cs-maker">
      <CommandBar busy={!!s.busy} onCommand={(t) => designCtl.command(t)} placeholder={s.design ? 'e.g. “make it green”, “shorter headline”, “make it square”, “export as PNG”' : 'e.g. “make a poster for our science fair on 15 January”'} />
      <Status busy={s.busy} err={s.error} note={s.note} />
      {s.phase === 'brief' || !s.design ? <Brief /> : <Editor d={s.design} />}
    </div>
  );
}
