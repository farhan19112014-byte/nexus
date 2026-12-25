/**
 * The conversation's side of creating things: looks at each message before it goes to the AI and hands the ones about a
 * creation to src/create/chatCreate.ts, which (with the makers) downloads the first time it is needed.
 */
import { CREATION_NOUN, type ChatCreation, type ChatCreationKind } from '../../shared/chatCreation';
import { companion } from '../core/runtime';
import { routeMessage, type Route } from './chatIntent';

let pending: { kind: ChatCreationKind; text: string; msgId: string } | null = null;
const load = () => import('./chatCreate').then((m) => m.chatCreate);

/** hands a decided step to the session; the user's words are added to the chat first */
function perform(words: string, r: Route, cur: ChatCreation | null) {
  const user = companion.localTurn(words);
  void load().then((s) => s.handle(r, user, cur)).catch(() => { companion.localReply('I could not load the tools for that. Check the connection and try again.', user); });
}
/** true when the message was about something being made (nothing goes to the chat AI) */
export function interceptCreation(text: string): boolean {
  const snap = companion.getSnapshot(); if (snap.attachment) return false;   // a question about a picture is for the AI
  const said = snap.messages.filter((m) => m.role !== 'system'); const at = said.map((m) => !!m.creation).lastIndexOf(true);
  const cur = at < 0 ? null : said[at].creation!;
  const awaitingTopic = pending && said.at(-1)?.id === pending.msgId ? pending : null;
  const r = routeMessage(text, { current: cur, fresh: at >= 0 && !said.slice(at + 1).some((m) => m.role === 'assistant' && m.meta?.provider !== 'on-device'),   // NEXUS's own notes ("still working on it") do not count as other talk
    awaitingTopic });
  if (!r) return false;
  pending = null;
  if (r.type === 'ask-topic') {
    const user = companion.localTurn(text); const q = `What should the ${CREATION_NOUN[r.kind]} be about?`;
    pending = { kind: r.kind, text: r.text, msgId: companion.localReply(q, user) }; companion.speakOnly(q);
  } else if (r.type === 'cancel' && awaitingTopic) companion.localReply('Okay.', companion.localTurn(text));
  else perform(text, r, cur);
  return true;
}
export const approveOutline = (c: ChatCreation) => perform('Yes, create it', { type: 'approve' }, c);
export const tryAgain = (c: ChatCreation) => perform(c.request, { type: 'new', kind: c.kind, text: c.request }, null);
