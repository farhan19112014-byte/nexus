/** Assets 85/86 — conversation: history with status & timestamps, streaming, retry, cancel, sources, consent prompts, proposals, disclosures. */
import { stripShow } from '../../shared/showLines';
import { betterMode } from '../../shared/modeHint';
import { MODES } from '../../shared/modes';
import { fmtDay, type Freshness } from '../../shared/freshness';
import { Icon, type IconName } from './Icon';
import { ErrorBoundary } from './ErrorBoundary';
import { AttachImage, imageInputHandlers } from './AttachImage';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { companion, learner, memory, registry } from '../core/runtime';
import { fmtTime, useSnapshot, useStore } from './hooks';
import type { UIMessage } from '../ai/context';
import { Markdown } from './Markdown';
import { chats } from '../core/runtime';

/** what NEXUS is making in the chat; its code downloads with the first creation */
const ChatCreationCard = lazy(() => import('../create/ChatCreationCard'));

const SUGGEST = ['What can you do?', 'Make a 6-slide presentation about solar energy', 'Wave then nod', 'Invent a new greeting'];
const SCOPE_LABEL: Record<string, string> = { conversation: 'Conversation only', memory: 'Memory', skill_registry: 'Skill registry', preference: 'Preference', retrieval: 'Retrieval' };

function Proposal({ m }: { m: UIMessage }) {
  useStore(registry);
  const l = m.learn; if (!l?.skillId || !l.version) return null;
  const v = registry.getVersion(l.skillId, l.version);
  if (!v) return null;
  return (
    <div className={`card proposal st-${v.status}`}>
      <div><b>{(v.def as { name: string }).name}</b> <span className={`badge b-${v.status}`}>{v.status}</span> <span className="muted">{v.kind} · v{v.version}</span></div>
      {v.status === 'proposed' && (
        <div className="row">
          <button onClick={() => companion.previewSkill(l.skillId!, l.version)}><Icon name="eye" /> Preview</button>
          <button className="primary" onClick={() => void companion.approve(l.skillId!, l.version!)}>Approve</button>
          <button className="danger" onClick={() => void companion.reject(l.skillId!, l.version!)}>Reject</button>
        </div>
      )}
      {v.status === 'approved' && <button onClick={() => void companion.playSkill(l.skillId!)}><Icon name="play" /> Play</button>}
    </div>
  );
}

/** Helpful / Not helpful: recorded as an experience for the learning engine (only the rating and a short topic). */
function Feedback({ m }: { m: UIMessage }) {
  const [given, setGiven] = useState<boolean | null>(null);
  const q = companion.getSnapshot().messages.find((x) => x.id === m.replyTo)?.text ?? '';
  const give = (up: boolean) => { if (given !== null) return; setGiven(up); void learner.feedback(m.id, up, q); };
  if (given !== null) return <span className="fresh" role="status">thanks — noted as {given ? 'helpful' : 'not helpful'}</span>;
  return <span className="feedback-btns"><button className="link" onClick={() => give(true)} aria-label="Helpful" title="Helpful"><Icon name="thumbUp" /></button><button className="link" onClick={() => give(false)} aria-label="Not helpful" title="Not helpful"><Icon name="thumbDown" /></button></span>;
}

/** A time-sensitive answer: when and where it was checked live (server facts, not model text) — or that it was not. */
function FreshnessLine({ f }: { f: Freshness }) {
  if (!f.verified || !f.source) return <p className="fresh-line unverified" data-testid="freshness" role="note">Not verified live — this may be out of date.{f.note ? ` ${f.note}` : ''}</p>;
  const s = f.source;
  return (
    <p className="fresh-line verified" data-testid="freshness">
      Checked live on {fmtDay(f.checkedAt)} · Source: <a href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a> ({s.authority === 'official' ? 'official source' : s.authority === 'reference' ? 'reference source' : 'web source'}{s.updatedAt ? `, page updated ${fmtDay(s.updatedAt)}` : ''})
    </p>
  );
}

