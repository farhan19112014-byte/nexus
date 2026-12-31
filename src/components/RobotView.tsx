/**
 * Robot view (default): the robot is the interface. It fills the window; voice is the primary input; the current
 * exchange is shown as captions under the robot (so the app is usable without sound and for screen readers); typing
 * is a compact alternative; everything else (conversation history, skills, memory, settings) opens from the menu.
 */
import { isWinter } from '../winter/season';
import { Snow, SnowCap } from '../winter/Winter';
import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Stage from './Stage';
import { Message } from './ChatPanel';
import { Icon } from './Icon';
import { AttachImage, imageInputHandlers } from './AttachImage';
import { VoiceScope } from '../space/VoiceScope';
import { companion, memory } from '../core/runtime';
import { useSnapshot, useStore } from './hooks';
import { attachCursorGaze } from '../core/cursorGaze';
import { visionHost } from '../vision/host';
import { loadVision } from '../core/runtime';
import type { LiveVision } from '../vision/liveVision';
const VisionPanel = lazy(() => import('../vision/VisionPanel'));
import { engine } from '../core/runtime';
import { staging } from '../character3d/staging';
import { lesson } from '../teach/gate';
import { spaceOf } from '../rooms/space';
import { isDeepDive, isMindDive, subjectOf } from '../../shared/scientist';
import { detectEmergency } from '../../shared/safety';
// scientist mode: the lab, the ship and the whiteboard download when the mode is first used
/** the snowman on the type box: only in winter, so it is its own small download */
const Snowballs = lazy(() => import('../winter/Snowballs').then((m) => ({ default: m.Snowballs })));
const room = () => import('../scientist/Room');
const Behind = lazy(() => room().then((m) => ({ default: m.Behind }))), Front = lazy(() => room().then((m) => ({ default: m.Front }))), Board = lazy(() => room().then((m) => ({ default: function Board(p: { m: Parameters<typeof m.Whiteboard>[0]['m']; asked?: string }) { return m.Whiteboard({ ...p, at: m.useJourney() }); } })));

// the rooms of the other specialist modes
const rooms = () => import('../rooms/Rooms'); const RoomBehind = lazy(() => rooms().then((m) => ({ default: m.RoomBehind }))), RoomFront = lazy(() => rooms().then((m) => ({ default: m.RoomFront }))), RoomBoard = lazy(() => rooms().then((m) => ({ default: m.RoomBoard })));
// the modes whose deep dive goes somewhere: into the textbook, into the body, into the computer, into the law, and in Default mode into his own mind. Each brings its rooms and its way there and back
type Den = typeof import('../body/Ward'); const DIVES: Partial<Record<string, () => Promise<Den>>> = { education: () => import('../book/Study') as unknown as Promise<Den>, medical: () => import('../body/Ward'), it: () => import('../chip/Machine') as unknown as Promise<Den>, legal: () => import('../law/Court') as unknown as Promise<Den>, default: () => import('../mind/Mind') as unknown as Promise<Den> };
const DENS = Object.fromEntries(Object.entries(DIVES).map(([k, get]) => [k, { Behind: lazy(() => get!().then((m) => ({ default: m.Behind }))), Front: lazy(() => get!().then((m) => ({ default: m.Front }))), Board: lazy(() => get!().then((m) => ({ default: m.Board }))) }]));
const LessonBoard = lazy(() => room().then((m) => ({ default: m.LessonBoard }))); const Offer = lazy(() => import('../teach/Offer'));

