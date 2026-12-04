/**
 * NEXUS Studios — one workspace per department, all sharing the same intelligence engine on the NEXUS server:
 * Documents (3), Research (2), Education (6), Developer (4), Data (7), Creative (5), plus an honest overview of every
 * department's state. Every button here calls a real server feature; nothing is a mock-up.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { zipSync, strToU8 } from 'fflate';
import { Icon, type IconName } from '../components/Icon';
import { ThemeToggle } from '../components/ThemeToggle';
import { companion, memory } from '../core/runtime';
import { useSnapshot, useStore } from '../components/hooks';
import { Link, PATHS, useTitle } from '../router';
import { Logo } from '../site/Site';
import { PRODUCT_NAME } from '../../shared/identity';
import { DocSpecSchema, specFromExtracted, type DocFormat, type DocSpec } from '../../shared/docSpec';
import { profile, profileText, type ColumnProfile } from '../../shared/dataStats';
import { KIND_LABEL, PAPER_PRESETS, QUESTION_KINDS, totalMarks, type GeneratedPaper, type PaperBlueprint, type PaperLanguage, type QuestionKind } from '../../shared/paper';
import { download, extract, saveBlob, studioPost, type Extracted } from './api';

type Tab = 'overview' | 'documents' | 'research' | 'education' | 'developer' | 'data' | 'creative';
const TABS: [Tab, string, IconName][] = [
  ['overview', 'Departments', 'grid'], ['documents', 'Documents', 'file'], ['research', 'Research', 'search'], ['education', 'Education', 'book'],
  ['developer', 'Developer', 'code'], ['data', 'Data', 'chart'], ['creative', 'Creative', 'image'],
];
const FORMATS: [DocFormat, string][] = [['docx', 'Word'], ['pdf', 'PDF'], ['pptx', 'PowerPoint'], ['xlsx', 'Excel']];

/* ------------------------------------------------------------------ shared pieces */
function useAsync() {
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const run = async <T,>(label: string, f: () => Promise<T>): Promise<T | undefined> => {
    setBusy(label); setErr(null);
    try { return await f(); } catch (e) { setErr((e as Error).message); return undefined; } finally { setBusy(null); }
  };
  return { busy, err, setErr, run };
}
function Status({ busy, err }: { busy: string | null; err: string | null }) {
  return <>{busy && <p className="st-busy" role="status"><span className="spinner" aria-hidden /> {busy}…</p>}{err && <p className="st-err" role="alert">{err}</p>}</>;
}
function FilePick({ onFile, accept, label = 'Upload a file' }: { onFile: (x: Extracted) => void; accept?: string; label?: string }) {
  const a = useAsync(); const ref = useRef<HTMLInputElement>(null); const [name, setName] = useState('');
  const pick = async (f?: File) => { if (!f) return; setName(f.name); const x = await a.run('Reading the file', () => extract(f)); if (x) onFile(x); };
  return (
    <div className="st-file" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files?.[0]); }}>
      <button className="btn" onClick={() => ref.current?.click()}><Icon name="upload" /> {label}</button>
      <span className="small muted">{name || 'PDF, Word, Excel, PowerPoint, CSV or text · up to 10 MB · or drop it here'}</span>
      <input ref={ref} type="file" hidden accept={accept ?? '.pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md,.json,.js,.ts,.py,.java,.c,.cpp,.html,.css'} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} data-testid="studio-file" />
      <Status {...a} />
    </div>
  );
}
function ExtractedInfo({ x }: { x: Extracted }) {
  return (
    <div className="st-card">
      <p><strong>{x.name}</strong> · {x.kind.toUpperCase()} · {(x.bytes / 1024).toFixed(0)} KB{x.pages ? ` · ${x.pages} ${x.kind === 'pptx' ? 'slides' : 'pages'}` : ''}{x.tables.length ? ` · ${x.tables.length} table(s)` : ''} · {x.text.length.toLocaleString()} characters</p>
      {x.warnings.map((w) => <p key={w} className="small st-warn">{w}</p>)}
      <details><summary>Show the extracted text</summary><pre className="st-pre">{x.text.slice(0, 20000)}{x.text.length > 20000 ? '\n…' : ''}</pre></details>
    </div>
  );
}
function Downloads({ doc, formats = FORMATS }: { doc: DocSpec; formats?: [DocFormat, string][] }) {
  const a = useAsync();
  return (
    <div className="st-row" role="group" aria-label="Download">
      <span className="small muted">Download as</span>
      {formats.map(([f, label]) => <button key={f} className="btn btn-ghost" disabled={!!a.busy} onClick={() => void a.run(`Creating the ${label} file`, () => download(f, doc))} data-testid={`dl-${f}`}><Icon name="download" /> {label}</button>)}
      <Status {...a} />
    </div>
  );
}
function DocPreview({ doc }: { doc: DocSpec }) {
  return (
    <article className="st-doc">
      <h2>{doc.title}</h2>{doc.subtitle && <p className="muted">{doc.subtitle}</p>}
      {doc.blocks.map((b, i) => {
        if (b.type === 'heading') return b.level === 1 ? <h3 key={i}>{b.text}</h3> : <h4 key={i}>{b.text}</h4>;
        if (b.type === 'paragraph') return <p key={i}>{b.text}</p>;
        if (b.type === 'bullets') return b.ordered ? <ol key={i}>{b.items.map((t, k) => <li key={k}>{t}</li>)}</ol> : <ul key={i}>{b.items.map((t, k) => <li key={k}>{t}</li>)}</ul>;
        if (b.type === 'table') return <Table key={i} header={b.header} rows={b.rows.slice(0, 50)} />;
        return <hr key={i} />;
      })}
    </article>
  );
}
function Table({ header, rows }: { header: string[]; rows: string[][] }) {
  return <div className="st-table-wrap"><table className="st-table">{header.length > 0 && <thead><tr>{header.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>}<tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>;
}
const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="st-field"><span>{label}</span>{children}</label>;

/* ------------------------------------------------------------------ Documents (Department 3) */
function Documents() {
  const [x, setX] = useState<Extracted | null>(null);
  const [prompt, setPrompt] = useState(''); const [format, setFormat] = useState<DocFormat>('docx');
  const [doc, setDoc] = useState<DocSpec | null>(null); const a = useAsync();
  const make = (p: string, f: DocFormat) => a.run(x ? `Working on ${x.name}` : 'Writing the document', async () => {
    const r = await studioPost<{ doc: DocSpec }>('/api/studio/document', { prompt: p, format: f, source: x?.text.slice(0, 60000) ?? '', sourceName: x?.name ?? '' });
    setDoc(r.doc); setFormat(f);
  });
  return (
    <section className="st-pane" aria-labelledby="h-docs">
      <h2 id="h-docs">Document studio</h2>
      <p className="muted">Read PDFs, Word, Excel and PowerPoint files; summarise them, pull out data, convert them, or write new documents. Files are read in memory and not stored.</p>
      <FilePick onFile={(f) => { setX(f); setDoc(null); }} />
      {x && <>
        <ExtractedInfo x={x} />
        <div className="st-row">
          <button className="btn" onClick={() => void make('Summarise this document: key points, decisions, figures and any action items.', 'docx')}>Summarise</button>
          <button className="btn" onClick={() => void make('Extract every table, list of figures and key data from this material into clean, well-labelled tables.', 'xlsx')}>Extract data to Excel</button>
          <button className="btn" onClick={() => void make('Turn this material into a clear presentation.', 'pptx')}>Make slides from it</button>
        </div>
        <div className="st-row"><span className="small muted">Convert without AI:</span>{FORMATS.filter(([f]) => f !== x.kind).map(([f, l]) => <button key={f} className="btn btn-ghost" onClick={() => void a.run(`Converting to ${l}`, () => download(f, specFromExtracted(x.name, x.text, x.tables)))}>{l}</button>)}</div>
        {x.tables.slice(0, 3).map((t) => <details key={t.name}><summary>Table: {t.name} ({t.rows.length} rows)</summary><Table header={t.rows[0] ?? []} rows={t.rows.slice(1, 30)} /></details>)}
      </>}
      <form className="st-form" onSubmit={(e) => { e.preventDefault(); if (prompt.trim().length >= 3) void make(prompt, format); }}>
        <Field label={x ? `What should NEXUS make from ${x.name}?` : 'Describe the document to write'}><textarea rows={3} value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} placeholder={x ? 'e.g. A one-page brief for my manager' : 'e.g. A study plan for Class 10 board exams, week by week'} /></Field>
        <Field label="Format"><select value={format} onChange={(e) => setFormat(e.target.value as DocFormat)}>{FORMATS.map(([f, l]) => <option key={f} value={f}>{l}</option>)}</select></Field>
        <button className="btn primary" disabled={prompt.trim().length < 3 || !!a.busy}>Create</button>
      </form>
      <Status {...a} />
      {doc && <><Downloads doc={doc} formats={[FORMATS.find(([f]) => f === format)!, ...FORMATS.filter(([f]) => f !== format)]} /><DocPreview doc={doc} /></>}
    </section>
  );
}

