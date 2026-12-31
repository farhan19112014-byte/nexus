/** An answer in pages: every part of it is a page of its own, and what NEXUS is talking about stands up from it. The pages turn with
 * his voice; the reader can turn them too. The textbook and the screen of the capsule are both this, in their own clothes. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { companion, memory } from '../core/runtime';
import { useSnapshot } from '../components/hooks';
import { Icon, type IconName } from '../components/Icon';
import { Message } from '../components/ChatPanel';
import { Markdown } from '../components/Markdown';
import { attention, rectPoint } from '../character3d/attention';
import { speakable } from '../voice/speakable';
import type { UIMessage } from '../ai/context';
import { chapterOf, fitting, pageOf, type Part } from '../../shared/show';
import { subjectOf } from '../../shared/scientist';
import { readsWith } from '../../shared/citations';
import type { World } from './trip';
import { fetchPicture, PopUp } from './PopUp';
import './book.css';

/** what is being said right now */
function useSaid() { const [said, set] = useState(''); useEffect(() => companion.onSaying(set), []); return said; }
/** what differs between the places that explain in pages */
export interface Place { id: 'book' | 'body' | 'chip' | 'law' | 'mind'; name: string; /** what he looks at */ page: string; back: string; icon: IconName; leave: () => void; empty: [string, string]; loading: string; /** photos from Wikipedia and charts may stand on a page (never in medicine: photos can be hard to look at, and figures must come from a source) */ photos: boolean; /** stands under the last page */ note?: string }
export function Book({ m, asked, world, away, topic, place }: { m: UIMessage | null; asked?: string; world: World; away: boolean; topic: string; place: Place }) {
  const snap = useSnapshot(); const calm = memory.settings.reducedMotion; const live = m?.status === 'sending' || m?.status === 'streaming';
  const text = m?.role === 'assistant' && !m.error && !m.safety && !m.creation && m.status !== 'cancelled' ? m.text : ''; const chapter = useMemo(() => (text ? chapterOf(text) : null), [text]); const parts = chapter?.parts ?? [];
  const spoken = useMemo(() => (chapter?.parts ?? []).map((p, i) => speakable(`${i ? '' : `${chapter!.title}\n${chapter!.intro}\n`}${p.head}\n${p.body}`)), [chapter]); const pages = useRef(spoken); pages.current = spoken;
  // the page follows his voice, until the reader turns one himself; from then on it stays where it was put
  const [page, setPage] = useState(0); const [own, setOwn] = useState(false); const [back, setBack] = useState(false); const said = useSaid(); const ownRef = useRef(own); ownRef.current = own; const at = Math.min(page, Math.max(0, parts.length - 1)); const reading = useRef(0);
  const voiced = snap.speaking || snap.state === 'paused';
  useEffect(() => { if (!said) return; reading.current = pageOf(said, pages.current, reading.current); if (!ownRef.current) { setBack(false); setPage(reading.current); } }, [said]);
  const turn = (to: number) => { setBack(to < at); setOwn(true); setPage(to); }; const follow = () => { setOwn(false); setBack(reading.current < at); setPage(reading.current); };
  const P: Part | null = parts[at] ?? null; const show = useMemo(() => { const x = P ? (live && at === parts.length - 1 ? P.show : fitting(P)) : null; return (x?.k === 'picture' || x?.k === 'bars') && !place.photos ? fitting({ ...P!, show: null }) : x; }, [P, live, at, parts.length, place.photos]); const next = parts[at + 1]; useEffect(() => { if (next?.show?.k === 'picture' && place.photos) void fetchPicture(next.show.query); }, [next, place.photos]);
  // he looks at what he shows, and points at every new page
  const box = useRef<HTMLElement>(null); useEffect(() => { if (away) { attention.set('visual', null); return; } attention.set('visual', { label: place.page, point: () => rectPoint(box.current?.querySelector('.pu.lit .pu-card') ?? box.current, 0.4, box.current?.querySelector('.pu.lit') ? 0.5 : 0.25) }); const h = setTimeout(() => attention.focus('visual'), 500); return () => { clearTimeout(h); attention.set('visual', null); }; }, [away, place.page]);
  const seen = useRef(0); useEffect(() => { if (seen.current === at || away) return; seen.current = at; attention.focus('visual'); if (voiced && !calm && !own) void companion.playSkill('point_right'); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = useRef<HTMLDivElement>(null); useEffect(() => { words.current?.scrollTo({ top: 0 }); }, [at]);
  const read = useMemo(() => (m?.sources ?? []).filter((x) => readsWith(text, x.title)).slice(0, 3), [m?.sources, text]); const last = parts.length > 0 && at === parts.length - 1 && !live;
  return (
    <section className={`bk-book in-${place.id}${away ? ' away' : ''}`} ref={box} aria-label={place.name} data-testid={place.id} data-page={parts.length ? at + 1 : 0} data-pages={parts.length}>
      <i className="bk-block" aria-hidden />
      <div className={`bk-page${back ? ' back' : ''}${P?.body.includes('```') ? ' code' : ''}`} key={at}>
        {P ? <>
          <PopUp show={show} head={P.head} topic={`${chapter?.title ?? ''} ${topic}`} world={world} said={!own || reading.current === at ? said : ''} talking={voiced && !away} ready={!away} />
          <div className="bk-words" ref={words} tabIndex={0} aria-live="polite">
            {at === 0 && chapter?.title && <p className="bk-chapter">{chapter.title}</p>}{at === 0 && chapter?.intro && <div className="bk-intro"><Markdown text={chapter.intro} /></div>}
            <h2>{P.head}</h2><Markdown text={P.body} />{live && at === parts.length - 1 && <span className="cursor" aria-hidden>▍</span>}{last && !!read.length && <p className="bk-from">Read for this: {read.map((x, i) => <span key={x.id}>{i > 0 && ', '}<a href={x.url} target="_blank" rel="noreferrer noopener">{x.title}</a></span>)}</p>}{place.note && last && <p className="bk-note">{place.note}</p>}
          </div></>
          : <>
            <PopUp show={null} head={m && !live ? (asked && subjectOf(asked)) || topic : topic} world={world} said="" talking={false} ready={!away} />
            <div className="bk-words" tabIndex={0} aria-live="polite">{!m ? <><h2>{place.empty[0]}</h2><p>{place.empty[1]}</p></> : live && !text ? <p className="bk-status" role="status">{m.stage === 'researching' ? 'Looking it up…' : place.loading}</p> : <div className="cap-reply"><Message m={m} lastAssistant={!snap.busy} /></div>}</div></>}
      </div>
      <footer className="bk-foot">
        <button type="button" onClick={place.leave} data-testid="to-class"><Icon name={place.icon} size={16} /> <span>{place.back}</span></button>
        {parts.length > 1 && <span className="bk-turn"><button type="button" aria-label="Previous page" disabled={at === 0} onClick={() => turn(at - 1)}>‹</button><span aria-live="polite">Page {at + 1} of {parts.length}</span><button type="button" aria-label="Next page" disabled={at >= parts.length - 1} onClick={() => turn(at + 1)}>›</button></span>}
        {own && voiced && reading.current !== at ? <button type="button" onClick={follow}>Follow NEXUS</button> : m && P && last && companion.tts.supported && !voiced ? <button type="button" onClick={() => { reading.current = 0; setOwn(false); setPage(0); companion.readAloud(m.text); }}><Icon name="speaker" size={16} /> <span>Explain again</span></button> : <i />}
      </footer>
    </section>
  );
}
