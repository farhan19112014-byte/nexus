/** Colours, fonts and shapes of a presentation or design — every part can be any colour. Shared by the chat card and the studio. */
import { useState } from 'react';
import { themeFor, type Deck } from '../../shared/deck';
import type { Design } from '../../shared/design';
import { COLOUR_PARTS, LOOK_FONTS, LOOK_PRESETS, PART_LABEL, type ColourPart, type Look, type LookFont } from '../../shared/look';
import { deckCtl } from './deckController';
import { designCtl } from './designController';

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
function Presets({ on, now }: { on: (l: Look) => void; now: string }) {
  return <div className="lk-presets" role="group" aria-label="Ready-made colours">{LOOK_PRESETS.map((x) => <button key={x.name} type="button" title={x.name} aria-label={x.name} aria-pressed={x.look.cover === now} onClick={() => on(x.look)}><i style={{ background: `#${x.look.cover}` }} /><i style={{ background: `#${x.look.page}` }} /><i style={{ background: `#${x.look.accent}` }} /><i style={{ background: `#${x.look.accent2}` }} /></button>)}</div>;
}

/** `slide`: the slide on show, which can be given colours of its own */
export function DeckStyle({ deck, slide }: { deck: Deck; slide: number }) {
  const [one, setOne] = useState(false); const s = deck.slides[slide];
  const th = themeFor(deck.theme, deck.accent, one ? { ...deck.look, ...s?.look } : deck.look);
  const now: Record<ColourPart, string> = { cover: th.dark, page: th.bg, head: th.head, text: th.text, accent: th.accent, accent2: th.accent2 };
  const set = (p: Look, whole = false) => deckCtl.setLook(p, { whole, ...(one ? { slide } : {}) });
  const font = (id: string) => (LOOK_FONTS.some((f) => f.id === id) ? id : /cambria/i.test(id) ? 'Times New Roman' : 'Arial');
  return (
    <div className="lk-panel" role="group" aria-label="Colours and fonts">
      <div className="lk-scope"><button type="button" aria-pressed={!one} onClick={() => setOne(false)}>All slides</button><button type="button" aria-pressed={one} onClick={() => setOne(true)}>Only slide {slide + 1}</button>{one && s?.look && <button type="button" className="link" onClick={() => deckCtl.resetSlideLook(slide)}>Same as the others</button>}</div>
      <Presets now={now.cover} on={(l) => set(l, true)} />
      <div className="lk-colours">{COLOUR_PARTS.map((c) => <ColourInput key={`${c}${one}`} label={PART_LABEL[c]} value={now[c]} onChange={(h) => set({ [c]: h })} />)}</div>
      {!one && <div className="lk-fonts">
        <label><span>Heading font</span><select value={font(th.headFont)} onChange={(e) => set({ headFont: e.target.value as LookFont })}>{LOOK_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label><span>Text font</span><select value={font(th.bodyFont)} onChange={(e) => set({ bodyFont: e.target.value as LookFont })}>{LOOK_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label className="lk-check"><input type="checkbox" checked={th.shapes} onChange={(e) => set({ shapes: e.target.checked })} /> Circles and lines</label>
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
      {board && <div className="lk-fonts"><label className="lk-check"><input type="checkbox" checked={th.shapes} onChange={(e) => designCtl.setLook({ shapes: e.target.checked })} /> Circles</label></div>}
    </div>
  );
}