/** the all-rounder says who knows it better: the same question goes to that specialist */
function AskSpecialist({ m }: { m: UIMessage }) {
  const q = companion.getSnapshot().messages.find((x) => x.id === m.replyTo)?.text ?? ''; const to = betterMode(q, m.mode ?? 'default'); if (!to || memory.settings.mode !== 'default') return null;
  return <p className="ask-spec"><button type="button" data-testid="ask-specialist" onClick={() => { void companion.setMode(to).then((ok) => { if (ok) void companion.send(q); }); }}><Icon name={MODES[to].icon as IconName} size={16} /> {MODES[to].name} mode knows more about this. Ask there</button></p>;
}
export function Message({ m, lastUser, lastAssistant, onEdit }: { m: UIMessage; lastUser?: boolean; lastAssistant?: boolean; onEdit?: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(stripShow(m.text)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { companion.notifications.push('error', 'Copy failed — your browser blocked clipboard access.'); } };
  const [open, setOpen] = useState(false);
  useStore(memory);
  if (m.role === 'system') return <div className={`msg system${m.mode ? ' mode-switch-note' : ''}`}>{m.text}</div>;
  const r = m.response; const meta = m.meta;
  const sugg = memory.suggestions.filter((s) => m.changes?.some((c) => c.text.includes(s.text)));
  return (
    <article className={`msg ${m.role} ms-${m.status}`} aria-busy={m.status === 'streaming' || m.status === 'sending'}>
      {m.safety && <div className="safety-banner" role="alert" data-testid="safety-banner">{m.safety.notice}</div>}
      <div className="bubble">
        {m.role === 'assistant' && m.text ? <Markdown text={stripShow(m.text)} /> : m.text || (m.status === 'sending' ? <span className="typing" aria-label={m.stage === 'researching' ? 'Researching' : 'Waiting for the AI'}><i /><i /><i /> {m.stage === 'researching' ? 'researching…' : ''}</span> : m.status === 'cancelled' ? <em>cancelled before any reply</em> : '')}
        {m.status === 'streaming' && <span className="cursor" aria-hidden>▍</span>}
      </div>
      {m.status !== 'sending' && m.status !== 'streaming' && <div className="msg-meta">
        {m.status === 'cancelled' && <span className="warn-t">cancelled — not a complete answer</span>}
        {m.status === 'failed' && <span className="err">failed</span>}
        {r && r.uncertainty !== 'low' && <span className="warn-t">uncertainty: {r.uncertainty}</span>}
        <span className="msg-acts">
          {m.text && <button className="link" onClick={() => void copy()} aria-label="Copy message" title={copied ? 'Copied' : 'Copy'}><Icon name={copied ? 'check' : 'copy'} /></button>}
          {lastAssistant && m.replyTo && (m.status === 'complete' || m.status === 'cancelled') && meta?.provider !== 'on-device' && <button className="link" onClick={() => void companion.regenerate()} aria-label="Regenerate reply" title="Answer again" disabled={companion.getSnapshot().busy}><Icon name="retry" /></button>}
          {m.role === 'assistant' && m.text && (m.status === 'complete' || m.status === 'cancelled') && companion.tts.supported && <button className="link" onClick={() => companion.readAloud(m.text)} aria-label="Read this reply aloud" title="Read aloud"><Icon name="speaker" /></button>}
          {lastUser && onEdit && <button className="link" onClick={onEdit} aria-label="Edit your last message" title="Edit"><Icon name="pen" /></button>}
          {m.role === 'assistant' && m.status === 'complete' && meta?.isLLM && <Feedback m={m} />}
          <button className="link" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Details" title="Details"><Icon name="more" /></button>
        </span>
        <span className="msg-details" hidden={!open}>
          <time dateTime={new Date(m.at).toISOString()}>{fmtTime(m.at)}</time>
          {m.mode && m.mode !== 'default' && <span className={`mode-tag mt-${m.mode}`} title={`Sent in ${MODES[m.mode].name} mode`}>{MODES[m.mode].name}</span>}
          {m.role === 'assistant' && m.status === 'complete' && meta && (meta.provider === 'on-device'
            ? <span>{m.creation ? 'made with AI · check the facts' : 'handled on this device · no AI'}</span>
            : <span>{meta.isLLM ? `LLM · ${meta.model ?? meta.provider}` : meta.provider === 'local-demo' ? 'local demo brain' : 'demo brain (not an LLM)'}{meta.streamed ? ' · streamed' : ''}{meta.promptMode === 'compact' ? ' · compact prompt' : ''} · {(meta.latencyMs / 1000).toFixed(1)}s</span>)}
          {m.role === 'assistant' && m.status === 'complete' && meta?.provider !== 'on-device' && <span className="fresh">{m.sources?.length ? `Uses ${m.sources.length} source(s) retrieved ${fmtTime(Date.parse(m.sources[0].retrievedAt))}` : 'Model background knowledge (not live-verified)'}</span>}
        </span>
      </div>}
      {lastAssistant && m.role === 'assistant' && m.status === 'complete' && !m.creation && !m.safety && meta?.provider !== 'on-device' && <AskSpecialist m={m} />}
      {m.creation && <ErrorBoundary area="creation" compact><Suspense fallback={null}><ChatCreationCard m={m} /></Suspense></ErrorBoundary>}
      {m.error && (
        <div className="card error" role="alert">
          {m.error.message}
          {m.error.retryable && <button onClick={() => void companion.retry(m.id)}><Icon name="retry" /> Retry</button>}
          {m.error.code === 'offline' && <button onClick={() => void companion.answerWithOfflineDemo(m.id)} title="Scripted answer from this browser — not an AI">Answer with the offline demo (not an AI)</button>}
        </div>
      )}
      {m.sources && m.sources.length > 0 && (
        <details className="sources" open={m.status === 'complete'}>
          <summary>Sources ({m.sources.length}) — retrieved via {m.sources[0].provider}</summary>
          <ol>{m.sources.map((s) => <li key={s.id} className={r?.citations.includes(s.id) ? 'cited' : ''}><a href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a> <span className="muted">[{s.id}] · retrieved {new Date(s.retrievedAt).toLocaleString()}{s.publishedAt ? ` · published ${s.publishedAt.slice(0, 10)}` : ''}{r?.citations.includes(s.id) ? ' · cited' : ''}</span><p>{s.snippet.slice(0, 280)}{s.snippet.length > 280 ? '…' : ''}</p></li>)}</ol>
        </details>
      )}
      {m.role === 'assistant' && m.status === 'complete' && meta?.freshness && <FreshnessLine f={meta.freshness} />}
      {m.role === 'assistant' && m.status === 'complete' && meta?.notice && <p className="mode-scope" data-testid="mode-notice">{meta.notice}</p>}
      {r?.clarification && <div className="card clar"><Icon name="help" /> {r.clarification}</div>}
      {sugg.map((s) => (
        <div key={s.id} className="card consent" role="group" aria-label="Memory suggestion">
          <div>Remember this? <b>“{s.text}”</b> <span className="muted">({s.category}{s.reason ? ` — ${s.reason}` : ''})</span></div>
          <div className="row"><button className="primary" onClick={() => void companion.acceptSuggestion(s.id)}>Save to memory</button><button onClick={() => memory.dismissSuggestion(s.id)}>No thanks</button></div>
        </div>
      ))}
      {m.learn && <Proposal m={m} />}
      {open && (m.changes?.length || m.notes?.length) ? (
        <div className="disclosure">
          <b>What changed</b>
          <ul>
            {m.changes?.map((c, i) => <li key={i}><span className={`scope sc-${c.scope}`}>{SCOPE_LABEL[c.scope]}</span> {c.text}</li>)}
            {m.notes?.map((n, i) => <li key={`n${i}`} className="muted">• {n}</li>)}
            <li className="muted">The language model itself was not trained or changed.</li>
          </ul>
        </div>
      ) : null}
    </article>
  );
}

export default function ChatPanel({ inDrawer = false }: { inDrawer?: boolean } = {}) {
  const snap = useSnapshot(); useStore(memory);
  const [text, setText] = useState(''); const [more, setMore] = useState(false);
  const [editing, setEditing] = useState<string | null>(null); // id of the message being edited
  useStore(chats);
  const chatId = chats.currentId;
  useEffect(() => { setEditing(null); }, [chatId]); // switching chats ends edit mode
  const list = useRef<HTMLDivElement>(null); const input = useRef<HTMLTextAreaElement>(null);
  const last = snap.messages.at(-1);
  useEffect(() => { const el = list.current; if (!el) return; const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160; if (nearBottom) el.scrollTop = el.scrollHeight; }, [snap.messages.length, last?.text]);
  useEffect(() => { if (snap.draft !== null) { setText(snap.draft); companion.clearDraft(); input.current?.focus(); } }, [snap.draft]);
  const submit = () => { const t = text.trim(); if (!t && !snap.attachment) return; setText(''); if (editing) { const id = editing; setEditing(null); void companion.editLast(t, id).then((ok) => { if (!ok) void companion.send(t); }); } else void companion.send(t); };
  const lastUserId = [...snap.messages].reverse().find((m) => m.role === 'user')?.id;
  const lastAsstId = [...snap.messages].reverse().find((m) => m.role === 'assistant')?.id;
  const startEdit = () => { const u = snap.messages.find((m) => m.id === lastUserId); if (!u) return; setText(u.text); setEditing(u.id); requestAnimationFrame(() => input.current?.focus()); };
  const exportChat = () => {
    const c = chats.current; if (!c) { companion.notifications.push('info', 'Nothing to export yet — send a message first (and keep "save chats" on).', { react: false }); return; }
    const blob = new Blob([chats.toMarkdown(c, s.robotName)], { type: 'text/markdown' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${c.title.replace(/[^\w\- ]+/g, '').slice(0, 40).trim() || 'chat'}.md`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const s = memory.settings;
  const micLabel = !snap.capabilities.find((c) => c.id === 'stt') || snap.mic === 'unsupported' ? 'unsupported' : snap.mic;
  return (
    <div className="chat">
      <div className="messages" ref={list} role="log" aria-live="polite" aria-relevant="additions text">
        {!snap.messages.length && (
          <div className="empty">
            <p>Say hi to {s.robotName}, or try:</p>
            <div className="chips">{SUGGEST.map((x) => <button key={x} onClick={() => void companion.send(x)}>{x}</button>)}</div>
          </div>
        )}
        {snap.messages.map((m) => <Message key={m.id} m={m} lastUser={m.id === lastUserId && !snap.busy} lastAssistant={m.id === lastAsstId && !snap.busy} onEdit={startEdit} />)}
      </div>
      {snap.listening && <div className="interim" role="status"><Icon name="mic" /> {snap.interim || 'Listening…'} <button className="link" onClick={() => companion.cancelListening()}>cancel</button></div>}
      {editing && <div className="editing-bar small" role="status">Editing your last message — sending replaces it and the reply after it. <button className="link" onClick={() => { setEditing(null); setText(''); }}>cancel edit</button></div>}
      <div className="composer">
        <label className="sr-only" htmlFor={inDrawer ? 'composer-full' : 'composer'}>Message</label>
        <textarea id={inDrawer ? 'composer-full' : 'composer'} ref={input} value={text} rows={2} maxLength={4000} aria-label="Message"
          placeholder={snap.listening ? 'Listening…' : `Message ${s.robotName}`}
          onChange={(e) => { setText(e.target.value); companion.noteTyping(e.target.value.length > 0, e.target.value); }}
          onBlur={() => companion.noteTyping(false)} {...imageInputHandlers(() => undefined)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
        <div className="row wrap composer-row">
          <AttachImage />
          {snap.listening
            ? <button className="danger" onClick={() => companion.stopListening()} aria-pressed aria-label="Stop listening" title="Stop listening"><Icon name="stop" /></button>
            : <button onClick={() => companion.startListening()} disabled={micLabel === 'unsupported'} aria-label="Speak" title={micLabel === 'denied' ? 'Microphone blocked — allow it in site settings' : 'Speak (asks for microphone permission the first time)'}><Icon name="mic" /></button>}
          <button onClick={() => setMore(!more)} aria-expanded={more} aria-label="More options" title="More options"><Icon name="more" /></button>
          {snap.speaking && <button onClick={() => companion.stopSpeaking()} aria-label="Stop speaking" title="Stop speaking"><Icon name="mute" /></button>}
          {micLabel === 'denied' && <span className="mic mic-denied">microphone blocked</span>}
          <span className="spacer" />
          {snap.busy ? <button onClick={() => companion.cancel()}><Icon name="stop" /> Stop</button> : null}
          <button className="primary" onClick={submit} disabled={!text.trim() && !snap.attachment}>Send</button>
        </div>
        {more && <div className="composer-more small">
          <div className="row wrap" role="toolbar" aria-label="Quick actions">
            <button onClick={() => { setText('Remind me in 10 minutes to '); requestAnimationFrame(() => { const el = input.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }); }} title="Reminders are handled on this device"><Icon name="alarm" /> Reminder</button>
            <button onClick={() => { setText('Set a timer for 5 minutes'); requestAnimationFrame(() => input.current?.focus()); }}><Icon name="timer" /> Timer</button>
            <button onClick={exportChat} title="Download this chat as a Markdown file"><Icon name="download" /> Export</button>
          </div>
          <label className="toggle"><input type="checkbox" checked={s.voiceOutput} disabled={!companion.tts.supported} onChange={(e) => void memory.updateSettings({ voiceOutput: e.target.checked }).then(() => companion.applySettings())} /> Spoken replies{companion.tts.supported ? '' : ' (unsupported)'}</label>
          <label className="toggle" title={snap.caps?.research.configured ? 'Retrieve live sources for each message' : snap.caps?.research.note}><input type="checkbox" checked={s.research} onChange={(e) => void memory.updateSettings({ research: e.target.checked })} /> Research{snap.caps?.research.configured ? ` (${snap.caps.research.provider})` : ' (not configured)'}</label>
          <label className="toggle"><input type="checkbox" checked={s.reviewTranscript} onChange={(e) => void memory.updateSettings({ reviewTranscript: e.target.checked })} /> Review voice text before sending</label>
        </div>}
        <p className="ai-note">{s.robotName} can make mistakes. Check important facts.</p>
      </div>
    </div>
  );
}