/* ------------------------------------------------------------------ Research (Department 2) */
interface ReportOut { report: { title: string; summary: string; sections: { heading: string; paragraphs: string[] }[]; uncertain: string[] }; sources: { id: number; title: string; url: string; domain: string; retrievedAt: string; credibility: string }[]; claims: { claim: string; status: string; sources: number[] }[]; removedCitations: number; doc: DocSpec; provider: string; searchErrors: string[] }
function Research() {
  const [q, setQ] = useState(''); const [r, setR] = useState<ReportOut | null>(null); const a = useAsync();
  const caps = useSnapshot().caps;
  return (
    <section className="st-pane" aria-labelledby="h-res">
      <h2 id="h-res">Research studio</h2>
      <p className="muted">Searches several sources, checks which claims are confirmed by more than one, and writes a report that cites them. Facts without a source are left out.{caps && !caps.research.configured ? ` Search provider: Wikipedia (set RESEARCH_PROVIDER=tavily or searxng on the server for the wider web).` : ''}</p>
      <form className="st-form" onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 5) void a.run('Searching sources and writing the report', async () => setR(await studioPost<ReportOut>('/api/studio/report', { question: q }, 180_000))); }}>
        <Field label="Research question"><input value={q} maxLength={400} onChange={(e) => setQ(e.target.value)} placeholder="e.g. How does India's UPI payment system work and how widely is it used?" /></Field>
        <button className="btn primary" disabled={q.trim().length < 5 || !!a.busy}>Research</button>
      </form>
      <Status {...a} />
      {r && <>
        <Downloads doc={r.doc} formats={[['pdf', 'PDF'], ['docx', 'Word']]} />
        <article className="st-doc">
          <h2>{r.report.title}</h2>
          <p><strong>{r.report.summary}</strong></p>
          {r.report.sections.map((s) => <div key={s.heading}><h3>{s.heading}</h3>{s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>)}
          {r.report.uncertain.length > 0 && <><h3>Uncertain or unverified</h3><ul>{r.report.uncertain.map((u, i) => <li key={i}>{u}</li>)}</ul></>}
          <h3>Claims checked</h3>
          <ul>{r.claims.map((c, i) => <li key={i}><span className={`badge v-${c.status}`}>{c.status}</span> {c.claim} <span className="muted small">[{c.sources.join('][')}]</span></li>)}</ul>
          <h3>Sources</h3>
          <ol>{r.sources.map((s) => <li key={s.id} value={s.id}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> <span className="muted small">· {s.domain} · {s.credibility} credibility · retrieved {s.retrievedAt.slice(0, 10)}</span></li>)}</ol>
          {r.removedCitations > 0 && <p className="small st-warn">{r.removedCitations} citation(s) to sources that do not exist were removed.</p>}
        </article>
      </>}
    </section>
  );
}