/** long enough to need the room beside the robot: about eight lines, or code or a table */
export const isLong = (t: string) => t.length > 520 || t.split('\n').length > 9 || /```|^\s*\|.+\|/m.test(t);
const showsCard = (c?: { state: string }) => !!c && c.state !== 'cancelled';

export const COMPOSE_EVENT = 'nexus:compose';

export default function RobotView({ onOpenConversation }: { onOpenConversation: () => void }) {
  const snap = useSnapshot(); useStore(memory);
  const s = memory.settings;
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [focusTick, setFocusTick] = useState(0);
  useEffect(() => { const o = () => setFocusTick((n) => n + 1); window.addEventListener(COMPOSE_EVENT, o); return () => window.removeEventListener(COMPOSE_EVENT, o); }, []);
  useEffect(() => { if (focusTick) input.current?.focus(); }, [focusTick]);
  // the eyes glance toward the pointer while idle (limited, smoothed; off under reduced motion / quiet mode)
  useSyncExternalStore(visionHost.subscribe, visionHost.getStatus); const visionOn = visionHost.on;
  // Live Vision's code is fetched the first time its button is pressed; the camera itself still needs "Activate"
  const [lv, setLv] = useState<LiveVision | null>(visionHost.instance); const [vToggle, setVToggle] = useState(0);
  const openVision = () => { if (lv) { setVToggle((n) => n + 1); return; } void loadVision().then(setLv).catch(() => companion.notifications.push('error', 'Live Vision could not be loaded — check the connection to NEXUS and try again.', { react: false })); };
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = view.current; if (!el) return;
    return attachCursorGaze(el, { engine, state: () => companion.sm.state, allowed: () => !memory.settings.reducedMotion && !memory.settings.quietMode && memory.settings.idleLevel !== 'off' && (typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: reduce)').matches) });
  }, []);
  // a sent message gets a short visual acknowledgement on the text box
  const [sent, setSent] = useState(0);
  // a reviewed voice transcript opens the text box with the words, ready to edit or send
  useEffect(() => { if (snap.draft !== null) { setText(snap.draft); companion.clearDraft(); setFocusTick((n) => n + 1); } }, [snap.draft]);

  const lastUser = [...snap.messages].reverse().find((m) => m.role === 'user');
  const lastAsst = [...snap.messages].reverse().find((m) => m.role === 'assistant' || m.role === 'system');
  const showAsst = lastAsst && (!lastUser || lastAsst.at >= lastUser.at) ? lastAsst : null;
  // something big to look at (a creation, a picture, a long answer): NEXUS walks aside and the chat takes the room
  const big = !!showAsst && (showsCard(showAsst.creation) || isLong(showAsst.text)) || snap.visual?.status === 'ready';
  const [aside, setAside] = useState(big);
  useEffect(() => { if (big) { setAside(true); return; } const t = setTimeout(() => setAside(false), 900); return () => clearTimeout(t); }, [big]);   // no step back between two messages
  const [flying, setFlying] = useState(false); const onShip = useCallback((_aboard: boolean, f: boolean) => setFlying(f), []); const [inside, setInside] = useState(false); const [mind, setMind] = useState(false); const onDive = useCallback((b: boolean, f: boolean, out?: boolean) => { setInside(b); setFlying(f); if (out) setMind(false); }, []);
  const free = companion.mode.id === 'default' && !s.highContrast; const space = spaceOf(companion.mode.id, s.highContrast) ?? (mind && free ? 'default' as const : null), lab = space === 'lab', den = lab ? null : space, inBook = inside && den === 'education', dives = den ? DIVES[den] : undefined, Den = den ? DENS[den] : undefined;
  const teaching = useSyncExternalStore(lesson.subscribe, lesson.phase); const wasLab = useRef(lab); useEffect(() => { if (wasLab.current && !lab && !s.highContrast) lesson.leave(); wasLab.current = lab; }, [lab, s.highContrast]);
  const snow = isWinter(s.winter) && !s.highContrast && !space;
  // "deep dive in …": into the spaceship and off to that place, into the textbook, the body, the computer or the law ("deep dive" alone: the subject before it)
  const heard = useRef(lastUser?.id), opened = useRef(Date.now());   // only what is said now: a chat that is loaded again does not fly off by itself
  useEffect(() => {
    if (!lastUser || heard.current === lastUser.id) return; heard.current = lastUser.id; if (lastUser.at < opened.current || !(lab || dives || free)) return; const out = free && !dives;   // out here in Default mode, his mind opens with the first deep dive
    if (dives && detectEmergency(lastUser.text)) { void dives().then((d) => d.way.leave()); return; }   // in an emergency nobody waits for a film: back to the clinic, with the notice alone
    if (!(free ? isMindDive : isDeepDive)(lastUser.text) || out && detectEmergency(lastUser.text)) return;
    const said = companion.getSnapshot().messages.filter((m) => m.role === 'user').map((m) => m.text).reverse(); let topic: string | null = null; for (const t of said.slice(0, 5)) { topic = subjectOf(t); if (topic) break; }
    if (!s.reducedMotion) companion.holdSpeech(true);   // he speaks when he is there
    if (dives || out) { const get = dives ?? DIVES.default!; void get().then((d) => { if (out) { if (companion.mode.id !== 'default') { companion.holdSpeech(false); return; } setMind(true); } d.way.enter(topic ?? '', s.reducedMotion); if (d.way.get().phase === 'here') companion.holdSpeech(false); }, () => companion.holdSpeech(false)); return; }
    void room().then((r) => { r.journey.dive(topic ?? 'space', s.reducedMotion); if (r.journey.get().phase === 'here') companion.holdSpeech(false); }, () => companion.holdSpeech(false));
  }, [lastUser?.id, lab, den]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!lab) void import('../scientist/journey').then((j) => j.journey.home(true)); }, [lab]); const lastDives = useRef(dives); useEffect(() => { const before = lastDives.current; lastDives.current = dives; if (before && before !== dives) void before().then((d) => d.way.leave()); }, [dives]);
  // the board shows the answers; files being made, failed answers and safety notices keep their own card
  const onBoard = !!den || lab && (!!teaching || !showAsst || (!showsCard(showAsst.creation) && !showAsst.error && !showAsst.safety && showAsst.status !== 'cancelled'));
  const talk = useRef<HTMLDivElement>(null); const visual = !!snap.visual;
  useEffect(() => {
    const el = view.current, box = talk.current; if (!el || !box || typeof ResizeObserver !== 'function') return;
    const measure = () => {
      const wide = matchMedia('(min-width: 900px)').matches;
      if (space) {   // behind his table: the legs are below its edge
        const h = el.clientHeight; if (wide) { const low = teaching === 2 ? 0.05 * h : 0; staging.set(inBook ? { x: 0.215, top: 0.15 * h, bottom: 0.045 * h } : { x: 0.225, top: 0.2 * h + low, bottom: -0.045 * h - low }); }   // the pupil sits down
        else { const b = h * 0.36; staging.set({ x: 0.5, top: 0.1 * b, bottom: h - (inBook ? 1 : 1.12) * b }); } return;
      }
      const side = aside && wide;
      const panel = visual && !wide ? document.querySelector('.robot-layout .visual-panel') : null; const at = el.getBoundingClientRect();
      const step = (v: number) => Math.round(v / 16) * 16;   // a line more or less does not move the camera
      staging.set({ x: side ? (visionOn ? 0.34 : 0.23) : 0.5, top: panel ? Math.max(0, step(panel.getBoundingClientRect().bottom - at.top)) : 0, bottom: side ? 16 : step(box.offsetHeight) });
    };
    const ro = new ResizeObserver(measure); ro.observe(el); ro.observe(box); const p = document.querySelector('.robot-layout .visual-panel'); if (p) ro.observe(p); measure();
    return () => ro.disconnect();
  }, [aside, visual, visionOn, space, teaching, inBook]);
  const submit = () => { const t = text.trim(); if (!t && !snap.attachment) return; setText(''); setSent((n) => n + 1); void companion.send(t); };
  const writing = !!text.trim() || !!snap.attachment;   // the microphone makes way for Send
  // a note of the app (a reminder, a hello) does not push an answer off the page
  const denMsg = showAsst?.role === 'system' ? (showAsst.mode ? null : [...snap.messages].reverse().find((m) => m.role === 'assistant' && m.replyTo === lastUser?.id) ?? showAsst) : showAsst;
  const denAsked = denMsg?.role === 'assistant' ? snap.messages.find((x) => x.id === denMsg.replyTo)?.text : undefined;
  const micUnavailable = !companion.stt.supported || snap.mic === 'unsupported';
  const state = snap.state;
  const canPause = state === 'speaking' && !!companion.tts.pause;
  const busyish = snap.busy || snap.speaking || state === 'acting' || state === 'paused';
  const stopAll = () => { if (snap.listening) companion.cancelListening(); companion.stopSpeaking(); companion.stopAction(); if (snap.busy) companion.cancel(); };
  const toggleVoice = () => void memory.updateSettings({ voiceOutput: !s.voiceOutput }).then(() => { companion.applySettings(); if (s.voiceOutput) companion.stopSpeaking(); companion.acknowledgeVoice(!s.voiceOutput); });

  return (
    <div className={`robot-view${aside || space ? ' aside' : ''}${space ? ` sci${den ? ` room room-${den}` : ''}${onBoard ? ' boarded' : ''}${flying ? ' flying' : ''}` : ''}`} data-testid="robot-view" ref={view}>
      {lab && <Suspense fallback={null}><Behind onShip={onShip} /></Suspense>}
      {den && <Suspense fallback={<div className="sci-behind at-room" />}>{Den ? <Den.Behind key={den} onDive={onDive} /> : <RoomBehind of={den as 'it'} />}</Suspense>}
      {snow && <Snow />}
      <Stage compact />
      {snow && <Snow near />}
      {lab && <Suspense fallback={null}><Front />{!!teaching && <LessonBoard />}{onBoard && !teaching && <Board m={showAsst?.role === 'assistant' ? showAsst : null} asked={showAsst?.role === 'assistant' ? snap.messages.find((x) => x.id === showAsst.replyTo)?.text : undefined} />}</Suspense>}
      {den && <Suspense fallback={null}>{Den ? <Fragment key={den}><Den.Front /><Den.Board m={denMsg} asked={denAsked} /></Fragment> : <><RoomFront of={den as 'it'} /><RoomBoard of={den as 'it'} m={denMsg} asked={denAsked} /></>}</Suspense>}
      {lv && <Suspense fallback={null}><VisionPanel vision={lv} toggle={vToggle} /></Suspense>}
      <div className="talk" ref={talk}>
      <p className="maker-plate" data-testid="maker-plate"><span aria-hidden>◆</span> Made by Farhan</p>
      <div className="captions" aria-live="polite" data-testid="captions">
        {snap.messages.length > 2 && <button className="link small" onClick={onOpenConversation}>Earlier messages</button>}
        {snap.listening && <VoiceScope source="mic" label="Your voice" />}
        {!snap.listening && snap.speaking && <VoiceScope source="voice" label={`${s.robotName} is speaking`} />}
        {snap.listening && <p className="cap-interim" role="status"><Icon name="mic" /> {snap.interim || 'Listening…'}</p>}
        {!snap.listening && lastUser && !onBoard && !teaching && <p className="cap-user"><span className="sr-only">You said: </span>{lastUser.text}</p>}
        {showAsst && !onBoard && !teaching && <div className="cap-reply"><Message m={showAsst} lastAssistant={!snap.busy} /></div>}
        {!snap.messages.length && !snap.listening && !onBoard && <p className="cap-hint">{micUnavailable ? `Type to talk to ${s.robotName}.` : `Press the microphone and talk to ${s.robotName} — or type.`}</p>}
      </div>
      {!teaching && !snap.listening && <Suspense fallback={null}><Offer quiet={!!lastUser} lab={!!space} m={free && !space ? showAsst : null} about={lastUser?.text} /></Suspense>}
      {!!teaching && !lab && <Suspense fallback={null}><div className="lesson-plain"><LessonBoard /></div></Suspense>}
      <form className="type-bar" data-sent={sent} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <AttachImage />
        <label className="sr-only" htmlFor="composer">Message</label>
        <input id="composer" ref={input} value={text} maxLength={4000} autoComplete="off" placeholder={teaching === 2 ? `Explain it to ${s.robotName}` : `Message ${s.robotName}`}
          onChange={(e) => { setText(e.target.value); companion.noteTyping(e.target.value.length > 0, e.target.value); }} onBlur={() => companion.noteTyping(false)} {...imageInputHandlers(() => undefined)}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.blur(); } }} />
        <div className="dock" role="toolbar" aria-label="Voice controls">
          {canPause && <button type="button" className="dock-btn" onClick={() => companion.pauseSpeech()} aria-label="Pause speaking" title="Pause"><Icon name="pause" size={18} /></button>}
          {state === 'paused' && <button type="button" className="dock-btn" onClick={() => companion.resumeSpeech()} aria-label="Resume speaking" title="Resume"><Icon name="play" size={18} /></button>}
          {!writing && <button type="button" className={`dock-btn${visionOn ? ' on' : ''}`} onClick={openVision} aria-pressed={visionOn} aria-label={visionOn ? 'Live Vision is on — show or hide its panel' : 'Live Vision (camera)'} title="Live Vision" data-testid="vision-toggle"><Icon name="camera" size={18} /></button>}
          {!writing && <button type="button" className={`dock-btn${s.voiceOutput ? ' on' : ''}`} data-voice={s.voiceOutput ? 'on' : 'off'} onClick={toggleVoice} disabled={!companion.tts.supported} aria-pressed={s.voiceOutput} aria-label={s.voiceOutput ? 'Spoken replies on — mute' : 'Spoken replies off — unmute'} title={companion.tts.supported ? 'Spoken replies' : 'No voice available on this system'}><Icon name={s.voiceOutput ? 'speaker' : 'mute'} size={18} /></button>}
          {busyish && <button type="button" className="dock-btn" onClick={stopAll} aria-label="Stop" title="Stop (Esc)"><Icon name="stop" size={18} /></button>}
          {snap.listening
            ? <button type="button" className="mic-btn listening" onClick={() => companion.stopListening()} aria-pressed="true" aria-label="Stop listening"><Icon name="stop" size={20} /></button>
            : writing
              ? <button type="submit" className="send-btn" aria-label="Send" title="Send"><Icon name="send" size={18} /></button>
              : <button type="button" className="mic-btn" onClick={() => companion.startListening()} disabled={micUnavailable} aria-label={micUnavailable ? 'Voice input unavailable' : 'Talk'} title={micUnavailable ? (companion.voiceIn?.isDesktop ? 'Voice input in the desktop app needs a transcription service (Settings → Voice)' : 'This browser has no speech recognition') : snap.mic === 'denied' ? 'Microphone blocked — allow it in settings' : 'Talk (asks for microphone permission the first time)'}><Icon name="mic" size={20} /></button>}
        </div>
        {snow && <><SnowCap /><Suspense fallback={null}><Snowballs /></Suspense></>}
        {sent > 0 && <span className="send-flash" key={sent} aria-hidden />}
      </form>
      <p className="ai-note">{s.robotName} can make mistakes. Check important facts.</p>
      </div>
    </div>
  );
}
