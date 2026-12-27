/** Colours, fonts and shapes of a presentation or design — every part can be any colour. Shared by the chat card and the studio. */
import { useState } from 'react';
import { themeFor, type Deck } from '../../shared/deck';
import type { Design } from '../../shared/design';
import { COLOUR_PARTS, LOOK_PRESETS, PART_LABEL, type ColourPart, type Look, type StyleId } from '../../shared/look';
import { STYLE_LOOKS, STYLES } from '../../shared/deckStyle';
import { deckCtl } from './deckController';
import { designCtl } from './designController';
import { docCtl } from './docController';
import { sheetCtl } from './sheetController';
import { FontInput } from './FreeEditor';
import type { DocStyle } from '../../shared/docSpec';
import { sheetInks, type Book } from '../../shared/sheetBook';

const HEX = /^#?([0-9a-f]{6})$/i;
function ColourInput({ label, value, onChange }: { label: string; value: string; onChange: (h: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <div className="lk-colour">
      <input type="color" value={`#${value}`} onChange={(e) => onChange(e.target.value.slice(1).toUpperCase())} aria-label={label} />
      <label><span>{label}</span><input value={text ?? `#${value}`} maxLength={7} spellCheck={false} aria-label={`${label} code`} onChange={(e) => { setText(e.target.value); const m = HEX.exec(e.target.value); if (m) onChange(m[1].toUpperCase()); }} onBlur={() => setText(null)} /></label>
    </div>
  );
}
function Presets({ on, now, list }: { on: (l: Look) => void; now: string; list?: typeof LOOK_PRESETS }) {
  return <div className="lk-presets" role="group" aria-label="Ready-made colours">{(list?.length ? list : LOOK_PRESETS).map((x) => <button key={x.name} type="button" title={x.name} aria-label={x.name} aria-pressed={x.look.cover === now} onClick={() => on(x.look)}><i style={{ background: `#${x.look.cover}` }} /><i style={{ background: `#${x.look.page}` }} /><i style={{ background: `#${x.look.accent}` }} /><i style={{ background: `#${x.look.accent2}` }} /></button>)}</div>;
}

/** one tap changes the whole presentation: 3D, Pop, Gradient, Neon, Classic */
export function StyleModes({ now, disabled, onPick }: { now: StyleId; disabled?: boolean; onPick: (s: StyleId) => void }) {
  return <div className="lk-modes" role="group" aria-label="Style of the presentation">{STYLES.map((x) => <button key={x.id} type="button" className={`lk-mode m-${x.id}`} aria-pressed={now === x.id} disabled={disabled} title={x.about} onClick={() => onPick(x.id)} data-testid={`style-${x.id}`}><i aria-hidden />{x.name}</button>)}</div>;
}
/** `slide`: the slide on show, which can be given colours of its own */
export function DeckStyle({ deck, slide }: { deck: Deck; slide: number }) {
  const [one, setOne] = useState(false); const s = deck.slides[slide];
  const th = themeFor(deck.theme, deck.accent, one ? { ...deck.look, ...s?.look } : deck.look);
  const now: Record<ColourPart, string> = { cover: th.dark, page: th.bg, head: th.head, text: th.text, accent: th.accent, accent2: th.accent2 };
  const set = (p: Look, whole = false) => deckCtl.setLook(p, { whole, ...(one ? { slide } : {}) });
  return (
    <div className="lk-panel" role="group" aria-label="Colours and fonts">
      <div className="lk-scope"><button type="button" aria-pressed={!one} onClick={() => setOne(false)}>All slides</button><button type="button" aria-pressed={one} onClick={() => setOne(true)}>Only slide {slide + 1}</button>{one && s?.look && <button type="button" className="link" onClick={() => deckCtl.resetSlideLook(slide)}>Same as the others</button>}</div>
      <StyleModes now={deck.look?.style ?? 'classic'} onPick={(x) => deckCtl.setStyle(x)} />
      <Presets now={now.cover} list={STYLE_LOOKS[deck.look?.style ?? 'classic']} on={(l) => set(l, true)} />
      <div className="lk-colours">{COLOUR_PARTS.map((c) => <ColourInput key={`${c}${one}`} label={PART_LABEL[c]} value={now[c]} onChange={(h) => set({ [c]: h })} />)}</div>
      {!one && <div className="lk-fonts">
        <FontInput label="Heading font" value={th.headFont} onChange={(f) => set({ headFont: f })} />
        <FontInput label="Text font" value={th.bodyFont} onChange={(f) => set({ bodyFont: f })} />
        <label className="fe-num"><span>Text size</span><input type="range" min={0.6} max={1.6} step={0.05} value={deck.look?.scale ?? 1} onChange={(e) => set({ scale: Number(e.target.value) })} /></label>
        <label className="lk-check"><input type="checkbox" checked={th.shapes} onChange={(e) => set({ shapes: e.target.checked })} /> {deck.look?.style && deck.look.style !== 'classic' ? 'Objects and shapes' : 'Circles and lines'}</label>
      </div>}
    </div>
  );
}
export function DesignStyle({ design }: { design: Design }) {
  const th = themeFor(design.theme, design.accent, design.look); const board = design.kind === 'poster' || design.kind === 'banner';
  const parts: [ColourPart, string, string][] = board ? [['cover', 'Background', th.dark], ['text', 'Text', th.darkText], ['accent', 'Accent', th.accent], ['accent2', 'Second accent', th.accent2]] : [['page', 'Background', th.bg], ['cover', 'Dark parts', th.dark], ['text', 'Text', th.text], ['accent', 'Accent', th.accent], ['accent2', 'Second accent', th.accent2]];
  return (
    <div className="lk-panel" role="group" aria-label="Colours">
      <Presets now={th.dark} on={(l) => designCtl.setLook(l, { whole: true })} />
      <div className="lk-colours">{parts.map(([c, label, v]) => <ColourInput key={c} label={label} value={v} onChange={(h) => designCtl.setLook({ [c]: h })} />)}</div>
      <div className="lk-fonts"><FontInput label="Font" value={design.look?.headFont ?? 'Arial'} onChange={(f) => designCtl.setLook({ headFont: f, bodyFont: f })} />{board && !design.free && <label className="lk-check"><input type="checkbox" checked={th.shapes} onChange={(e) => designCtl.setLook({ shapes: e.target.checked })} /> Circles</label>}</div>
    </div>
  );
}
export function DocStylePanel({ style }: { style: DocStyle }) {
  const set = (p: Partial<DocStyle>) => docCtl.setStyle(p);
  return (
    <div className="lk-panel" role="group" aria-label="Colours and font">
      <div className="lk-colours"><ColourInput label="Headings" value={style.accent} onChange={(h) => set({ accent: h })} /><ColourInput label="Text" value={style.ink ?? '1F2937'} onChange={(h) => set({ ink: h })} /><ColourInput label="Paper" value={style.paper ?? 'FFFFFF'} onChange={(h) => set({ paper: h })} /></div>
      <div className="lk-fonts"><FontInput label="Font" value={style.face ?? (style.font === 'serif' ? 'Times New Roman' : 'Arial')} onChange={(f) => set({ face: f })} /></div>
    </div>
  );
}
export function SheetStylePanel({ book }: { book: Book }) {
  const k = sheetInks(book.style); const set = sheetCtl.setStyle.bind(sheetCtl);
  return (
    <div className="lk-panel" role="group" aria-label="Colours and font">
      <Presets now={k.head} on={(l) => set({ head: l.cover, accent: l.accent, paper: l.page })} />
      <div className="lk-colours"><ColourInput label="Header row" value={k.head} onChange={(h) => set({ head: h })} /><ColourInput label="Text" value={k.ink} onChange={(h) => set({ ink: h })} /><ColourInput label="Cells" value={k.paper} onChange={(h) => set({ paper: h })} /><ColourInput label="Chart and lines" value={k.accent} onChange={(h) => set({ accent: h })} /></div>
      <div className="lk-fonts"><FontInput label="Font" value={book.style?.font ?? 'Calibri'} onChange={(f) => set({ font: f })} /></div>
    </div>
  );
}