/* ------------------------------------------------------------------ Board-format question paper (Education) */
type PaperOut = { paper: GeneratedPaper; docs: { paper: DocSpec; key: DocSpec }; totalMarks: number };
const fromPreset = (id: string, keep?: PaperBlueprint): PaperBlueprint => {
  const p = PAPER_PRESETS.find((x) => x.id === id) ?? PAPER_PRESETS[0];
  return { school: keep?.school ?? '', exam: keep?.exam || 'Half-yearly examination', subject: keep?.subject ?? '', language: keep?.language ?? 'english', ...p.blueprint, sections: p.blueprint.sections.map((x) => ({ ...x })) };
};
function BoardPaper() {
  const [preset, setPreset] = useState(PAPER_PRESETS[0].id);
  const [b, setB] = useState<PaperBlueprint>(() => fromPreset(PAPER_PRESETS[0].id));
  const [topic, setTopic] = useState(''); const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed');
  const [x, setX] = useState<Extracted | null>(null); const [out, setOut] = useState<PaperOut | null>(null);
  const a = useAsync();
  const total = totalMarks(b);
  const count = b.sections.reduce((n, s) => n + s.count + s.choice, 0);
  const sec = (i: number, patch: Partial<PaperBlueprint['sections'][number]>) => setB({ ...b, sections: b.sections.map((s, k) => { if (k !== i) return s; const n = { ...s, ...patch }; return { ...n, choice: Math.min(n.choice, n.count) }; }) });
  const num = (v: string, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || lo));
  const note = PAPER_PRESETS.find((p) => p.id === preset)?.note;
  const ready = b.subject.trim() && b.classLevel.trim() && b.exam.trim() && (topic.trim().length >= 2 || !!x) && count <= 80;
  return (
    <section className="st-pane" aria-labelledby="h-paper">
      <h2 id="h-paper">Board question paper</h2>
      <p className="muted">A full exam paper in your board's format, with sections, marks, internal choice (OR) and a separate answer key, in English, Hindi or both. Prints as PDF or Word.</p>
      <form className="st-form" onSubmit={(e) => { e.preventDefault(); void a.run(`Writing a ${total}-mark paper (this can take a minute or two)`, async () => { setOut(await studioPost<PaperOut>('/api/studio/paper', { blueprint: b, topic, difficulty, source: x?.text.slice(0, 60000) ?? '', sourceName: x?.name ?? '' }, 170_000)); }); }}>
        <div className="st-grid">
          <Field label="Format"><select value={preset} onChange={(e) => { setPreset(e.target.value); setB(fromPreset(e.target.value, b)); }} data-testid="paper-preset">{PAPER_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Language"><select value={b.language} onChange={(e) => setB({ ...b, language: e.target.value as PaperLanguage })} data-testid="paper-language"><option value="english">English</option><option value="hindi">हिंदी (Hindi)</option><option value="bilingual">Hindi + English</option></select></Field>
          <Field label="School name (optional)"><input value={b.school} maxLength={120} onChange={(e) => setB({ ...b, school: e.target.value })} placeholder="e.g. Govt. High School, Imamganj" /></Field>
          <Field label="Exam"><input value={b.exam} maxLength={120} onChange={(e) => setB({ ...b, exam: e.target.value })} /></Field>
          <Field label="Class"><input value={b.classLevel} maxLength={40} onChange={(e) => setB({ ...b, classLevel: e.target.value })} placeholder="e.g. 10" /></Field>
          <Field label="Subject"><input value={b.subject} maxLength={60} onChange={(e) => setB({ ...b, subject: e.target.value })} placeholder="e.g. Science" data-testid="paper-subject" /></Field>
          <Field label="Time (minutes)"><input type="number" min={10} max={300} value={b.minutes} onChange={(e) => setB({ ...b, minutes: num(e.target.value, 10, 300) })} /></Field>
          <Field label="Difficulty"><select value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}><option>mixed</option><option>easy</option><option>medium</option><option>hard</option></select></Field>
        </div>
        {note && <p className="small st-warn">{note}</p>}
        <div className="st-table-wrap"><table className="st-table" aria-label="Paper blueprint">
          <thead><tr><th>Section</th><th>Question type</th><th>Questions</th><th>Marks each</th><th>With OR choice</th><th>Marks</th><th /></tr></thead>
          <tbody>{b.sections.map((s, i) => <tr key={i}>
            <td>{'ABCDEF'[i]}</td>
            <td><select value={s.kind} aria-label={`Section ${'ABCDEF'[i]} type`} onChange={(e) => sec(i, { kind: e.target.value as QuestionKind })}>{QUESTION_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k].en}</option>)}</select></td>
            <td><input type="number" min={1} max={40} value={s.count} aria-label={`Section ${'ABCDEF'[i]} questions`} onChange={(e) => sec(i, { count: num(e.target.value, 1, 40) })} /></td>
            <td><input type="number" min={1} max={10} value={s.marks} aria-label={`Section ${'ABCDEF'[i]} marks each`} onChange={(e) => sec(i, { marks: num(e.target.value, 1, 10) })} /></td>
            <td><input type="number" min={0} max={s.count} value={s.choice} aria-label={`Section ${'ABCDEF'[i]} OR choices`} onChange={(e) => sec(i, { choice: num(e.target.value, 0, s.count) })} /></td>
            <td>{s.count * s.marks}</td>
            <td>{b.sections.length > 1 && <button type="button" className="link" onClick={() => setB({ ...b, sections: b.sections.filter((_, k) => k !== i) })}>remove</button>}</td>
          </tr>)}</tbody>
          <tfoot><tr><td colSpan={5}>{b.sections.length < 6 && <button type="button" className="link" onClick={() => setB({ ...b, sections: [...b.sections, { kind: 'short', count: 2, marks: 2, choice: 0 }] })}>+ add a section</button>}</td><td><strong data-testid="paper-total">{total}</strong></td><td /></tr></tfoot>
        </table></div>
        {count > 80 && <p className="st-err" role="alert">That is {count} questions including OR alternatives; the limit is 80.</p>}
        <Field label="Chapters / topics to cover"><textarea rows={2} maxLength={600} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Ch 6 Life Processes, Ch 10 Light – Reflection and Refraction, Ch 12 Electricity" data-testid="paper-topic" /></Field>
        <FilePick label="Use a chapter / my notes (optional)" onFile={setX} />
        {x && <p className="small">Questions will come only from <strong>{x.name}</strong>. <button type="button" className="link" onClick={() => setX(null)}>remove</button></p>}
        <button className="btn primary" disabled={!ready || !!a.busy} data-testid="paper-generate">Make the paper ({total} marks)</button>
      </form>
      <Status {...a} />
      {out && <>
        <div className="st-row"><span className="small muted">Question paper:</span><Downloads doc={out.docs.paper} formats={[['pdf', 'PDF'], ['docx', 'Word']]} /></div>
        <div className="st-row"><span className="small muted">Answer key (separate):</span><Downloads doc={out.docs.key} formats={[['pdf', 'PDF'], ['docx', 'Word']]} /></div>
        <p className="small muted">Written by AI: read every question and answer before printing.</p>
        <article className="st-doc" data-testid="paper-preview">
          <h2>{out.docs.paper.title}</h2>{out.docs.paper.subtitle && <p className="muted">{out.docs.paper.subtitle}</p>}
          {out.docs.paper.blocks.map((blk, i) => blk.type === 'heading' ? <h3 key={i}>{blk.text}</h3> : blk.type === 'paragraph' ? <p key={i} style={{ whiteSpace: 'pre-line' }}>{blk.text}</p> : blk.type === 'bullets' ? <ol key={i}>{blk.items.map((it, k) => <li key={k}>{it}</li>)}</ol> : null)}
        </article>
      </>}
    </section>
  );
}

