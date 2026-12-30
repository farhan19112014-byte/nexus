/**
 * Educational mode's rooms: the classroom, and the inside of the textbook. After "deep dive in …" NEXUS goes into the book
 * (a short film) and explains there: every part of his answer is a page of its own, and what he is talking about stands up
 * from it. The pages turn with his voice; the reader can turn them too.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { companion, memory } from '../core/runtime';
import { useSnapshot } from '../components/hooks';
import { Icon } from '../components/Icon';
import { RoomBehind, RoomBoard, RoomFront } from '../rooms/Rooms';
import type { UIMessage } from '../ai/context';
import { isDeepDive, subjectOf } from '../../shared/scientist';
import { nothingToPicture } from '../../shared/visual';
import { trip, WORLD_NAME } from './trip';
import { Book, type Place } from './Book';
import { PAPER, sheetsOf } from './worlds';
import { Film, readyFilm, type Reel } from './film/Film';
import { bookReel } from './film/reel';
import { bookSound } from './film/sound';
import './book.css';

export { trip };
const useTrip = () => useSyncExternalStore(trip.subscribe, trip.get);
export function StudyBehind({ onBook }: { onBook: (inside: boolean, flying: boolean) => void }) {
  const t = useTrip(); const inside = t.at === 'book', flying = inside && t.phase === 'film';
  useEffect(() => { onBook(inside, flying); return () => onBook(false, false); }, [inside, flying, onBook]); useEffect(readyFilm, []);
  useEffect(() => { if (flying) return () => companion.holdSpeech(false); }, [flying]);   // the voice waits for the end of the film
  if (!inside) return <RoomBehind of="education" />;
  const p = PAPER[t.world];
  return <div className={`sci-behind at-book${flying ? '' : ' up'}`} data-testid="book-world" data-world={t.world} data-phase={t.phase} key={t.world} style={{ '--sky1': p.sky[0], '--sky2': p.sky[1], '--ground': p.ground } as CSSProperties} aria-hidden>
    <div className="bk-sky" />{sheetsOf(t.world).map((s, i) => <img className="bk-sheet" key={i} src={s} alt="" style={{ '--n': i } as CSSProperties} />)}<div className="bk-floor"><i /></div>
  </div>;
}
export function StudyFront() {
  const t = useTrip(); const inside = t.at === 'book', film = inside && t.phase === 'film'; const [, again] = useState(0);
  // the last picture of the film melts into the page
  const show = useRef<{ id: number; reel: Reel } | null>(null); if (film && !show.current) show.current = { id: Date.now(), reel: bookReel(t.film, t.world, t.topic.replace(/^./, (x) => x.toUpperCase())) };
  useEffect(() => { if (film || !show.current) return; const h = setTimeout(() => { show.current = null; again((n) => n + 1); }, 700); return () => clearTimeout(h); }, [film]);
  const sound = useRef<(() => void) | null>(null); const start = useCallback(() => { const s = memory.settings; if (!s.quietMode && (s.voiceOutput || s.sounds)) sound.current = bookSound(s.speechVolume, trip.get().film); }, []); useEffect(() => { if (!film) return; return () => { sound.current?.(); sound.current = null; }; }, [film]);
  useEffect(() => { if (!film) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); trip.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [film]);
  const f = show.current;
  return (<>
    {inside ? <i className="sc-light" style={{ '--glow': PAPER[t.world].glow } as CSSProperties} aria-hidden /> : <RoomFront of="education" />}
    {f && <div className={`film-wrap${film ? '' : ' over'}`} key={f.id}><Film reel={f.reel} onStart={start} onEnd={trip.skip} /></div>}
    {film && <button type="button" className="film-skip" onClick={() => trip.skip()} data-testid="skip-film">Skip</button>}
    <span className="sr-only" role="status">{film ? 'Going into the textbook' : inside ? `Inside the textbook: ${WORLD_NAME[t.world]}` : ''}</span>
  </>);
}

export function StudyBoard({ m, asked }: { m: UIMessage | null; asked?: string }) {
  const t = useTrip(); const snap = useSnapshot(); const topic = asked && !nothingToPicture(asked) ? subjectOf(asked) : null;
  if (t.at === 'book') return <Book key={m?.id} m={m} asked={asked} world={t.world} away={t.phase === 'film'} topic={t.topic} place={BOOK} />;
  const offer = m?.role === 'assistant' && m.status === 'complete' && m.meta?.isLLM && !m.creation && !m.safety && topic && !snap.busy && !isDeepDive(asked!);
  return <><RoomBoard of="education" m={m} asked={asked} />{offer && <button type="button" className="bk-invite" onClick={() => void companion.send(`Deep dive into ${topic}`)} data-testid="into-book"><Icon name="book" size={18} /> Go into the book</button>}</>;
}
const BOOK: Place = { id: 'book', name: 'The textbook', page: 'the page', photos: true, back: 'Back to class', icon: 'book', leave: () => trip.leave(), empty: ['What shall we look at?', 'Name a topic, and we turn to its page.'], loading: 'Turning to the right page…' };
