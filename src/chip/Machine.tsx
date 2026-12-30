/**
 * IT mode's rooms: the server den, and the inside of the computer. After "deep dive in …" NEXUS goes in as light (a short film)
 * and explains at the place the question is about: every part of his answer is a window of its own.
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
import { CHIP_NAME, signal } from './signal';
import { CHIP_LIGHT } from './light';
import { chipReel } from './film/reel';
import { chipSound } from './film/sound';
import './chip.css';

const pic = (n: string) => `${import.meta.env.BASE_URL}chip/${n}`;
const useSignal = () => useSyncExternalStore(signal.subscribe, signal.get);
export { signal as way };
export function Behind({ onDive }: { onDive: (inside: boolean, flying: boolean) => void }) {
  const v = useSignal(); const inside = v.at === 'chip', flying = inside && v.phase === 'film';
  useEffect(() => { onDive(inside, flying); return () => onDive(false, false); }, [inside, flying, onDive]); useEffect(readyFilm, []);
  useEffect(() => { if (flying) return () => companion.holdSpeech(false); }, [flying]);   // the voice waits for the end of the film
  if (!inside) return <RoomBehind of="it" />;
  return <div className="sci-behind at-chip" data-testid="chip-place" data-place={v.place} data-phase={v.phase} aria-hidden>
    <img className="ch-place" key={v.place} src={pic(`${v.place}.jpg`)} alt="" />{!flying && <Air key={`air-${v.place}`} of="it" />}
  </div>;
}
export function Front() {
  const v = useSignal(); const inside = v.at === 'chip', film = inside && v.phase === 'film'; const [, again] = useState(0);
  // the last picture of the film melts into the page
  const show = useRef<{ id: number; reel: Reel } | null>(null); if (film && !show.current) show.current = { id: Date.now(), reel: chipReel(v.film, v.place, pic(`${v.place}.jpg`)) };
  useEffect(() => { if (film || !show.current) return; const h = setTimeout(() => { show.current = null; again((n) => n + 1); }, 700); return () => clearTimeout(h); }, [film]);
  const sound = useRef<(() => void) | null>(null); const start = useCallback(() => { const s = memory.settings; if (!s.quietMode && (s.voiceOutput || s.sounds)) sound.current = chipSound(s.speechVolume, signal.get().film); }, []); useEffect(() => { if (!film) return; return () => { sound.current?.(); sound.current = null; }; }, [film]);
  useEffect(() => { if (!film) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); signal.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [film]);
  const f = show.current;
  return (<>
    {inside ? <><i className="sc-light" style={{ '--glow': CHIP_LIGHT[v.place] } as CSSProperties} aria-hidden />
      <div className="sci-front at-chip" aria-hidden><picture><source media="(max-width: 899px)" srcSet={pic('desk-m.webp')} /><img src={pic('desk.webp')} alt="" /></picture><i className="sc-fill" /><i className="sc-shade" />{!film && <span className="sc-place" key={v.place}>Inside: {CHIP_NAME[v.place]}</span>}</div></> : <RoomFront of="it" />}
    {f && <div className={`film-wrap${film ? '' : ' over'}`} key={f.id}><Film reel={f.reel} onStart={start} onEnd={signal.skip} /></div>}
    {film && <button type="button" className="film-skip" onClick={() => signal.skip()} data-testid="skip-film">Skip</button>}
    <span className="sr-only" role="status">{film ? 'Going into the computer' : inside ? `Inside the computer: ${CHIP_NAME[v.place]}` : ''}</span>
  </>);
}
export function Board({ m, asked }: { m: UIMessage | null; asked?: string }) {
  const v = useSignal(); const snap = useSnapshot(); const topic = asked && !nothingToPicture(asked) ? subjectOf(asked) : null;
  if (v.at === 'chip') return <Book key={m?.id} m={m} asked={asked} world="machine" away={v.phase === 'film'} topic={v.topic} place={CHIP} />;
  const offer = m?.role === 'assistant' && m.status === 'complete' && m.meta?.isLLM && !m.creation && !m.safety && topic && !snap.busy && !isDeepDive(asked!);
  return <><RoomBoard of="it" m={m} asked={asked} />{offer && <button type="button" className="bk-invite ch-invite" onClick={() => void companion.send(`Deep dive into ${topic}`)} data-testid="into-chip"><Icon name="code" size={18} /> Go inside the computer</button>}</>;
}
const CHIP: Place = { id: 'chip', name: 'A window inside the computer', page: 'the window', photos: false, back: 'Back to the den', icon: 'code', leave: () => signal.leave(), empty: ['Where shall we go?', 'Name something in a computer, and we travel there.'], loading: 'Following the wire…' };