/* ------------------------------------------------------------------ Education (Department 6) */
type Q = { type: 'mcq' | 'short' | 'long'; question: string; options: string[]; answer: number | string; explanation: string; marks: number };
type QuizOut = { quiz: { title: string; instructions: string; questions: Q[]; flashcards: { front: string; back: string }[] } };
function quizDocs(q: QuizOut['quiz']): { paper: DocSpec; key: DocSpec } {
  const L = 'ABCDEF';
  const paper = DocSpecSchema.parse({ title: q.title, subtitle: q.instructions, blocks: q.flashcards.length && !q.questions.length
    ? [{ type: 'table', name: 'Flashcards', header: ['Front', 'Back'], rows: q.flashcards.map((f) => [f.front, f.back]) }]
    : q.questions.flatMap((x, i) => [{ type: 'paragraph', text: `Q${i + 1}. ${x.question}${x.marks > 1 ? `  [${x.marks} marks]` : ''}` }, ...(x.options.length ? [{ type: 'bullets', items: x.options.map((o, k) => `(${L[k]}) ${o}`) }] : [])]) });
  const key = DocSpecSchema.parse({ title: `${q.title} — answer key`, blocks: q.questions.flatMap((x, i) => [{ type: 'paragraph', text: `Q${i + 1}. ${typeof x.answer === 'number' ? `(${L[x.answer]}) ${x.options[x.answer]}` : x.answer}` }, ...(x.explanation ? [{ type: 'paragraph', text: `Why: ${x.explanation}` }] : [])]) });
  return { paper, key };
}
function Education() {
  const [x, setX] = useState<Extracted | null>(null);
  const [f, setF] = useState({ topic: '', kind: 'mcq' as 'mcq' | 'test' | 'flashcards' | 'paper', count: 10, difficulty: 'medium' as 'easy' | 'medium' | 'hard' | 'mixed', level: '' });
  const [out, setOut] = useState<QuizOut['quiz'] | null>(null); const [picked, setPicked] = useState<Record<number, number>>({}); const [checked, setChecked] = useState(false); const [flip, setFlip] = useState<Record<number, boolean>>({});
  const a = useAsync();
  const docs = useMemo(() => (out ? quizDocs(out) : null), [out]);
  const score = out ? out.questions.reduce((n, q, i) => n + (q.type === 'mcq' && picked[i] === q.answer ? 1 : 0), 0) : 0;
  const mcqs = out?.questions.filter((q) => q.type === 'mcq').length ?? 0;
  return (
    <section className="st-pane" aria-labelledby="h-edu">
      <h2 id="h-edu">Education studio</h2>
      <p className="muted">Practice tests, MCQs, question papers and flashcards from a topic or from your own notes. Answers stay hidden until you check them.</p>
      <FilePick label="Use my notes / chapter (optional)" onFile={setX} />
      {x && <p className="small">Questions will come from <strong>{x.name}</strong>. <button className="link" onClick={() => setX(null)}>remove</button></p>}
      <form className="st-form st-grid" onSubmit={(e) => { e.preventDefault(); void a.run('Writing the questions', async () => { const r = await studioPost<QuizOut>('/api/studio/quiz', { ...f, source: x?.text.slice(0, 60000) ?? '', sourceName: x?.name ?? '' }, 150_000); setOut(r.quiz); setPicked({}); setChecked(false); setFlip({}); }); }}>
        <Field label="Topic or chapter"><input value={f.topic} maxLength={300} onChange={(e) => setF({ ...f, topic: e.target.value })} placeholder="e.g. Photosynthesis" /></Field>
        <Field label="Type"><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as typeof f.kind })}><option value="mcq">MCQs</option><option value="test">Practice test</option><option value="paper">Question paper</option><option value="flashcards">Flashcards</option></select></Field>
        <Field label="How many"><input type="number" min={1} max={40} value={f.count} onChange={(e) => setF({ ...f, count: Math.max(1, Math.min(40, Number(e.target.value) || 1)) })} /></Field>
        <Field label="Difficulty"><select value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value as typeof f.difficulty })}><option>easy</option><option>medium</option><option>hard</option><option>mixed</option></select></Field>
        <Field label="Class / level"><input value={f.level} maxLength={60} onChange={(e) => setF({ ...f, level: e.target.value })} placeholder="e.g. Class 8, BSc year 1" /></Field>
        <button className="btn primary" disabled={(f.topic.trim().length < 2 && !x) || !!a.busy}>Generate</button>
      </form>
      <Status {...a} />
      {out && docs && <>
        <div className="st-row"><span className="small muted">Question paper:</span><Downloads doc={docs.paper} formats={[['pdf', 'PDF'], ['docx', 'Word']]} /></div>
        {out.questions.length > 0 && <div className="st-row"><span className="small muted">Answer key (separate):</span><Downloads doc={docs.key} formats={[['pdf', 'PDF'], ['docx', 'Word']]} /></div>}
        <article className="st-doc">
          <h2>{out.title}</h2>{out.instructions && <p className="muted">{out.instructions}</p>}
          {out.questions.map((q, i) => (
            <div key={i} className="st-q">
              <p><strong>Q{i + 1}.</strong> {q.question} {q.marks > 1 && <span className="muted small">[{q.marks} marks]</span>}</p>
              {q.type === 'mcq' && <div role="radiogroup" aria-label={`Question ${i + 1}`}>{q.options.map((o, k) => {
                const state = checked ? (k === q.answer ? 'right' : picked[i] === k ? 'wrong' : '') : picked[i] === k ? 'picked' : '';
                return <button key={k} role="radio" aria-checked={picked[i] === k} className={`st-opt ${state}`} disabled={checked} onClick={() => setPicked({ ...picked, [i]: k })}>{'ABCDEF'[k]}. {o}</button>;
              })}</div>}
              {checked && <p className="small st-expl">{q.type !== 'mcq' && <><strong>Model answer:</strong> {String(q.answer)} </>}{q.explanation}</p>}
            </div>
          ))}
          {out.questions.length > 0 && (checked
            ? <p className="st-score" role="status">{mcqs ? `Score: ${score} / ${mcqs} multiple-choice` : 'Answers shown.'} <button className="btn btn-ghost" onClick={() => { setChecked(false); setPicked({}); }}>Try again</button></p>
            : <button className="btn primary" onClick={() => setChecked(true)}>Check answers</button>)}
          {out.flashcards.length > 0 && <div className="st-cards">{out.flashcards.map((c, i) => <button key={i} className={`st-flash ${flip[i] ? 'back' : ''}`} onClick={() => setFlip({ ...flip, [i]: !flip[i] })} aria-label={flip[i] ? `Answer: ${c.back}` : `Card ${i + 1}: ${c.front}. Press to show the answer.`}>{flip[i] ? c.back : c.front}</button>)}</div>}
        </article>
      </>}
    </section>
  );
}

