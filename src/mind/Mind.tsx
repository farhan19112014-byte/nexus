/**
 * Default mode's deep dive: NEXUS takes you into his own mind (a short film) and explains at the place where such thoughts live:
 * every part of his answer is a page of its own. In Default mode there is no room; out here he stands as always.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { companion, memory } from '../core/runtime';
import '../scientist/scientist.css';
import '../rooms/rooms.css';
import { Air } from '../scientist/Air';
import { Book, type Place } from '../book/Book';
import { Film, readyFilm, type Reel } from '../book/film/Film';
import type { UIMessage } from '../ai/context';
import { worldFor } from '../book/trip';
import { MIND_NAME, thought } from './thought';
import { MIND_LIGHT } from './light';
import { mindReel } from './film/reel';
import { mindSound } from './film/sound';
import './mind.css';

const pic = (n: string) => `${import.meta.env.BASE_URL}mind/${n}`;
const useThought = () => useSyncExternalStore(thought.subscribe, thought.get);
export { thought as way };
export function Behind({ onDive }: { onDive: (inside: boolean, flying: boolean, /** back out here */ out?: boolean) => void }) {
  const v = useThought(); const inside = v.at === 'mind', flying = inside && v.phase === 'film';
  useEffect(() => { onDive(inside, flying, !inside); return () => onDive(false, false); }, [inside, flying, onDive]); useEffect(readyFilm, []);
  useEffect(() => { if (flying) return () => companion.holdSpeech(false); }, [flying]);   // the voice waits for the end of the film
  if (!inside) return null;
  return <div className="sci-behind at-mind" data-testid="mind-place" data-place={v.place} data-phase={v.phase} aria-hidden>
    <img className="mi-place" key={v.place} src={pic(`${v.place}.jpg`)} alt="" />{!flying && <Air key={`air-${v.place}`} of={v.place} />}
  </div>;
}
export function Front() {
  const v = useThought(); const inside = v.at === 'mind', film = inside && v.phase === 'film'; const [, again] = useState(0);
  // the last picture of the film melts into the page
  const show = useRef<{ id: number; reel: Reel } | null>(null); if (film && !show.current) show.current = { id: Date.now(), reel: mindReel(v.film, v.place, pic(`${v.place}.jpg`)) };
  useEffect(() => { if (film || !show.current) return; const h = setTimeout(() => { show.current = null; again((n) => n + 1); }, 700); return () => clearTimeout(h); }, [film]);
  const sound = useRef<(() => void) | null>(null); const start = useCallback(() => { const s = memory.settings; if (!s.quietMode && (s.voiceOutput || s.sounds)) sound.current = mindSound(s.speechVolume, thought.get().film); }, []); useEffect(() => { if (!film) return; return () => { sound.current?.(); sound.current = null; }; }, [film]);
  useEffect(() => { if (!film) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); thought.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [film]);
  const f = show.current;
  return (<>
    {inside ? <><i className="sc-light" style={{ '--glow': MIND_LIGHT[v.place] } as CSSProperties} aria-hidden />
      <div className="sci-front at-mind" aria-hidden><picture><source media="(max-width: 899px)" srcSet={pic('desk-m.webp')} /><img src={pic('desk.webp')} alt="" /></picture><i className="sc-fill" /><i className="sc-shade" />{!film && <span className="sc-place" key={v.place}>In his mind: {MIND_NAME[v.place]}</span>}</div></> : null}
    {f && <div className={`film-wrap${film ? '' : ' over'}`} key={f.id}><Film reel={f.reel} onStart={start} onEnd={thought.skip} /></div>}
    {film && <button type="button" className="film-skip" onClick={() => thought.skip()} data-testid="skip-film">Skip</button>}
    <span className="sr-only" role="status">{film ? 'Going into his mind' : inside ? `Inside his mind: ${MIND_NAME[v.place]}` : ''}</span>
  </>);
}
export function Board({ m, asked }: { m: UIMessage | null; asked?: string }) {
  const v = useThought(); const made = !!m?.creation; useEffect(() => { if (made) thought.leave(); }, [made]);   // a file that is being made is shown out here
  return v.at === 'mind' ? <Book key={m?.id} m={m} asked={asked} world={worldFor(v.topic)} away={v.phase === 'film'} topic={v.topic} place={MIND} /> : null;
}
const MIND: Place = { id: 'mind', name: 'A thought in the mind of NEXUS', page: 'the thought', photos: true, back: 'Back out', icon: 'robot', leave: () => thought.leave(), empty: ['What shall we think about?', 'Name anything, and we fly there.'], loading: 'Thinking…' };
