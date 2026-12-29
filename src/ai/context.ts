/**
 * Assets 44/51/86 — session conversation store and context-window builder.
 * Failed, cancelled and system messages are never sent back to the model.
 */
import { CREATION_NOUN, type ChatCreation } from '../../shared/chatCreation';
import type { BrainResponse, ChatMessage, ResponseMeta, Source } from '../../shared/schema';
import type { LearnOutcome } from '../skills/learning';
import { MODES, type ModeId } from '../../shared/modes';
import { modeAsked } from '../../shared/scientist';
import { CAMERA_TAG, IMAGE_TAG } from '../../shared/visionContext';
import type { SafetyNotice } from '../../shared/safety';

export type MsgStatus = 'sending' | 'streaming' | 'complete' | 'failed' | 'cancelled';
export interface UIMessage {
  id: string; role: 'user' | 'assistant' | 'system'; text: string; at: number; status: MsgStatus;
  error?: { message: string; code: string; retryable: boolean };
  sources?: Source[]; meta?: ResponseMeta; response?: BrainResponse; learn?: LearnOutcome; notes?: string[];
  stage?: 'researching' | 'thinking' | 'streaming';
  /** for the training/learning disclosure (Asset 80) */
  changes?: { scope: 'conversation' | 'memory' | 'skill_registry' | 'preference' | 'retrieval'; text: string }[];
  replyTo?: string;
  /** set on the on-device reply that created a reminder (so editing that turn cancels it) */
  reminderId?: string;
  /** the mode the message was sent / answered in (absent = default) */
  mode?: ModeId;
  /** an emergency / crisis notice for this exchange (deterministic check, confirmed by the server) */
  safety?: SafetyNotice;
  /** a user turn asked while Live Vision was on (a flag only — frames are never kept) */
  vision?: boolean;
  /** a user turn that carried an uploaded or pasted image (a flag only — the image is never kept) */
  image?: boolean;
  /** something being made in the conversation (a presentation, document…): the message shows it as a card */
  creation?: ChatCreation;
}

export const SESSION_LIMIT = 200;
let seq = 0;
export const msgId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

/**
 * `mode`: the mode of the request being built. Answers given in a different mode are labelled
 * "[answered in … mode]" so the model treats them as context, not as instructions for the current mode.
 */
export function buildContext(messages: UIMessage[], maxMessages: number, maxChars = 20000, mode?: ModeId): ChatMessage[] {
  // drop user turns whose reply FAILED (an error; the newest, pending user turn always stays): otherwise an unanswered
  // question is glued onto the next message and the model answers both. An interrupted turn stays — the next message
  // often builds on it ("tell me a story" → "actually, a short one").
  const unanswered = new Set(messages.filter((m) => m.role === 'assistant' && m.status === 'failed' && m.replyTo).map((m) => m.replyTo!));
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.id;
  const usable = messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && (m.status === 'complete' || (m.role === 'user' && m.status !== 'cancelled')) && m.text.trim()
    && !(m.role === 'user' && m.id !== lastUser && (unanswered.has(m.id) || modeAsked(m.text))));   // "legal mode" was a command to the app: it is no part of the next question
  // the contents of a creation go along once, with its newest message
  const newest = new Map<string, string>(); for (const m of usable) if (m.creation) newest.set(m.creation.ref, m.id);
  const out: ChatMessage[] = [];
  let chars = 0;
  for (let i = usable.length - 1; i >= 0 && out.length < maxMessages; i--) {
    const m = usable[i];
    const other = mode && m.role === 'assistant' && (m.mode ?? 'default') !== mode;
    const c = `${other ? `[answered in ${MODES[m.mode ?? 'default'].name} mode] ` : ''}${m.role === 'user' && m.vision ? CAMERA_TAG : ''}${m.role === 'user' && m.image ? IMAGE_TAG : ''}${m.text.slice(0, 5000)}${m.creation?.summary && m.id === newest.get(m.creation.ref) ? `\n[In the ${CREATION_NOUN[m.creation.kind]} NEXUS made here]\n${m.creation.summary}` : ''}`;
    if (chars + c.length > maxChars && out.length) break;
    out.unshift({ role: m.role as 'user' | 'assistant', content: c }); chars += c.length;
  }
  while (out.length && out[0].role !== 'user') out.shift();
  const merged: ChatMessage[] = [];
  for (const m of out) { const p = merged.at(-1); if (p && p.role === m.role) p.content = `${p.content}\n${m.content}`.slice(-5800); else merged.push({ ...m }); }
  return merged;
}