/* ------------------------------------------------------------------ Developer (Department 4) */
type Finding = { severity: string; category: string; line: number | null; title: string; detail: string; fix: string };
type CodeOut = { language: string; summary: string; findings: Finding[]; explanation: { part: string; text: string }[] };
type ScaffoldOut = { name: string; description: string; files: { path: string; content: string }[]; run: string[] };
function Developer() {
  const [mode, setMode] = useState<'code' | 'scaffold'>('code');
  const [code, setCode] = useState(''); const [lang, setLang] = useState(''); const [task, setTask] = useState<'review' | 'explain' | 'debug'>('review'); const [problem, setProblem] = useState('');
  const [out, setOut] = useState<CodeOut | null>(null);
  const [desc, setDesc] = useState(''); const [stack, setStack] = useState(''); const [proj, setProj] = useState<ScaffoldOut | null>(null);
  const a = useAsync();
  return (
    <section className="st-pane" aria-labelledby="h-dev">
      <h2 id="h-dev">Developer studio</h2>
      <p className="muted">Code review (bugs and security first), explanations and debugging help, and starter projects. NEXUS reads code — it never runs it.</p>
      <div className="st-row" role="tablist">{(['code', 'scaffold'] as const).map((m) => <button key={m} role="tab" aria-selected={mode === m} className={`btn ${mode === m ? 'primary' : 'btn-ghost'}`} onClick={() => setMode(m)}>{m === 'code' ? 'Review / explain / debug' : 'New project'}</button>)}</div>
      {mode === 'code' ? <>
        <form className="st-form" onSubmit={(e) => { e.preventDefault(); void a.run(task === 'review' ? 'Reviewing' : task === 'explain' ? 'Explaining' : 'Debugging', async () => setOut(await studioPost<CodeOut>('/api/studio/code', { code, language: lang, task, problem }))); }}>
          <Field label="Code"><textarea className="st-code" rows={12} value={code} maxLength={60000} onChange={(e) => setCode(e.target.value)} spellCheck={false} placeholder="Paste code here" /></Field>
          <div className="st-grid">
            <Field label="Task"><select value={task} onChange={(e) => setTask(e.target.value as typeof task)}><option value="review">Review</option><option value="explain">Explain</option><option value="debug">Debug</option></select></Field>
            <Field label="Language (optional)"><input value={lang} maxLength={40} onChange={(e) => setLang(e.target.value)} placeholder="auto-detect" /></Field>
          </div>
          {task === 'debug' && <Field label="What goes wrong?"><input value={problem} maxLength={2000} onChange={(e) => setProblem(e.target.value)} placeholder="e.g. It crashes with KeyError when the list is empty" /></Field>}
          <button className="btn primary" disabled={!code.trim() || !!a.busy}>Run {task}</button>
        </form>
        <Status {...a} />
        {out && <article className="st-doc">
          <p><strong>{out.language}</strong> — {out.summary}</p>
          {out.findings.length === 0 && task === 'review' && <p>No significant issues found.</p>}
          {out.findings.map((f, i) => <div key={i} className={`st-finding sev-${f.severity}`}><p><span className={`badge sev-${f.severity}`}>{f.severity}</span> <span className="muted small">{f.category}{f.line ? ` · line ${f.line}` : ''}</span> <strong>{f.title}</strong></p>{f.detail && <p>{f.detail}</p>}{f.fix && <pre className="st-pre">{f.fix}</pre>}</div>)}
          {out.explanation.map((x, i) => <div key={i}><h4>{x.part}</h4><p>{x.text}</p></div>)}
        </article>}
      </> : <>
        <form className="st-form" onSubmit={(e) => { e.preventDefault(); void a.run('Generating the project', async () => setProj(await studioPost<ScaffoldOut>('/api/studio/scaffold', { description: desc, stack }, 180_000))); }}>
          <Field label="What should the project do?"><textarea rows={3} value={desc} maxLength={2000} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. A Flask API that stores student marks and returns class averages" /></Field>
          <Field label="Stack (optional)"><input value={stack} maxLength={120} onChange={(e) => setStack(e.target.value)} placeholder="e.g. Python + Flask, or Node + Express" /></Field>
          <button className="btn primary" disabled={desc.trim().length < 5 || !!a.busy}>Generate project</button>
        </form>
        <Status {...a} />
        {proj && <article className="st-doc">
          <p><strong>{proj.name}</strong> — {proj.description}</p>
          <button className="btn primary" onClick={() => saveBlob(new Blob([zipSync(Object.fromEntries(proj.files.map((f) => [`${proj.name}/${f.path}`, strToU8(f.content)])))], { type: 'application/zip' }), `${proj.name}.zip`)}><Icon name="download" /> Download .zip</button>
          {proj.run.length > 0 && <><h4>Run it</h4><pre className="st-pre">{proj.run.join('\n')}</pre></>}
          {proj.files.map((f) => <details key={f.path}><summary>{f.path}</summary><pre className="st-pre">{f.content}</pre></details>)}
          <p className="small muted">Generated code has not been run or tested — review it before use.</p>
        </article>}
      </>}
    </section>
  );
}

