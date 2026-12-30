/**
 * Medical mode's rooms: the clinic, and the inside of the body. After "deep dive in …" NEXUS goes into the body in a tiny capsule
 * (a short film) and explains at the organ the question is about: every part of his answer is a page on the capsule's screen.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { companion, memory } from '../core/runtime';
import { useSnapshot } from '../components/hooks';
import { Icon } from '../components/Icon';
import { RoomBehind, RoomBoard, RoomFront } from '../rooms/Rooms';
import { Air } from '../scientist/Air';
import { Book, type Place } from '../book/Book';
import { Film, readyFilm, type Reel } from '../book/film/Film';
import type { UIMessage } from '../ai/context';
import { isDeepDive, subjectOf } from '../../shared/scientist';
import { nothingToPicture } from '../../shared/visual';
import { ORGAN_NAME, voyage } from './voyage';
import { LIGHT } from './light';
import { bodyReel } from './film/reel';
import { bodySound } from './film/sound';
import './body.css';

export { voyage };
const pic = (n: string) => `${import.meta.env.BASE_URL}body/${n}`;
const useVoyage = () => useSyncExternalStore(voyage.subscribe, voyage.get);
export function WardBehind({ onDive }: { onDive: (inside: boolean, flying: boolean) => void }) {
  const v = useVoyage(); const inside = v.at === 'body', flying = inside && v.phase === 'film';
  useEffect(() => { onDive(inside, flying); return () => onDive(false, false); }, [inside, flying, onDive]); useEffect(readyFilm, []);
  useEffect(() => { if (flying) return () => companion.holdSpeech(false); }, [flying]);   // the voice waits for the end of the film
  if (!inside) return <RoomBehind of="medical" />;
  return <div className={`sci-behind at-body beat-${v.organ}`} data-testid="body-place" data-organ={v.organ} data-phase={v.phase} aria-hidden>
    <img className="bd-place" key={v.organ} src={pic(`${v.organ}.jpg`)} alt="" />{!flying && <Air key={`air-${v.organ}`} of={v.organ} />}<img className="bd-dome" src={pic('dome.webp')} alt="" />
  </div>;
}
export function WardFront() {
  const v = useVoyage(); const inside = v.at === 'body', film = inside && v.phase === 'film'; const [, again] = useState(0);
  // the last picture of the film melts into the page
  const show = useRef<{ id: number; reel: Reel } | null>(null); if (film && !show.current) show.current = { id: Date.now(), reel: bodyReel(v.film, v.organ, pic(`${v.organ}.jpg`)) };
  useEffect(() => { if (film || !show.current) return; const h = setTimeout(() => { show.current = null; again((n) => n + 1); }, 700); return () => clearTimeout(h); }, [film]);
  const sound = useRef<(() => void) | null>(null); const start = useCallback(() => { const s = memory.settings; if (!s.quietMode && (s.voiceOutput || s.sounds)) sound.current = bodySound(s.speechVolume, voyage.get().film); }, []); useEffect(() => { if (!film) return; return () => { sound.current?.(); sound.current = null; }; }, [film]);
  useEffect(() => { if (!film) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); voyage.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [film]);
  const f = show.current;
  return (<>
    {inside ? <><i className="sc-light" style={{ '--glow': LIGHT[v.organ] } as CSSProperties} aria-hidden />
      <div className="sci-front at-body" aria-hidden><picture><source media="(max-width: 899px)" srcSet={pic('panel-m.webp')} /><img src={pic('panel.webp')} alt="" /></picture><i className="sc-fill" /><i className="sc-shade" />{!film && <span className="sc-place" key={v.organ}>Inside: {ORGAN_NAME[v.organ]}</span>}</div></> : <RoomFront of="medical" />}
    {f && <div className={`film-wrap${film ? '' : ' over'}`} key={f.id}><Film reel={f.reel} onStart={start} onEnd={voyage.skip} /></div>}
    {film && <button type="button" className="film-skip" onClick={() => voyage.skip()} data-testid="skip-film">Skip</button>}
    <span className="sr-only" role="status">{film ? 'Going into the body' : inside ? `Inside the body: ${ORGAN_NAME[v.organ]}` : ''}</span>
  </>);
}
export function WardBoard({ m, asked }: { m: UIMessage | null; asked?: string }) {
  const v = useVoyage(); const snap = useSnapshot(); const topic = asked && !nothingToPicture(asked) ? subjectOf(asked) : null;
  if (v.at === 'body') return <Book key={m?.id} m={m} asked={asked} world="body" away={v.phase === 'film'} topic={v.topic} place={BODY} />;
  const offer = m?.role === 'assistant' && m.status === 'complete' && m.meta?.isLLM && !m.creation && !m.safety && topic && !snap.busy && !isDeepDive(asked!);
  return <><RoomBoard of="medical" m={m} asked={asked} />{offer && <button type="button" className="bk-invite bd-invite" onClick={() => void companion.send(`Deep dive into ${topic}`)} data-testid="into-body"><Icon name="medical" size={18} /> Go inside the body</button>}</>;
}
const BODY: Place = { id: 'body', name: 'The screen of the capsule', page: 'the screen', photos: false, back: 'Back to the clinic', icon: 'medical', leave: () => voyage.leave(), empty: ['Where shall we go?', 'Name a part of the body or a condition, and we travel there.'], loading: 'Taking a closer look…', note: 'General health information, not a diagnosis. Ask a doctor about your own situation.' };
