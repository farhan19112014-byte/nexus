/**
 * The conversation's side of creating things: looks at each message before it goes to the AI and hands the ones about a
 * creation to src/create/chatCreate.ts, which (with the makers) downloads the first time it is needed.
 */
import { CREATION_NOUN, stillWorking, workingLabel, type ChatCreation, type ChatCreationKind } from '../../shared/chatCreation';
import { companion } from '../core/runtime';
import { asksForNew, creationKind, routeMessage, type Route } from './chatIntent';

let pending: { kind: ChatCreationKind; text: string; msgId: string } | null = null;
let loaded = false;
const load = () => import('./chatCreate').then((m) => { loaded = true; return m.chatCreate; });

interface Opening { c: ChatCreation; msgId: string; stopped: boolean }
let opening: Opening | null = null;

/** hands a decided step to the session; the user's words are added to the chat first */
function perform(words: string, r: Route, cur: ChatCreation | null) {
  const user = companion.localTurn(words);
  if (opening) {   // said while the tools are still downloading
    if (r.type !== 'cancel') { companion.localReply(stillWorking(opening.c.kind), user); return; }
    opening.stopped = true; companion.updateReply(opening.msgId, { text: 'Stopped.', creation: { ...opening.c, state: 'cancelled' } }); opening = null;
    companion.localReply('Stopped.', user); return;
  }
  // The first time, the tools have to download. The message goes up at once, so there is something to see and a "yes" or
  // "stop" said meanwhile is understood to be about it.
  let mine: Opening | null = null;
  if (r.type === 'new' && !loaded) {
    const c: ChatCreation = { ref: crypto.randomUUID(), kind: r.kind, state: 'working', request: r.text.slice(0, 2000) };
    mine = opening = { c, msgId: companion.localReply(workingLabel(c.kind), user, c), stopped: false };
  }
  const done = () => { if (mine && opening === mine) opening = null; };
  void load().then((s) => { done(); return mine?.stopped ? undefined : s.handle(r, user, cur, mine?.msgId); }).catch(() => {
    done(); if (mine?.stopped) return;
    const text = 'I could not load the tools for that. Check the connection and try again.';
    if (!mine || !companion.updateReply(mine.msgId, { text, creation: { ...mine.c, state: 'failed' } })) companion.localReply(text, user);
  });
}
/** true when the message was about something being made (nothing goes to the chat AI) */
export function interceptCreation(text: string): boolean {
  const snap = companion.getSnapshot(); if (snap.attachment) return false;   // a question about a picture is for the AI
  const said = snap.messages.filter((m) => m.role !== 'system'); const at = said.map((m) => !!m.creation).lastIndexOf(true);
  let cur = at < 0 ? null : said[at].creation!; let earlier = false;
  // "make the slides blue" after a poster was made: the slides made before it are meant
  const named = creationKind(text);
  if (named && cur && cur.kind !== named && !asksForNew(text, named)) { const before = said.map((m) => m.creation).filter((c) => c?.kind === named && c.state === 'ready').at(-1); if (before) { cur = before; earlier = true; } }
  const awaitingTopic = pending && said.at(-1)?.id === pending.msgId ? pending : null;
  const r = routeMessage(text, { current: cur, fresh: !earlier && at >= 0 && !said.slice(at + 1).some((m) => m.role === 'assistant' && m.meta?.provider !== 'on-device'),   // NEXUS's own notes ("still working on it") do not count as other talk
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