/* ------------------------------------------------------------------ Data (Department 7) */
function Chart({ rows, header, col }: { rows: string[][]; header: string[]; col: ColumnProfile }) {
  const W = 640, H = 220, P = 36; const ci = header.indexOf(col.name);
  if (col.type === 'number') {
    const ys = rows.map((r) => Number(String(r[ci] ?? '').replace(/[₹$€£¥,%\s]/g, ''))).map((v) => (Number.isFinite(v) ? v : null));
    const ok = ys.filter((v): v is number => v !== null); if (ok.length < 2) return null;
    const min = Math.min(...ok), max = Math.max(...ok), span = max - min || 1;
    const pts = ys.map((v, i) => (v === null ? null : [P + (i / Math.max(1, ys.length - 1)) * (W - 2 * P), H - P - ((v - min) / span) * (H - 2 * P)] as const)).filter(Boolean) as (readonly [number, number])[];
    return <svg className="st-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${col.name} over ${rows.length} rows, from ${min} to ${max}`}><line x1={P} y1={H - P} x2={W - P} y2={H - P} className="ax" /><line x1={P} y1={P} x2={P} y2={H - P} className="ax" /><text x={P - 4} y={P + 4} textAnchor="end" className="lbl">{max.toLocaleString()}</text><text x={P - 4} y={H - P} textAnchor="end" className="lbl">{min.toLocaleString()}</text><polyline points={pts.map((p) => p.join(',')).join(' ')} className="line" /><text x={W / 2} y={H - 8} textAnchor="middle" className="lbl">row order →</text></svg>;
  }
  if (!col.top?.length) return null;
  const top = col.top.slice(0, 8), m = Math.max(...top.map((t) => t.count)), bh = (H - 2 * P / 2) / top.length;
  return <svg className="st-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Most common values of ${col.name}`}>{top.map((t, i) => <g key={t.value}><text x={150} y={P / 2 + i * bh + bh / 2 + 4} textAnchor="end" className="lbl">{t.value.slice(0, 22)}</text><rect x={158} y={P / 2 + i * bh + 3} width={((W - 220) * t.count) / m} height={bh - 6} rx={3} className="bar" /><text x={162 + ((W - 220) * t.count) / m} y={P / 2 + i * bh + bh / 2 + 4} className="lbl">{t.count}</text></g>)}</svg>;
}
const fmt = (n: number | undefined) => (n === undefined || !Number.isFinite(n) ? '—' : Math.abs(n) >= 1000 ? Math.round(n).toLocaleString() : Number(n.toPrecision(4)).toString());
function Data() {
  const [x, setX] = useState<Extracted | null>(null); const [ti, setTi] = useState(0); const [ci, setCi] = useState(0);
  const [ins, setIns] = useState<{ headline: string; insights: { title: string; detail: string }[]; caveats: string[] } | null>(null); const a = useAsync();
  const table = x?.tables[ti]; const p = useMemo(() => (table ? profile(table.rows) : null), [table]);
  const body = useMemo(() => (p && table ? table.rows.slice(table.rows.length - p.rows) : []), [p, table]);
  const col = p?.columns[ci] ?? null;
  const reportDoc = (): DocSpec => DocSpecSchema.parse({
    title: `Data report — ${table?.name ?? 'dataset'}`, subtitle: `${p!.rows} rows · ${p!.columns.length} columns · computed by NEXUS`,
    blocks: [
      ...(ins ? [{ type: 'heading', text: 'Findings', level: 1 }, { type: 'paragraph', text: ins.headline }, { type: 'bullets', items: ins.insights.map((i) => `${i.title}: ${i.detail}`) }] : []),
      { type: 'heading', text: 'Column statistics', level: 1 },
      { type: 'table', name: 'Statistics', header: ['Column', 'Type', 'Values', 'Missing', 'Mean', 'Median', 'Min', 'Max', 'Std dev', 'Trend'], rows: p!.columns.map((c) => [c.name, c.type, String(c.count), String(c.missing), fmt(c.num?.mean), fmt(c.num?.median), fmt(c.num?.min), fmt(c.num?.max), fmt(c.num?.std), c.trend?.direction ?? '']) },
      ...(p!.correlations.length ? [{ type: 'table', name: 'Correlations', header: ['Column A', 'Column B', 'Pearson r'], rows: p!.correlations.map((c) => [c.a, c.b, c.r.toFixed(3)]) }] : []),
      ...(p!.warnings.length ? [{ type: 'heading', text: 'Data quality', level: 1 }, { type: 'bullets', items: p!.warnings }] : []),
    ],
  });
  return (
    <section className="st-pane" aria-labelledby="h-data">
      <h2 id="h-data">Data studio</h2>
      <p className="muted">Upload a CSV or Excel file. Statistics, trends and correlations are computed exactly in your browser; the AI only explains them. Your original file is never changed.</p>
      <FilePick label="Upload CSV / Excel" accept=".csv,.tsv,.xlsx" onFile={(f) => { setX(f); setTi(0); setCi(0); setIns(null); }} />
      {x && !x.tables.length && <p className="st-err">No table was found in {x.name}.</p>}
      {p && table && <>
        {x!.tables.length > 1 && <Field label="Sheet"><select value={ti} onChange={(e) => { setTi(Number(e.target.value)); setCi(0); setIns(null); }}>{x!.tables.map((t, i) => <option key={i} value={i}>{t.name}</option>)}</select></Field>}
        <p><strong>{p.rows.toLocaleString()}</strong> rows · <strong>{p.columns.length}</strong> columns{p.dateColumn ? ` · dates in "${p.dateColumn}"` : ''}</p>
        {p.warnings.map((w) => <p key={w} className="small st-warn">{w}</p>)}
        <Table header={['Column', 'Type', 'Values', 'Missing', 'Mean', 'Median', 'Min', 'Max', 'Std dev', 'Trend']} rows={p.columns.map((c) => [c.name, c.type, String(c.count), String(c.missing), fmt(c.num?.mean), fmt(c.num?.median), fmt(c.num?.min), fmt(c.num?.max), fmt(c.num?.std), c.trend?.direction ?? ''])} />
        <Field label="Chart a column"><select value={ci} onChange={(e) => setCi(Number(e.target.value))}>{p.columns.map((c, i) => <option key={i} value={i}>{c.name} ({c.type})</option>)}</select></Field>
        {col && <Chart rows={body} header={p.header} col={col} />}
        {p.correlations.length > 0 && <><h3>Strongest correlations</h3><ul>{p.correlations.slice(0, 5).map((c) => <li key={`${c.a}-${c.b}`}>{c.a} ↔ {c.b}: r = {c.r.toFixed(2)}</li>)}</ul></>}
        <div className="st-row">
          <button className="btn primary" disabled={!!a.busy} onClick={() => void a.run('Explaining the data', async () => setIns(await studioPost('/api/studio/insights', { dataset: table.name, profile: profileText(p) })))}>Explain in plain language</button>
          <Downloads doc={reportDoc()} formats={[['pdf', 'PDF report'], ['docx', 'Word report'], ['xlsx', 'Excel']]} />
        </div>
        <Status {...a} />
        {ins && <article className="st-doc"><p><strong>{ins.headline}</strong></p>{ins.insights.map((i) => <p key={i.title}><strong>{i.title}.</strong> {i.detail}</p>)}{ins.caveats.length > 0 && <ul className="small muted">{ins.caveats.map((c) => <li key={c}>{c}</li>)}</ul>}</article>}
      </>}
    </section>
  );
}

