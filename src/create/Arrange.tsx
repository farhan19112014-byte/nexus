/** The hand editor for a slide of the open presentation and for the open poster or banner. */
import { useEffect, useMemo } from 'react';
import { useStore } from '../components/hooks';
import { themeFor, type Deck } from '../../shared/deck';
import { SLIDE_H, SLIDE_W, slideToFree } from '../../shared/deckLayout';
import { designFonts, designSize, designToFree, designToSvg, type Design } from '../../shared/design';
import { deckCtl } from './deckController';
import { designCtl } from './designController';
import { fontCss, fontStore, needFont } from './fonts';
import { FreeEditor } from './FreeEditor';
import { SlideView } from './SlideView';

export function DeckArrange({ deck, slide: i, onClose }: { deck: Deck; slide: number; onClose: () => void }) {
  const s = deck.slides[i]; const free = slideToFree(s, deck, i + 1, deck.slides.length);
  return (
    <FreeEditor key={i} free={free} theme={themeFor(deck.theme, deck.accent, { ...deck.look, ...s.look })} ratio={SLIDE_W / SLIDE_H} hasImage={!!s.image} hasData={s.layout === 'chart' || s.layout === 'table'}
      onChange={(f) => deckCtl.setFree(i, f)} onImage={(data) => deckCtl.patchSlide(i, { image: { data, alt: s.image?.alt ?? '' } })} onReset={s.free ? () => deckCtl.setFree(i, null) : undefined} onClose={onClose}>
      <SlideView slide={{ ...s, free }} deck={deck} index={i} />
    </FreeEditor>
  );
}
export function DesignArrange({ design, onClose }: { design: Design; onClose: () => void }) {
  const v = useStore(fontStore); const free = designToFree(design); const [w, h] = designSize(design); const used = designFonts(design).join('|');
  useEffect(() => { for (const f of used.split('|')) if (f) void needFont(f); }, [used]);
  // drawn again when a font arrives
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const url = useMemo(() => URL.createObjectURL(new Blob([designToSvg(free ? { ...design, free } : design, fontCss(designFonts(design))).svg], { type: 'image/svg+xml' })), [design, v]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  if (!free) return null;
  return (
    <div className={`fe-poster${w > h * 1.3 ? ' wide' : ''}`}>
      <FreeEditor free={free} theme={themeFor(design.theme, design.accent, design.look)} ratio={w / h} hasImage={!!design.image} onChange={(f) => designCtl.setFree(f)} onImage={(data) => designCtl.patch({ image: { data, alt: design.image?.alt ?? '' } })} onReset={design.free ? () => designCtl.setFree(null) : undefined} onClose={onClose}>
        <img src={url} alt={design.title || 'The design'} style={{ aspectRatio: `${w} / ${h}` }} />
      </FreeEditor>
    </div>
  );
}
