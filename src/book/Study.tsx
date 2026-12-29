/**
 * Educational mode's rooms: the classroom, and the inside of the textbook. After "deep dive in …" NEXUS goes into the book
 * (a short film) and explains there: every part of his answer is a page of its own, and what he is talking about stands up
 * from it. The pages turn with his voice; the reader can turn them too.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { companion, memory } from '../core/runtime';
import { useSnapshot } from '../components/hooks';
import { Icon } from '../components/Icon';
import { Message } from '../components/ChatPanel';
import { Markdown } from '../components/Markdown';
import { attention, rectPoint } from '../character3d/attention';
import { speakable } from '../voice/speakable';
import { RoomBehind, RoomBoard, RoomFront } from '../rooms/Rooms';
import type { UIMessage } from '../ai/context';
import { chapterOf, fitting, pageOf, type Part } from '../../shared/show';
import { isDeepDive, subjectOf } from '../../shared/scientist';
import { nothingToPicture } from '../../shared/visual';
import { trip, WORLD_NAME, type World } from './trip';
import { PAPER, sheetsOf } from './worlds';
import { fetchPicture, PopUp } from './PopUp';
import { Film, readyFilm } from './film/Film';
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
  const show = useRef<{ id: number; film: typeof t.film; world: World; topic: string } | null>(null); if (film && !show.current) show.current = { id: Date.now(), film: t.film, world: t.world, topic: t.topic.replace(/^./, (x) => x.toUpperCase()) };
  useEffect(() => { if (film || !show.current) return; const h = setTimeout(() => { show.current = null; again((n) => n + 1); }, 700); return () => clearTimeout(h); }, [film]);
  const sound = useRef<(() => void) | null>(null); const start = useCallback(() => { const s = memory.settings; if (!s.quietMode && (s.voiceOutput || s.sounds)) sound.current = bookSound(s.speechVolume, trip.get().film); }, []); useEffect(() => { if (!film) return; return () => { sound.current?.(); sound.current = null; }; }, [film]);
  useEffect(() => { if (!film) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); trip.skip(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [film]);
  const f = show.current;
  return (<>
    {inside ? <i className="sc-light" style={{ '--glow': PAPER[t.world].glow } as CSSProperties} aria-hidden /> : <RoomFront of="education" />}
    {f && <div className={`film-wrap${film ? '' : ' over'}`} key={f.id}><Film film={f.film} world={f.world} title={f.topic} onStart={start} onEnd={trip.skip} /></div>}
    {film && <button type="button" className="film-skip" onClick={() => trip.skip()} data-testid="skip-film">Skip</button>}
    <span className="sr-only" role="status">{film ? 'Going into the textbook' : inside ? `Inside the textbook: ${WORLD_NAME[t.world]}` : ''}</span>
  </>);
}

/** what is being said right now */
function useSaid() { const [said, set] = useState(''); useEffect(() => companion.onSaying(set), []); return said; }
export function StudyBoard({ m, asked }: { m: UIMessage | null; asked?: string }) {
  const t = useTrip(); const snap = useSnapshot(); const topic = asked && !nothingToPicture(asked) ? subjectOf(asked) : null;
  if (t.at === 'book') return <Book key={m?.id} m={m} asked={asked} world={t.world} away={t.phase === 'film'} topic={t.topic} />;
  const offer = m?.role === 'assistant' && m.status === 'complete' && m.meta?.isLLM && !m.creation && !m.safety && topic && !snap.busy && !isDeepDive(asked!);
  return <><RoomBoard of="education" m={m} asked={asked} />{offer && <button type="button" className="bk-invite" onClick={() => void companion.send(`Deep dive into ${topic}`)} data-testid="into-book"><Icon name="book" size={18} /> Go into the book</button>}</>;
}
function Book({ m, asked, world, away, topic }: { m: UIMessage | null; asked?: string; world: World; away: boolean; topic: string }) {
  const snap = useSnapshot(); const calm = memory.settings.reducedMotion; const live = m?.status === 'sending' || m?.status === 'streaming';
  const text = m?.role === 'assistant' && !m.error && !m.safety && !m.creation && m.status !== 'cancelled' ? m.text : ''; const chapter = useMemo(() => (text ? chapterOf(text) : null), [text]); const parts = chapter?.parts ?? [];
  const spoken = useMemo(() => (chapter?.parts ?? []).map((p, i) => speakable(`${i ? '' : `${chapter!.title}\n${chapter!.intro}\n`}${p.head}\n${p.body}`)), [chapter]); const pages = useRef(spoken); pages.current = spoken;
  // the page follows his voice, until the reader turns one himself; from then on it stays where it was put
  const [page, setPage] = useState(0); const [own, setOwn] = useState(false); const [back, setBack] = useState(false); const said = useSaid(); const ownRef = useRef(own); ownRef.current = own; const at = Math.min(page, Math.max(0, parts.length - 1)); const reading = useRef(0);
  const voiced = snap.speaking || snap.state === 'paused';
  useEffect(() => { if (!said) return; reading.current = pageOf(said, pages.current, reading.current); if (!ownRef.current) { setBack(false); setPage(reading.current); } }, [said]);
  const turn = (to: number) => { setBack(to < at); setOwn(true); setPage(to); }; const follow = () => { setOwn(false); setBack(reading.current < at); setPage(reading.current); };
  const P: Part | null = parts[at] ?? null; const show = useMemo(() => (P ? (live && at === parts.length - 1 ? P.show : fitting(P)) : null), [P, live, at, parts.length]); const next = parts[at + 1]; useEffect(() => { if (next?.show?.k === 'picture') void fetchPicture(next.show.query); }, [next]);
  // he looks at what he shows, and points at every new page
  const box = useRef<HTMLElement>(null); useEffect(() => { if (away) { attention.set('visual', null); return; } attention.set('visual', { label: 'the page', point: () => rectPoint(box.current?.querySelector('.pu.lit .pu-card') ?? box.current, 0.4, box.current?.querySelector('.pu.lit') ? 0.5 : 0.25) }); const h = setTimeout(() => attention.focus('visual'), 500); return () => { clearTimeout(h); attention.set('visual', null); }; }, [away]);
  const seen = useRef(0); useEffect(() => { if (seen.current === at || away) return; seen.current = at; attention.focus('visual'); if (voiced && !calm && !own) void companion.playSkill('point_right'); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = useRef<HTMLDivElement>(null); useEffect(() => { words.current?.scrollTo({ top: 0 }); }, [at]);
  const last = parts.length > 0 && at === parts.length - 1 && !live;
  return (
    <section className={`bk-book${away ? ' away' : ''}`} ref={box} aria-label="The textbook" data-testid="book" data-page={parts.length ? at + 1 : 0} data-pages={parts.length}>
      <i className="bk-block" aria-hidden />
      <div className={`bk-page${back ? ' back' : ''}`} key={at}>
        {P ? <>
          <PopUp show={show} head={P.head} topic={`${chapter?.title ?? ''} ${topic}`} world={world} said={!own || reading.current === at ? said : ''} talking={voiced && !away} ready={!away} />
          <div className="bk-words" ref={words} tabIndex={0} aria-live="polite">
            {at === 0 && chapter?.title && <p className="bk-chapter">{chapter.title}</p>}{at === 0 && chapter?.intro && <div className="bk-intro"><Markdown text={chapter.intro} /></div>}
            <h2>{P.head}</h2><Markdown text={P.body} />{live && at === parts.length - 1 && <span className="cursor" aria-hidden>▍</span>}{last && !!m?.sources?.length && <p className="bk-from">Read for this: {m.sources.slice(0, 3).map((x, i) => <span key={x.id}>{i > 0 && ', '}<a href={x.url} target="_blank" rel="noreferrer noopener">{x.title}</a></span>)}</p>}
          </div></>
          : <>
            <PopUp show={null} head={m && !live ? (asked && subjectOf(asked)) || topic : topic} world={world} said="" talking={false} ready={!away} />
            <div className="bk-words" tabIndex={0} aria-live="polite">{!m ? <><h2>What shall we look at?</h2><p>Name a topic, and we turn to its page.</p></> : live && !text ? <p className="bk-status" role="status">{m.stage === 'researching' ? 'Looking it up…' : 'Turning to the right page…'}</p> : <div className="cap-reply"><Message m={m} lastAssistant={!snap.busy} /></div>}</div></>}
      </div>
      <footer className="bk-foot">
        <button type="button" onClick={() => trip.leave()} data-testid="to-class"><Icon name="book" size={16} /> <span>Back to class</span></button>
        {parts.length > 1 && <span className="bk-turn"><button type="button" aria-label="Previous page" disabled={at === 0} onClick={() => turn(at - 1)}>‹</button><span aria-live="polite">Page {at + 1} of {parts.length}</span><button type="button" aria-label="Next page" disabled={at >= parts.length - 1} onClick={() => turn(at + 1)}>›</button></span>}
        {own && voiced && reading.current !== at ? <button type="button" onClick={follow}>Follow NEXUS</button> : m && P && last && companion.tts.supported && !voiced ? <button type="button" onClick={() => { reading.current = 0; setOwn(false); setPage(0); companion.readAloud(m.text); }}><Icon name="speaker" size={16} /> <span>Explain again</span></button> : <i />}
      </footer>
    </section>
  );
}
