/** Arranging a slide or poster by hand: click to select, drag to move, pull the corner to resize, type to change, add and delete. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import type { LookTheme } from '../../shared/deck';
import { colourOf, TOKENS, type Free, type FreeEl } from '../../shared/free';
import { FONT_NAME, LOOK_FONTS, MORE_FONTS } from '../../shared/look';
import { imageToDataUrl } from './ui';
import { needFont } from './fonts';

const NAME: Record<FreeEl['t'], string> = { text: 'Text', rect: 'Box', ellipse: 'Circle', line: 'Line', image: 'Picture', data: 'Chart or table' };
const round = (v: number) => Math.round(v * 10) / 10;
const text = (t: string, p: Partial<Extract<FreeEl, { t: 'text' }>> = {}): FreeEl => ({ t: 'text', x: 25, y: 42, w: 50, h: 14, text: t, size: 5, color: 'text', font: 'body', bold: false, italic: false, align: 'center', valign: 'middle', list: 'none', ...p });

/** a font by name: the common ones as suggestions, any Google Font by typing it */
export function FontInput({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  const [t, setT] = useState<string | null>(null); const [state, setState] = useState<'' | 'wait' | 'none'>('');
  const pick = async (raw: string) => { const id = raw.trim().replace(/\s+/g, ' '); if (!id || id === value || !FONT_NAME.test(id)) return; setState('wait'); if (await needFont(id)) { setState(''); setT(null); onChange(id); } else setState('none'); };
  return (
    <label className="lk-font"><span>{label}{state === 'wait' ? ' — loading…' : state === 'none' ? ' — not found' : ''}</span>
      <input list="nx-fonts" value={t ?? value} maxLength={40} spellCheck={false} aria-label={label} aria-invalid={state === 'none'} onFocus={(e) => e.target.select()} onChange={(e) => { setT(e.target.value); setState(''); if ([...LOOK_FONTS.map((f) => f.id), ...MORE_FONTS].includes(e.target.value)) void pick(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void pick(e.currentTarget.value); } }} onBlur={(e) => void pick(e.target.value)} />
      <datalist id="nx-fonts">{[...LOOK_FONTS.map((f) => f.id), ...MORE_FONTS].map((f) => <option key={f} value={f} />)}</datalist>
    </label>
  );
}

export function FreeEditor({ free, theme, ratio, children, onChange, onImage, hasImage, hasData, onReset, onClose }: { free: Free; theme: LookTheme; ratio: number; children: ReactNode; onChange: (f: Free) => void; onImage?: (data: string) => void; hasImage: boolean; hasData?: boolean; onReset?: () => void; onClose: () => void }) {
  const [at, setAt] = useState<number | null>(null); const box = useRef<HTMLDivElement>(null); const file = useRef<HTMLInputElement>(null);
  const [past, setPast] = useState<Free[]>([]); const [err, setErr] = useState<string | null>(null);
  const live = useRef(free); live.current = free;
  const drag = useRef<{ i: number; mode: 'move' | 'size'; x: number; y: number; el: FreeEl; before: Free; moved: boolean } | null>(null);
  const e = at !== null ? free.els[at] : undefined;
  useEffect(() => { if (at !== null && at >= free.els.length) setAt(null); }, [at, free.els.length]);
  const keep = (f: Free) => setPast((p) => [...p.slice(-29), f]);
  const commit = (f: Free) => { keep(live.current); onChange(f); };
  const put = (i: number, p: Partial<FreeEl>, silent = false) => { const f = { ...live.current, els: live.current.els.map((x, k) => (k === i ? ({ ...x, ...p } as FreeEl) : x)) }; if (silent) onChange(f); else commit(f); };
  const add = (el: FreeEl) => { if (free.els.length >= 60) { setErr('That is as many things as one slide can hold.'); return; } commit({ ...free, els: [...free.els, el] }); setAt(free.els.length); };
  const remove = (i: number) => { if (free.els.length <= 1) return; commit({ ...free, els: free.els.filter((_, k) => k !== i) }); setAt(null); };
  const layer = (i: number, to: number) => { if (to < 0 || to >= free.els.length) return; const els = free.els.slice(); const [x] = els.splice(i, 1); els.splice(to, 0, x); commit({ ...free, els }); setAt(to); };
  const down = (ev: PointerEvent, i: number, mode: 'move' | 'size') => { ev.preventDefault(); ev.stopPropagation(); setAt(i); drag.current = { i, mode, x: ev.clientX, y: ev.clientY, el: free.els[i], before: free, moved: false }; box.current?.setPointerCapture(ev.pointerId); box.current?.focus({ preventScroll: true }); };
  const move = (ev: PointerEvent) => {
    const d = drag.current, r = box.current?.getBoundingClientRect(); if (!d || !r) return;
    const dx = ((ev.clientX - d.x) / r.width) * 100, dy = ((ev.clientY - d.y) / r.height) * 100; if (!d.moved && Math.abs(dx) + Math.abs(dy) < 0.6) return; if (!d.moved) { d.moved = true; keep(d.before); }
    if (d.mode === 'size') { const line = d.el.t === 'line'; put(d.i, { w: round(line ? d.el.w + dx : Math.max(1, d.el.w + dx)), h: round(line ? d.el.h + dy : Math.max(0.5, d.el.h + dy)) }, true); return; }
    // edges and middle snap to the canvas
    const snap = (v: number, size: number) => { for (const [a, b] of [[v, 0], [v, 5], [v + size / 2, 50], [v + size, 95], [v + size, 100]]) if (Math.abs(a - b) < 1) return v + (b - a); return v; };
    const clamp = (v: number) => Math.max(-50, Math.min(140, v)); put(d.i, { x: round(clamp(snap(d.el.x + dx, d.el.w))), y: round(clamp(snap(d.el.y + dy, d.el.h))) }, true);
  };
  const undo = () => { const p = past.at(-1); if (!p) return; setPast(past.slice(0, -1)); onChange(p); };
  const keys = (ev: KeyboardEvent) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undo(); return; }
    if (at === null || !e) return; const s = ev.shiftKey ? 5 : 1; const step = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[ev.key];
    if (step) { ev.preventDefault(); put(at, { x: round(e.x + step[0]), y: round(e.y + step[1]) }); } else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); remove(at); } else if (ev.key === 'Escape') { ev.stopPropagation(); setAt(null); }
  };
  const colour = (label: string, value: string | undefined, on: (c: string | undefined) => void, none = false) => (
    <div className="fe-colour"><span>{label}</span><input type="color" aria-label={label} value={`#${value ? colourOf(value, theme) : 'FFFFFF'}`} onChange={(ev) => on(ev.target.value.slice(1).toUpperCase())} />
      <select aria-label={`${label} from the palette`} value={value && (TOKENS as readonly string[]).includes(value) ? value : value ? 'own' : 'none'} onChange={(ev) => on(ev.target.value === 'none' ? undefined : ev.target.value === 'own' ? value && colourOf(value, theme) : ev.target.value)}>{none && <option value="none">None</option>}<option value="own">Own colour</option>{([['page', 'Background'], ['cover', 'Cover'], ['panel', 'Panel'], ['head', 'Headings'], ['text', 'Text'], ['muted', 'Soft text'], ['accent', 'Accent'], ['accent2', 'Second accent'], ['onAccent', 'On accent'], ['onCover', 'On cover']] as const).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>);
  const num = (label: string, v: number, on: (n: number) => void, min: number, max: number, step: number) => <label className="fe-num"><span>{label}</span><input type="range" min={min} max={max} step={step} value={v} onChange={(ev) => on(Number(ev.target.value))} /></label>;
  return (
    <div className="fe">
      <div className="fe-bar" role="toolbar" aria-label="Add and undo">
        <button type="button" onClick={() => add(text('New text'))}><Icon name="plus" size={14} /> Text</button>
        <button type="button" onClick={() => add({ t: 'rect', x: 35, y: 35, w: 30, h: 30, fill: 'accent', lineW: 0, r: 2, o: 1 })}><Icon name="plus" size={14} /> Box</button>
        <button type="button" onClick={() => add({ t: 'ellipse', x: 40, y: 50 - 10 * ratio, w: 20, h: 20 * ratio, fill: 'accent2', lineW: 0, o: 1 })}><Icon name="plus" size={14} /> Circle</button>
        <button type="button" onClick={() => add({ t: 'line', x: 30, y: 50, w: 40, h: 0, color: 'accent', lineW: 0.6, arrow: false, dash: false })}><Icon name="plus" size={14} /> Line</button>
        {onImage && <button type="button" onClick={() => file.current?.click()}><Icon name="image" size={14} /> {hasImage ? 'Change picture' : 'Picture'}</button>}
        {hasData && !free.els.some((x) => x.t === 'data') && <button type="button" onClick={() => add({ t: 'data', x: 10, y: 25, w: 80, h: 60 })}>Put the chart back</button>}
        <button type="button" onClick={undo} disabled={!past.length} aria-label="Undo"><Icon name="undo" size={14} /> Undo</button>
        <button type="button" className="primary" onClick={onClose}>Done</button>
        <input ref={file} type="file" hidden accept="image/*" onChange={async (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (!f || !onImage) return; try { const d = await imageToDataUrl(f); onImage(d); if (!live.current.els.some((x) => x.t === 'image')) add({ t: 'image', x: 30, y: 25, w: 40, h: 50, r: 1.5 }); } catch (x) { setErr((x as Error).message); } }} />
      </div>
      <div className="fe-stage" ref={box} tabIndex={0} role="application" aria-label="Drag things to arrange them. Arrow keys move the selected one." onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onPointerDown={() => setAt(null)} onKeyDown={keys}>
        {children}
        {free.els.map((x, i) => { const l = x.t === 'line'; return <div key={i} className={`fe-el${i === at ? ' on' : ''}`} style={{ left: `${l ? Math.min(x.x, x.x + x.w) : x.x}%`, top: `${l ? Math.min(x.y, x.y + x.h) : x.y}%`, width: `${Math.max(1.5, Math.abs(x.w))}%`, height: `${Math.max(2, Math.abs(x.h))}%` }} onPointerDown={(ev) => down(ev, i, 'move')}>{i === at && <span className="fe-grip" onPointerDown={(ev) => down(ev, i, 'size')} />}</div>; })}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      {e && at !== null ? (
        <div className="fe-props" role="group" aria-label={`Selected: ${NAME[e.t]}`}>
          {e.t === 'text' && <>
            <textarea aria-label="Words" rows={2} maxLength={1200} value={e.text} onChange={(ev) => put(at, { text: ev.target.value })} />
            <div className="fe-row"><FontInput label="Font" value={e.font === 'head' ? theme.headFont : e.font === 'body' ? theme.bodyFont : e.font} onChange={(f) => put(at, { font: f })} />{num('Size', e.size, (v) => put(at, { size: v }), 1.5, 30, 0.25)}{colour('Colour', e.color, (c) => put(at, { color: c ?? 'text' }))}</div>
            <div className="fe-row">
              <button type="button" aria-pressed={e.bold} onClick={() => put(at, { bold: !e.bold })}><b>B</b></button><button type="button" aria-pressed={e.italic} aria-label="Italic" onClick={() => put(at, { italic: !e.italic })}><i>I</i></button>
              {(['left', 'center', 'right'] as const).map((a) => <button type="button" key={a} aria-pressed={e.align === a} onClick={() => put(at, { align: a })}>{a === 'center' ? 'Centre' : a === 'left' ? 'Left' : 'Right'}</button>)}
              <select aria-label="List" value={e.list} onChange={(ev) => put(at, { list: ev.target.value as 'none' })}><option value="none">No bullets</option><option value="dot">Bullets</option><option value="num">Numbers</option><option value="check">Ticks</option></select>
            </div></>}
          {(e.t === 'rect' || e.t === 'ellipse') && <div className="fe-row">{colour('Fill', e.fill, (c) => put(at, { fill: c }), true)}{colour('Outline', e.line, (c) => put(at, { line: c, lineW: c && !e.lineW ? 0.4 : e.lineW }), true)}{num('See-through', 1 - e.o, (v) => put(at, { o: round((1 - v) * 10) / 10 }), 0, 0.95, 0.05)}{e.t === 'rect' && num('Round corners', e.r, (v) => put(at, { r: v }), 0, 25, 0.5)}{e.line && num('Outline width', e.lineW, (v) => put(at, { lineW: v }), 0.1, 3, 0.1)}</div>}
          {e.t === 'line' && <div className="fe-row">{colour('Colour', e.color, (c) => put(at, { color: c ?? 'accent' }))}{num('Width', e.lineW, (v) => put(at, { lineW: v }), 0.1, 4, 0.1)}<button type="button" aria-pressed={e.arrow} onClick={() => put(at, { arrow: !e.arrow })}>Arrow</button><button type="button" aria-pressed={e.dash} onClick={() => put(at, { dash: !e.dash })}>Dashed</button></div>}
          {e.t === 'image' && <div className="fe-row">{num('Round corners', e.r, (v) => put(at, { r: v }), 0, 50, 0.5)}</div>}
          <div className="fe-row"><button type="button" onClick={() => layer(at, at + 1)} disabled={at === free.els.length - 1}>Forward</button><button type="button" onClick={() => layer(at, at - 1)} disabled={at === 0}>Back</button><button type="button" onClick={() => add({ ...e, x: e.x + 3, y: e.y + 3 })}>Copy</button><button type="button" className="danger" onClick={() => remove(at)} disabled={free.els.length <= 1}><Icon name="trash" size={14} /> Delete</button></div>
        </div>
      ) : <div className="fe-props"><div className="fe-row">{colour('Background', free.bg, (c) => commit({ ...free, bg: c ?? 'page' }))}<span className="muted">Click anything to change it. Drag to move, pull the corner to resize.</span>{onReset && <button type="button" className="link" onClick={() => { setAt(null); onReset(); }}>Back to the ready-made layout</button>}</div></div>}
    </div>
  );
}
