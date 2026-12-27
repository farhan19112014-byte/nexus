/**
 * Robot view (default): the robot is the interface. It fills the window; voice is the primary input; the current
 * exchange is shown as captions under the robot (so the app is usable without sound and for screen readers); typing
 * is a compact alternative; everything else (conversation history, skills, memory, settings) opens from the menu.
 */
import { isWinter } from '../winter/season';
import { Snow, SnowCap } from '../winter/Winter';
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  const snow = isWinter(s.winter) && !s.highContrast;
  const talk = useRef<HTMLDivElement>(null); const visual = !!snap.visual;
  useEffect(() => {
    const el = view.current, box = talk.current; if (!el || !box || typeof ResizeObserver !== 'function') return;
    const measure = () => {
      const wide = matchMedia('(min-width: 900px)').matches; const side = aside && wide;
      const panel = visual && !wide ? document.querySelector('.robot-layout .visual-panel') : null; const at = el.getBoundingClientRect();
      const step = (v: number) => Math.round(v / 16) * 16;   // a line more or less does not move the camera
      staging.set({ x: side ? (visionOn ? 0.34 : 0.23) : 0.5, top: panel ? Math.max(0, step(panel.getBoundingClientRect().bottom - at.top)) : 0, bottom: side ? 16 : step(box.offsetHeight) });
    };
    const ro = new ResizeObserver(measure); ro.observe(el); ro.observe(box); const p = document.querySelector('.robot-layout .visual-panel'); if (p) ro.observe(p); measure();
    return () => ro.disconnect();
  }, [aside, visual, visionOn]);
  const submit = () => { const t = text.trim(); if (!t && !snap.attachment) return; setText(''); setSent((n) => n + 1); void companion.send(t); };
  const writing = !!text.trim() || !!snap.attachment;   // the microphone makes way for Send
  const micUnavailable = !companion.stt.supported || snap.mic === 'unsupported';
  const state = snap.state;
  const canPause = state === 'speaking' && !!companion.tts.pause;
  const busyish = snap.busy || snap.speaking || state === 'acting' || state === 'paused';
  const stopAll = () => { if (snap.listening) companion.cancelListening(); companion.stopSpeaking(); companion.stopAction(); if (snap.busy) companion.cancel(); };
  const toggleVoice = () => void memory.updateSettings({ voiceOutput: !s.voiceOutput }).then(() => { companion.applySettings(); if (s.voiceOutput) companion.stopSpeaking(); companion.acknowledgeVoice(!s.voiceOutput); });

  return (
    <div className={`robot-view${aside ? ' aside' : ''}`} data-testid="robot-view" ref={view}>
      {snow && <Snow />}
      <Stage compact />
      {snow && <Snow near />}
      {lv && <Suspense fallback={null}><VisionPanel vision={lv} toggle={vToggle} /></Suspense>}
      <div className="talk" ref={talk}>
      <p className="maker-plate" data-testid="maker-plate"><span aria-hidden>◆</span> Made by Farhan</p>
      <div className="captions" aria-live="polite" data-testid="captions">
        {snap.messages.length > 2 && <button className="link small" onClick={onOpenConversation}>Earlier messages</button>}
        {snap.listening && <VoiceScope source="mic" label="Your voice" />}
        {!snap.listening && snap.speaking && <VoiceScope source="voice" label={`${s.robotName} is speaking`} />}
        {snap.listening && <p className="cap-interim" role="status"><Icon name="mic" /> {snap.interim || 'Listening…'}</p>}
        {!snap.listening && lastUser && <p className="cap-user"><span className="sr-only">You said: </span>{lastUser.text}</p>}
        {showAsst && <div className="cap-reply"><Message m={showAsst} lastAssistant={!snap.busy} /></div>}
        {!snap.messages.length && !snap.listening && <p className="cap-hint">{micUnavailable ? `Type to talk to ${s.robotName}.` : `Press the microphone and talk to ${s.robotName} — or type.`}</p>}
      </div>
      <form className="type-bar" data-sent={sent} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <AttachImage />
        <label className="sr-only" htmlFor="composer">Message</label>
        <input id="composer" ref={input} value={text} maxLength={4000} autoComplete="off" placeholder={`Message ${s.robotName}`}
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
        {snow && <SnowCap />}
        {sent > 0 && <span className="send-flash" key={sent} aria-hidden />}
      </form>
      <p className="ai-note">{s.robotName} can make mistakes. Check important facts.</p>
      </div>
    </div>
  );
}