/* ------------------------------------------------------------------ Creative (Department 5) */
function Creative() {
  const caps = useSnapshot().caps; const imageOn = caps?.image?.configured ?? false;
  const [prompt, setPrompt] = useState(''); const [aspect, setAspect] = useState('1:1'); const [img, setImg] = useState<{ mime: string; data: string; model: string } | null>(null);
  const [brief, setBrief] = useState(''); const [doc, setDoc] = useState<DocSpec | null>(null);
  const a = useAsync(); const w = useAsync();
  return (
    <section className="st-pane" aria-labelledby="h-cre">
      <h2 id="h-cre">Creative studio</h2>
      <h3>Image generation</h3>
      {!imageOn && <p className="st-warn small">{caps?.image?.note ?? 'Image generation is not configured on this NEXUS server.'}</p>}
      <form className="st-form" onSubmit={(e) => { e.preventDefault(); void a.run('Creating the image', async () => setImg(await studioPost('/api/studio/image', { prompt, aspect }, 120_000))); }}>
        <Field label="Describe the image"><textarea rows={2} value={prompt} maxLength={1500} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. A friendly blue robot reading a book in a library, digital art" /></Field>
        <Field label="Shape"><select value={aspect} onChange={(e) => setAspect(e.target.value)}><option value="1:1">Square</option><option value="16:9">Wide 16:9</option><option value="9:16">Tall 9:16</option><option value="4:3">4:3</option><option value="3:4">3:4</option></select></Field>
        <button className="btn primary" disabled={!imageOn || prompt.trim().length < 3 || !!a.busy}>Generate image</button>
      </form>
      <Status {...a} />
      {img && <figure className="st-img"><img src={`data:${img.mime};base64,${img.data}`} alt={prompt} /><figcaption className="small muted">AI-generated by {img.model}. <button className="link" onClick={() => saveBlob(new Blob([Uint8Array.from(atob(img.data), (c) => c.charCodeAt(0))], { type: img.mime }), `nexus-image.${img.mime.split('/')[1] ?? 'png'}`)}>Download</button></figcaption></figure>}
      <h3>Writing and design concepts</h3>
      <p className="muted small">Stories, poems, scripts, slogans, or a design brief with visual directions (colours, type, layout, mood).</p>
      <form className="st-form" onSubmit={(e) => { e.preventDefault(); void w.run('Writing', async () => setDoc((await studioPost<{ doc: DocSpec }>('/api/studio/document', { prompt: brief, format: 'docx' })).doc)); }}>
        <Field label="What should NEXUS write?"><textarea rows={3} value={brief} maxLength={2000} onChange={(e) => setBrief(e.target.value)} placeholder="e.g. A design concept for my robotics club poster: three visual directions with colours and fonts" /></Field>
        <button className="btn primary" disabled={brief.trim().length < 3 || !!w.busy}>Write</button>
      </form>
      <Status {...w} />
      {doc && <><Downloads doc={doc} formats={[['docx', 'Word'], ['pdf', 'PDF']]} /><DocPreview doc={doc} /></>}
    </section>
  );
}

