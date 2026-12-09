/**
 * Creation Studio — Spreadsheet Maker: describe a sheet or bring data (paste or upload) → a workbook with typed
 * columns, live formulas, totals, highlight rules, charts and a Summary sheet → a real Excel file. Number cells the
 * user has not filled stay empty and are highlighted; the analysis explains only numbers computed here.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { useStore } from '../components/hooks';
import { COL_TYPE_LABEL, COL_TYPES, CURRENCIES, RULE_COLOURS, RULE_LABEL, RULE_OPS, SHEET_CHARTS, bookIssues, cellNumber, checkFormula, computeSheet, fmtCell, isNumericType, missingCells, totalMode,
  type Book, type Cell, type Column, type ColType, type Rule, type Sheet } from '../../shared/sheetBook';
import { profile, profileText } from '../../shared/dataStats';
import { extract, studioPost } from '../studios/api';
import { sheetCtl } from './sheetController';
import { ChartBox } from './SlideView';
import { CommandBar, Field, Status, Txt } from './ui';

/* ------------------------------------------------------------------ brief */
function DataPick() {
  const ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const s = sheetCtl.s;
  const pick = async (f?: File) => { if (!f) return; setBusy(true); setErr(null); try { sheetCtl.useFile(await extract(f)); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <div className="st-file" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files?.[0]); }}>
      <button type="button" className="btn" onClick={() => ref.current?.click()} disabled={busy}><Icon name="upload" /> {s.tables.length ? 'Replace data file' : 'Upload data'}</button>
      <span className="small muted">{busy ? 'Reading…' : s.tables.length ? <>Using {s.tables.length} table{s.tables.length > 1 ? 's' : ''} from <strong>{s.brief.dataName}</strong> ({s.tables.map((t) => `${t.name}: ${Math.max(0, t.rows.length - 1)} rows`).join(', ')}) <button type="button" className="linkish" onClick={() => sheetCtl.clearData()}>remove</button></> : 'Optional — CSV, Excel, or a Word/PDF file with tables, up to 10 MB'}</span>
      <input ref={ref} type="file" hidden accept=".csv,.tsv,.xlsx,.txt,.docx,.pdf" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      {err && <p className="st-err" role="alert">{err}</p>}
    </div>
  );
}
function Brief() {
  const s = sheetCtl.s; const b = s.brief;
  return (
    <section className="cs-panel cs-brief" aria-labelledby="cs-sheet-brief-h">
      <h2 id="cs-sheet-brief-h">New spreadsheet</h2>
      <p className="muted">Describe it, add your data, or both. Your numbers are used exactly as given; NEXUS adds the structure — formulas, totals, highlights and charts — and never fills in figures you didn't give.</p>
      <Field label="What do you need?"><Txt rows={3} max={2000} value={b.prompt} onChange={(v) => sheetCtl.setBrief({ prompt: v })} placeholder="e.g. A monthly household budget with income, expenses by category and savings" /></Field>
      <DataPick />
      {!s.tables.length && <Field label="…or paste data (first row = column names)" hint="From Excel, Google Sheets or a CSV — tabs or commas"><Txt rows={4} max={60_000} value={b.data} onChange={(v) => sheetCtl.setBrief({ data: v })} /></Field>}
      <div className="cs-actions">
        <button className="btn btn-primary" disabled={(b.prompt.trim().length < 3 && !s.tables.length && !b.data.trim()) || !!s.busy} onClick={() => void sheetCtl.make()}><Icon name="spark" /> Create spreadsheet</button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ grid */
/** a cell is committed when the user leaves it (fast with big sheets); numbers are understood in many forms */
function CellInput({ value, col, onCommit, label }: { value: Cell; col: Column; onCommit: (v: Cell) => void; label: string }) {
  const shown = value === null ? '' : typeof value === 'number' ? (col.type === 'percent' ? `${+(value * 100).toFixed(6)}%` : String(value)) : value;
  const [t, setT] = useState(shown); useEffect(() => setT(shown), [shown]);
  const [focus, setFocus] = useState(false);
  const numeric = isNumericType(col.type);
  const bad = numeric && t.trim() !== '' && cellNumber(t, col.type) === null;
  const commit = () => { if (t === shown) return; const v = t.trim(); onCommit(v === '' ? null : numeric && cellNumber(v, col.type) !== null ? cellNumber(v, col.type) : v.slice(0, 500)); };
  const display = !focus && numeric && typeof value === 'number' ? fmtCell(value, col) : t;
  return <input className={`${numeric ? 'num' : ''} ${bad ? 'bad' : ''} ${numeric && t.trim() === '' ? 'missing' : ''}`} value={display} aria-label={label} inputMode={numeric ? 'decimal' : undefined} onChange={(e) => setT(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => { setFocus(false); commit(); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} title={bad ? 'Not a number' : undefined} />;
}

function ColumnHead({ sh, i, c, k }: { sh: Sheet; i: number; c: Column; k: number }) {
  const [name, setName] = useState(c.name); useEffect(() => setName(c.name), [c.name]);
  const [fx, setFx] = useState(c.formula); useEffect(() => setFx(c.formula), [c.formula]);
  const err = c.formula ? checkFormula(sh, k, c.formula) : null;
  const commitName = () => { const n = name.trim().slice(0, 40); if (!n || n === c.name) { setName(c.name); return; } if (sh.columns.some((x, j) => j !== k && x.name.toLowerCase() === n.toLowerCase())) { setName(c.name); return; } sheetCtl.setColumn(i, k, { name: n }); };
  return (
    <th className={c.formula ? 'fx' : ''}>
      <div className="cs-colhead">
        <input className="cs-colname" value={name} maxLength={40} aria-label={`Column ${k + 1} name`} onChange={(e) => setName(e.target.value)} onBlur={commitName} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        <details className="cs-colmenu">
          <summary aria-label={`Column ${c.name} settings`}><Icon name="menu" size={13} /></summary>
          <div className="cs-colmenu-body">
            <Field label="Type"><select value={c.type} onChange={(e) => sheetCtl.setColumn(i, k, { type: e.target.value as ColType })}>{COL_TYPES.map((t) => <option key={t} value={t}>{COL_TYPE_LABEL[t]}</option>)}</select></Field>
            {c.type === 'currency' && <Field label="Currency"><select value={c.currency} onChange={(e) => sheetCtl.setColumn(i, k, { currency: e.target.value as Column['currency'] })}>{CURRENCIES.map((x) => <option key={x}>{x}</option>)}</select></Field>}
            {isNumericType(c.type) && <Field label="Decimals"><input type="number" min={0} max={4} value={c.decimals} onChange={(e) => sheetCtl.setColumn(i, k, { decimals: Math.max(0, Math.min(4, Number(e.target.value) || 0)) })} /></Field>}
            {isNumericType(c.type) && <Field label="Totals row"><select value={c.total} onChange={(e) => sheetCtl.setColumn(i, k, { total: e.target.value as Column['total'] })}><option value="auto">Automatic</option><option value="sum">Sum</option><option value="average">Average</option><option value="none">Leave empty</option></select></Field>}
            <div className="cs-actions cs-actions-left">
              <button className="btn btn-ghost btn-sm" disabled={k === 0} onClick={() => sheetCtl.moveColumn(i, k, -1)}>← Move</button>
              <button className="btn btn-ghost btn-sm" disabled={k === sh.columns.length - 1} onClick={() => sheetCtl.moveColumn(i, k, 1)}>Move →</button>
              <button className="btn btn-ghost btn-sm" disabled={sh.columns.length <= 1} onClick={() => { if (c.formula || confirm(`Delete the column “${c.name}” and its data?`)) sheetCtl.removeColumn(i, k); }}><Icon name="trash" size={13} /> Delete</button>
            </div>
          </div>
        </details>
      </div>
      <div className={`cs-fx ${err ? 'bad' : ''}`} title={err ?? (c.formula ? 'Formula — calculated on every row' : 'Type a formula like [Price] * [Qty] to calculate this column')}>
        <span aria-hidden>fx</span>
        <input value={fx} maxLength={200} placeholder={isNumericType(c.type) || c.formula ? 'typed values' : ''} aria-label={`Formula for ${c.name}`} onChange={(e) => setFx(e.target.value)} onBlur={() => { if (fx !== c.formula) sheetCtl.setColumn(i, k, { formula: fx.trim(), ...(fx.trim() && !isNumericType(c.type) ? { type: 'number' as const } : {}) }); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      </div>
      {err && <small className="cs-fx-err" role="alert">{err}</small>}
    </th>
  );
}

function Grid({ sh, i }: { sh: Sheet; i: number }) {
  const values = useMemo(() => computeSheet(sh), [sh]);
  const [limit, setLimit] = useState(100);
  const totals = sh.totals !== 'none' && sh.rows.length > 0 ? sh.columns.map((c, k) => {
    const mode = totalMode(c, sh.totals); if (k === 0 || mode === 'none') return null;
    const nums = values.map((r) => r[k]).filter((v): v is number => typeof v === 'number'); if (!nums.length) return null;
    const sum = nums.reduce((a, b) => a + b, 0); return mode === 'sum' ? sum : sum / nums.length;
  }) : null;
  return (
    <div className="cs-grid-wrap cs-sheet-grid">
      <table className="cs-xl">
        <thead><tr><th className="cs-rownum" aria-label="Row" />{sh.columns.map((c, k) => <ColumnHead key={`${k}-${sh.id}`} sh={sh} i={i} c={c} k={k} />)}<th className="cs-addcol">{sh.columns.length < 20 && <button className="icon-btn" aria-label="Add a column" title="Add a column" onClick={() => sheetCtl.addColumn(i)}><Icon name="plus" size={14} /></button>}</th></tr></thead>
        <tbody>
          {sh.rows.slice(0, limit).map((r, ri) => (
            <tr key={ri}>
              <td className="cs-rownum">{ri + 1}</td>
              {sh.columns.map((c, k) => <td key={k} className={c.formula ? 'calc' : ''}>{c.formula ? <span className="num">{values[ri][k] === null ? '' : fmtCell(values[ri][k], c)}</span> : <CellInput value={r[k] ?? null} col={c} label={`${c.name}, row ${ri + 1}`} onCommit={(v) => sheetCtl.setCell(i, ri, k, v)} />}</td>)}
              <td><button className="icon-btn" aria-label={`Delete row ${ri + 1}`} onClick={() => sheetCtl.removeRow(i, ri)}><Icon name="close" size={12} /></button></td>
            </tr>
          ))}
          {totals && <tr className="cs-totals"><td className="cs-rownum" />{sh.columns.map((c, k) => <td key={k}>{k === 0 ? (sh.totals === 'sum' ? 'Total' : 'Average') : totals[k] === null ? '' : fmtCell(totals[k], c)}</td>)}<td /></tr>}
        </tbody>
      </table>
      <div className="cs-actions cs-actions-left">
        {sh.rows.length > limit && <button className="btn btn-ghost btn-sm" onClick={() => setLimit((l) => l + 200)}>Show more rows ({sh.rows.length - limit} hidden)</button>}
        {sh.rows.length < 500 && <><button className="btn btn-ghost btn-sm" onClick={() => sheetCtl.addRows(i, 1)}><Icon name="plus" size={14} /> Row</button><button className="btn btn-ghost btn-sm" onClick={() => sheetCtl.addRows(i, 10)}>+10 rows</button></>}
        {sh.columns.length < 20 && <button className="btn btn-ghost btn-sm" onClick={() => sheetCtl.addColumn(i, `[${sh.columns.find((c) => isNumericType(c.type))?.name ?? 'Amount'}] * 1`)}><Icon name="plus" size={14} /> Formula column</button>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ side panel */
function Rules({ sh, i }: { sh: Sheet; i: number }) {
  const nums = sh.columns.filter((c) => isNumericType(c.type));
  const put = (k: number, p: Partial<Rule>) => sheetCtl.setRules(i, sh.rules.map((r, j) => (j === k ? { ...r, ...p } : r)));
  return (
    <fieldset className="cs-fs"><legend>Highlights</legend>
      {sh.rules.length === 0 && <p className="small muted">Colour cells automatically, e.g. negative balances in red.</p>}
      {sh.rules.map((r, k) => (
        <div key={k} className="cs-rule">
          <select value={r.column} aria-label="Column" onChange={(e) => put(k, { column: e.target.value })}>{sh.columns.map((c) => <option key={c.name}>{c.name}</option>)}</select>
          <select value={r.op} aria-label="Condition" onChange={(e) => put(k, { op: e.target.value as Rule['op'] })}>{RULE_OPS.map((o) => <option key={o} value={o}>{RULE_LABEL[o]}</option>)}</select>
          {['gt', 'lt', 'eq', 'between', 'top', 'bottom'].includes(r.op) && <input type="number" aria-label="Value" value={r.value} onChange={(e) => put(k, { value: Number(e.target.value) || 0 })} />}
          {r.op === 'between' && <input type="number" aria-label="Second value" value={r.value2} onChange={(e) => put(k, { value2: Number(e.target.value) || 0 })} />}
          <select value={r.color} aria-label="Colour" onChange={(e) => put(k, { color: e.target.value as Rule['color'] })}>{RULE_COLOURS.map((c) => <option key={c}>{c}</option>)}</select>
          <button className="icon-btn" aria-label="Remove highlight" onClick={() => sheetCtl.setRules(i, sh.rules.filter((_, j) => j !== k))}><Icon name="close" size={12} /></button>
        </div>
      ))}
      {sh.rules.length < 8 && (nums[0] ?? sh.columns[0]) && <button className="btn btn-ghost btn-sm" onClick={() => sheetCtl.setRules(i, [...sh.rules, { column: (nums[0] ?? sh.columns[0]).name, op: 'negative', value: 0, value2: 0, color: 'red' }])}><Icon name="plus" size={14} /> Add a highlight</button>}
    </fieldset>
  );
}

function ChartPanel({ sh, i }: { sh: Sheet; i: number }) {
  const ch = sh.chart; const values = useMemo(() => computeSheet(sh), [sh]);
  const nums = sh.columns.filter((c) => isNumericType(c.type));
  if (!ch) return <fieldset className="cs-fs"><legend>Chart</legend>{sheetCtl.defaultChart(sh) ? <button className="btn btn-ghost btn-sm" onClick={() => sheetCtl.setChart(i, sheetCtl.defaultChart(sh))}><Icon name="chart" size={14} /> Add a chart</button> : <p className="small muted">A chart needs a text column (labels) and a number column.</p>}</fieldset>;
  const li = sh.columns.findIndex((c) => c.name === ch.label);
  const vi = ch.values.map((v) => sh.columns.findIndex((c) => c.name === v)).filter((k) => k >= 0);
  const rows = values.slice(0, 40);
  const gaps = rows.some((r) => vi.some((k) => typeof r[k] !== 'number'));
  return (
    <fieldset className="cs-fs"><legend>Chart</legend>
      <div className="cs-row cs-row-tight">
        <Field label="Type"><select value={ch.type} onChange={(e) => sheetCtl.setChart(i, { ...ch, type: e.target.value as typeof ch.type, values: e.target.value === 'pie' ? ch.values.slice(0, 1) : ch.values })}>{SHEET_CHARTS.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</select></Field>
        <Field label="Labels"><select value={ch.label} onChange={(e) => sheetCtl.setChart(i, { ...ch, label: e.target.value })}>{sh.columns.map((c) => <option key={c.name}>{c.name}</option>)}</select></Field>
      </div>
      <Field label="Title"><Txt max={80} value={ch.title} onChange={(v) => sheetCtl.setChart(i, { ...ch, title: v })} placeholder="Automatic" /></Field>
      <div className="cs-checks" role="group" aria-label="Values">
        {nums.map((c) => <label key={c.name} className="cs-check"><input type={ch.type === 'pie' ? 'radio' : 'checkbox'} name={`vals-${sh.id}`} checked={ch.values.includes(c.name)} onChange={(e) => { const v = ch.type === 'pie' ? [c.name] : e.target.checked ? [...ch.values, c.name].slice(0, 4) : ch.values.filter((x) => x !== c.name); if (v.length) sheetCtl.setChart(i, { ...ch, values: v }); }} /> {c.name}</label>)}
      </div>
      {li >= 0 && vi.length > 0 && rows.length > 0 && <ChartBox type={ch.type === 'column' || ch.type === 'bar' || ch.type === 'line' || ch.type === 'pie' ? ch.type : 'column'} labels={rows.map((r) => String(r[li] ?? '').slice(0, 30) || '—')} series={vi.map((k) => ({ name: sh.columns[k].name, values: rows.map((r) => (typeof r[k] === 'number' ? (r[k] as number) : 0)) }))} label={`Preview of the ${ch.type} chart`} />}
      {gaps && <p className="small muted">Empty cells show as gaps in Excel (zero in this preview).</p>}
      {values.length > 40 && <p className="small muted">The preview shows the first 40 rows; the Excel chart uses all of them.</p>}
      <button className="btn btn-ghost btn-sm" onClick={() => sheetCtl.setChart(i, null)}><Icon name="trash" size={14} /> Remove chart</button>
    </fieldset>
  );
}

function Analysis({ sh }: { sh: Sheet }) {
  const values = useMemo(() => computeSheet(sh), [sh]);
  const [ai, setAi] = useState<{ headline: string; insights: { title: string; detail: string }[]; caveats: string[] } | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setAi(null); setErr(null); }, [sh.id]);
  const stats = sh.columns.map((c, k) => ({ c, k })).filter(({ c }) => isNumericType(c.type)).map(({ c, k }) => {
    const nums = values.map((r) => r[k]).filter((v): v is number => typeof v === 'number'); const sum = nums.reduce((a, b) => a + b, 0);
    return { c, n: nums.length, missing: values.length - nums.length, sum, avg: nums.length ? sum / nums.length : null, min: nums.length ? Math.min(...nums) : null, max: nums.length ? Math.max(...nums) : null };
  });
  const explain = async () => {
    setBusy(true); setErr(null);
    try {
      const rows = [sh.columns.map((c) => c.name), ...values.map((r) => r.map((v) => (v === null ? '' : String(v))))];
      const r = await studioPost<{ headline: string; insights: { title: string; detail: string }[]; caveats: string[] }>('/api/studio/insights', { dataset: sh.name, profile: profileText(profile(rows)).slice(0, 20_000), question: sheetCtl.s.brief.prompt.slice(0, 500) }, 90_000);
      setAi(r);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  if (!stats.length) return null;
  return (
    <fieldset className="cs-fs"><legend>Analysis</legend>
      <table className="cs-stats"><thead><tr><th>Column</th><th>Sum</th><th>Average</th><th>Min</th><th>Max</th><th>Empty</th></tr></thead>
        <tbody>{stats.map((x) => <tr key={x.c.name}><td>{x.c.name}</td><td>{x.c.type === 'percent' ? '—' : x.n ? fmtCell(x.sum, x.c) : ''}</td><td>{x.avg === null ? '' : fmtCell(x.avg, x.c)}</td><td>{x.min === null ? '' : fmtCell(x.min, x.c)}</td><td>{x.max === null ? '' : fmtCell(x.max, x.c)}</td><td className={x.missing ? 'warn' : ''}>{x.missing}</td></tr>)}</tbody>
      </table>
      {values.length >= 3 && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void explain()}><Icon name="spark" size={14} /> {busy ? 'Reading the numbers…' : 'Explain these numbers'}</button>}
      {err && <p className="st-err" role="alert">{err}</p>}
      {ai && <div className="cs-insights"><p><strong>{ai.headline}</strong></p><ul>{ai.insights.map((x) => <li key={x.title}><strong>{x.title}.</strong> {x.detail}</li>)}</ul>{ai.caveats.length > 0 && <p className="small muted">{ai.caveats.join(' ')}</p>}<p className="small muted">Written by AI from statistics computed on this device.</p></div>}
    </fieldset>
  );
}

/* ------------------------------------------------------------------ workbook */
function Workbook({ b }: { b: Book }) {
  const s = sheetCtl.s; const i = Math.min(s.selected, b.sheets.length - 1); const sh = b.sheets[i]; const busy = !!s.busy;
  const [paste, setPaste] = useState('');
  const issues = bookIssues(b); const missing = missingCells(sh);
  return (
    <div className="cs-editor">
      <div className="cs-toolbar">
        <input className="cs-title-input" value={b.title} maxLength={140} onChange={(e) => sheetCtl.setMeta({ title: e.target.value || ' ' })} aria-label="Workbook title" />
        <label className="cs-inline">Project <input value={b.project} maxLength={80} placeholder="none" onChange={(e) => sheetCtl.setMeta({ project: e.target.value })} /></label>
        <label className="cs-check"><input type="checkbox" checked={b.summary} onChange={(e) => sheetCtl.setMeta({ summary: e.target.checked })} /> Summary sheet</label>
        <span className="cs-spacer" />
        <button className="btn" disabled={busy || issues.length > 0} title={issues[0]} onClick={() => void sheetCtl.exportFile('xlsx')}><Icon name="download" /> Excel</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => void sheetCtl.exportFile('csv')} title="This sheet's values as CSV"><Icon name="download" /> CSV</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm('Start a new spreadsheet? This one stays in My files.')) sheetCtl.reset(); }}><Icon name="plus" /> New</button>
      </div>
      {issues.length > 0 && <ul className="cs-issues" role="alert">{issues.map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="cs-sheettabs" role="tablist" aria-label="Sheets">
        {b.sheets.map((x, k) => <button key={x.id || k} role="tab" aria-selected={k === i} className={`cs-sheettab ${k === i ? 'on' : ''}`} onClick={() => sheetCtl.select(k)}>{x.name}</button>)}
        {b.summary && <span className="cs-sheettab ghost" title="Added to the Excel file with Sum / Average / Min / Max / Count formulas">Summary (in the file)</span>}
        {b.sheets.length < 8 && <button className="btn btn-ghost btn-sm" onClick={() => sheetCtl.addSheet()}><Icon name="plus" size={14} /> Sheet</button>}
        {b.sheets.length < 8 && <details className="cs-paste"><summary className="btn btn-ghost btn-sm">Paste data…</summary><div><textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste rows from Excel or CSV (first row = column names)" /><button className="btn btn-sm" disabled={!paste.trim()} onClick={() => { sheetCtl.pasteSheet(paste); setPaste(''); }}>Add as a new sheet</button></div></details>}
      </div>
      <div className="cs-work cs-work-sheet">
        <div className="cs-sheet-main">
          <div className="cs-row cs-sheetbar">
            <SheetName sh={sh} i={i} b={b} />
            <Field label="Totals row"><select value={sh.totals} onChange={(e) => sheetCtl.setSheet(i, { totals: e.target.value as Sheet['totals'] })}><option value="none">None</option><option value="sum">Sum</option><option value="average">Average</option></select></Field>
            <Field label="Note (shown under the table)"><Txt max={300} value={sh.note} onChange={(v) => sheetCtl.setSheet(i, { note: v })} /></Field>
            <button className="btn btn-ghost btn-sm" disabled={b.sheets.length <= 1} onClick={() => { if (confirm(`Delete the sheet “${sh.name}”?`)) sheetCtl.removeSheet(i); }}><Icon name="trash" size={14} /> Delete sheet</button>
          </div>
          {missing > 0 && <p className="cs-warn" role="note"><Icon name="alarm" size={14} /> {missing} number cell{missing > 1 ? 's are' : ' is'} empty (highlighted). They stay empty in the file until you fill them — NEXUS doesn't guess figures.</p>}
          <Grid sh={sh} i={i} />
        </div>
        <aside className="cs-inspector">
          <Rules sh={sh} i={i} />
          <ChartPanel sh={sh} i={i} />
          <Analysis sh={sh} />
        </aside>
      </div>
    </div>
  );
}
function SheetName({ sh, i, b }: { sh: Sheet; i: number; b: Book }) {
  const [n, setN] = useState(sh.name); useEffect(() => setN(sh.name), [sh.name]);
  const commit = () => { const v = n.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28); if (!v || b.sheets.some((x, k) => k !== i && x.name.toLowerCase() === v.toLowerCase()) || (b.summary && v.toLowerCase() === 'summary')) { setN(sh.name); return; } sheetCtl.setSheet(i, { name: v }); };
  return <Field label="Sheet name"><input value={n} maxLength={28} onChange={(e) => setN(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></Field>;
}

export function SpreadsheetMaker() {
  useStore(sheetCtl); const s = sheetCtl.s;
  return (
    <div className="cs-maker">
      <CommandBar busy={!!s.busy} onCommand={(t) => sheetCtl.command(t)} placeholder={s.book ? 'e.g. “add a profit column”, “highlight sales below 1000 in red”, “add a line chart”, “export as Excel”' : 'e.g. “create a monthly budget spreadsheet”'} />
      <Status busy={s.busy} err={s.error} note={s.note} />
      {s.phase === 'brief' || !s.book ? <Brief /> : <Workbook b={s.book} />}
    </div>
  );
}
