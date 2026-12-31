/**
 * Legal mode's rooms: the law library, and the world of the law behind its wall. After "deep dive in …" NEXUS goes through the hidden
 * archive (a short film) and explains at the place the question is about: every part of his answer is a page of the case file.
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
import { LAW_NAME, brief } from './brief';
import { LAW_LIGHT } from './light';
import { lawReel } from './film/reel';
import { lawSound } from './film/sound';
import './law.css';

const pic = (n: string) => `${import.meta.env.BASE_URL}law/${n}`;
const useBrief = () => useSyncExternalStore(brief.subscribe, brief.get);
export { brief as way };
export function Behind({ onDive }: { onDive: (inside: boolean, flying: boolean) => void }) {
  const v = useBrief(); const inside = v.at === 'law', flying = inside && v.phase === 'film';
  useEffect(() => { onDive(inside, flying); return () => onDive(false, false); }, [inside, flying, onDive]); useEffect(readyFilm, []);
  useEffect(() => { if (flying) return () => companion.holdSpeech(false); }, [flying]);   // the voice waits for the end of the film
  if (!inside) return <RoomBehind of="legal" />;
  return <div className="sci-behind at-law" data-testid="law-place" data-place={v.place} data-phase={v.phase} aria-hidden>
    <img className="lw-place" key={v.place} src={pic(`${v.place}.jpg`)} alt="" />{!flying && <Air key={`air-${v.place}`} of="legal" />}
  </div>;
}
export function Front() {
  const v = useBrief(); const inside = v.at === 'law', film = inside && v.phase === 'film'; const [, again] = useState(0);
  // the last picture of the film melts into the page
  const show = useRef<{ id: number; reel: Reel } | null>(null); if (film && !show.current) show.current = { id: Date.now(), reel: lawReel(v.film, v.place, pic(`${v.place}.jpg`)) };
  useEffect(() => { if (film || !show.current) return; const h = setTimeout(() => { show.current = null; again((n) => n + 1); }, 700); return () => clearTimeout(h); }, [film]);
  const sound = useRef<(() => void) | null>(null); const start = useCallback(() => { const s = memory.settings; if (!s.quietMode && (s.voiceOutput || s.sounds)) sound.current = lawSound(s.speechVolume, brief.get().film); }, []); useEffect(() => { if (!film) return; return () => { sound.current?.(); sound.current = null; }; }, [film]);
  useEffect(() => { if (!film) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); brief.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [film]);
  const f = show.current;
  return (<>
    {inside ? <><i className="sc-light" style={{ '--glow': LAW_LIGHT[v.place] } as CSSProperties} aria-hidden />
      <div className="sci-front at-law" aria-hidden><picture><source media="(max-width: 899px)" srcSet={pic('desk-m.webp')} /><img src={pic('desk.webp')} alt="" /></picture><i className="sc-fill" /><i className="sc-shade" />{!film && <span className="sc-place" key={v.place}>At: {LAW_NAME[v.place]}</span>}</div></> : <RoomFront of="legal" />}
    {f && <div className={`film-wrap${film ? '' : ' over'}`} key={f.id}><Film reel={f.reel} onStart={start} onEnd={brief.skip} /></div>}
    {film && <button type="button" className="film-skip" onClick={() => brief.skip()} data-testid="skip-film">Skip</button>}
    <span className="sr-only" role="status">{film ? 'Going into the archive' : inside ? `In the law: ${LAW_NAME[v.place]}` : ''}</span>
  </>);
}
export function Board({ m, asked }: { m: UIMessage | null; asked?: string }) {
  const v = useBrief(); const snap = useSnapshot(); const topic = asked && !nothingToPicture(asked) ? subjectOf(asked) : null;
  if (v.at === 'law') return <Book key={m?.id} m={m} asked={asked} world="past" away={v.phase === 'film'} topic={v.topic} place={LAW} />;
  const offer = m?.role === 'assistant' && m.status === 'complete' && m.meta?.isLLM && !m.creation && !m.safety && topic && !snap.busy && !isDeepDive(asked!);
  return <><RoomBoard of="legal" m={m} asked={asked} />{offer && <button type="button" className="bk-invite lw-invite" onClick={() => void companion.send(`Deep dive into ${topic}`)} data-testid="into-law"><Icon name="scales" size={18} /> Open the case file</button>}</>;
}
const LAW: Place = { id: 'law', name: 'The case file', page: 'the case file', photos: false, back: 'Back to the library', icon: 'scales', leave: () => brief.leave(), empty: ['What shall we look up?', 'Name a legal topic, and we find its place.'], loading: 'Finding the right file…', note: 'General legal information, not legal advice. Laws differ by place and change: ask a qualified lawyer about your own case.' };