/* ------------------------------------------------------------------ overview */
const DEPTS: { n: number; name: string; state: 'ready' | 'partial' | 'planned'; where: string; note: string }[] = [
  { n: 1, name: 'AI Intelligence Engine', state: 'ready', where: 'everywhere', note: 'Gemini, Groq/OpenAI-compatible, Anthropic; per-task routing and automatic fallback; 5 modes.' },
  { n: 2, name: 'Research & Internet', state: 'ready', where: 'research', note: 'Multi-source search, claim checking, cited reports (PDF/Word). Wider web needs Tavily or SearXNG.' },
  { n: 3, name: 'Document & File Studio', state: 'ready', where: 'documents', note: 'Read PDF/Word/Excel/PowerPoint/CSV; summarise, extract, convert; create real files.' },
  { n: 4, name: 'Developer Studio', state: 'partial', where: 'developer', note: 'Review, explain, debug, starter projects. GitHub connection and code execution need accounts and a sandbox.' },
  { n: 5, name: 'Creative Studio', state: 'partial', where: 'creative', note: 'Writing and design concepts work; image generation works once IMAGE_MODEL is set on the server.' },
  { n: 6, name: 'Education Studio', state: 'ready', where: 'education', note: 'MCQs, practice tests, question papers, flashcards, from a topic or your notes; board-format papers (CBSE / BSEB style) in English, Hindi or both; separate answer keys.' },
  { n: 7, name: 'Data Analysis', state: 'ready', where: 'data', note: 'CSV/Excel statistics, trends, correlations, charts, plain-language explanation, reports.' },
  { n: 8, name: 'Vision & Multimodal', state: 'partial', where: 'app', note: 'Live Vision, image/screenshot questions, voice in and out. Video understanding not built yet.' },
  { n: 9, name: 'Agentic Automation', state: 'planned', where: '', note: 'Not built: needs sign-in, a task runner and approval controls first.' },
  { n: 10, name: 'Memory & Personalization', state: 'partial', where: 'app', note: 'Consent-based memory on this device (Menu → Memory). Cross-device and project memory need sign-in.' },
  { n: 11, name: 'Integrations', state: 'planned', where: '', note: 'Not built: Gmail, Calendar, Drive and GitHub need sign-in and OAuth apps first.' },
];
function Overview({ go }: { go: (t: Tab) => void }) {
  return (
    <section className="st-pane" aria-labelledby="h-ov">
      <h2 id="h-ov">Departments</h2>
      <p className="muted">One NEXUS, one intelligence engine — a workspace per department. Status is shown honestly: “planned” means not built yet.</p>
      <div className="st-depts">
        {DEPTS.map((d) => (
          <div key={d.n} className={`st-dept ${d.state}`}>
            <p className="small muted">Department {d.n}</p>
            <h3>{d.name}</h3>
            <p><span className={`badge st-${d.state}`}>{d.state === 'ready' ? 'working' : d.state === 'partial' ? 'partly built' : 'planned'}</span></p>
            <p className="small">{d.note}</p>
            {d.where && d.where !== 'everywhere' && (d.where === 'app' ? <Link to={PATHS.app} className="btn btn-ghost">Open</Link> : <button className="btn btn-ghost" onClick={() => go(d.where as Tab)}>Open</button>)}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function StudiosPage() {
  useStore(memory); const cs = useSnapshot();
  useTitle(`Studios · ${PRODUCT_NAME}`);
  const initial = (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('tab') : null) as Tab | null;
  const [tab, setTab] = useState<Tab>(initial && TABS.some(([t]) => t === initial) ? initial : 'overview');
  useEffect(() => { void companion.init(); }, []);
  const s = memory.settings; const ai = cs.caps ? cs.caps.isLLM : null;
  return (
    <div className={`app studios ${s.highContrast ? 'hc' : ''} ${s.largeText ? 'lt' : ''} ${s.reducedMotion ? 'rm' : ''}`}>
      <header className="top">
        <Link to={PATHS.home} className="brand" aria-label={`${PRODUCT_NAME} home page`}><Logo size={24} /><span>{PRODUCT_NAME}</span></Link>
        <span className="holo-title"><Icon name="grid" /> STUDIOS</span>
        <div className="chips-row">{ai === false && <span className="badge cap-needs_config" title="The studios need an AI model on the NEXUS server">no AI model connected</span>}</div>
        <ThemeToggle />
        <Link to={PATHS.app} className="btn btn-ghost"><Icon name="chat" /> Talk to {s.robotName}</Link>
      </header>
      <nav className="st-tabs" role="tablist" aria-label="Departments">
        {TABS.map(([t, label, icon]) => <button key={t} role="tab" aria-selected={tab === t} className={`st-tab ${tab === t ? 'on' : ''}`} onClick={() => { setTab(t); history.replaceState(null, '', `?tab=${t}`); }}><Icon name={icon} /> {label}</button>)}
      </nav>
      <main className="st-main">
        {tab === 'overview' && <Overview go={setTab} />}
        {tab === 'documents' && <Documents />}
        {tab === 'research' && <Research />}
        {tab === 'education' && <><Education /><BoardPaper /></>}
        {tab === 'developer' && <Developer />}
        {tab === 'data' && <Data />}
        {tab === 'creative' && <Creative />}
      </main>
    </div>
  );
}
