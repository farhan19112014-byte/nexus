/**
 * Creating things inside the conversation. The makers of the Creation Studio do the work; this session drives them from
 * chat messages and keeps the message that shows each creation up to date:
 *   presentation / document:  request → finished file → changes by chatting
 *                             ("outline first" shows the outline and waits for a yes)
 *   spreadsheet / design / video plan:  request → finished file → changes by chatting
 * Presentations are given as PDF. Everything is also kept in Create → My files.
 */
import { convertSlide, exportIssues, newId, OutlineSchema, DeckBriefSchema, parseDeckCommand, slideRef, slideTexts, type DeckBrief, type Layout, type Outline } from '../../shared/deck';
import { blocksToMd, defaultStyle, mdToBlocks, type DocDraft, DocBriefSchema, DocPlanSchema, parseDocCommand, type DocBrief, type DocPlan } from '../../shared/docDraft';
import { LookSchema, lookForTopic, nextLook, parseLook } from '../../shared/look';
import { formatFromText, secondsFromText, viewFromText } from '../../shared/media';
import { CREATION_NOUN, stillWorking, workingLabel, type ChatCreation, type ChatCreationKind } from '../../shared/chatCreation';
import { companion } from '../core/runtime';
import { deckCtl } from './deckController';
import { docCtl, type DocData } from './docController';
import { sheetCtl, type SheetData } from './sheetController';
import { designCtl, type DesignData } from './designController';
import { mediaCtl, type MediaData } from './mediaController';
import { creations } from './store';
import { UNDO, usesConversation, wantsOutline, type Route } from './chatIntent';
import { asksForDesign } from '../../shared/free';
import { nextStyle } from '../../shared/deckStyle';

export type ChatFormat = 'pdf' | 'pptx' | 'docx' | 'xlsx' | 'csv' | 'png' | 'svg';
export const CONTROLLERS = { deck: deckCtl, document: docCtl, sheet: sheetCtl, design: designCtl, media: mediaCtl } as const;
export const DEFAULT_FORMAT: Record<ChatCreationKind, ChatFormat> = { deck: 'pdf', document: 'pdf', sheet: 'xlsx', design: 'png', media: 'pdf' };
const PART: Partial<Record<ChatCreationKind, string>> = { deck: 'slide', document: 'section', media: 'scene' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) => cap(s.trim().replace(/^["“']|["”'.!]+$/g, '').trim());

/* ------------------------------------------------------------------ outlines (pure, tested) */
/** charts and pictures need figures or files only the user has: without them those slides become points, so the PDF is never blocked */
export function outlineForChat(o: Outline, hasFigures: boolean): Outline {
  return { ...o, slides: o.slides.map((s) => (s.layout === 'image' || (s.layout === 'chart' && !hasFigures) ? { ...s, layout: 'bullets' as Layout } : s)) };
}
/** the figures a request really gives (its slide count or length is not one) */
export const hasFigures = (text: string) => (text.replace(/\b\d+[- ]?(?:slides?|pages?|minutes?|mins?|seconds?|secs?)\b/gi, '').match(/\d[\d,.]*/g) ?? []).filter((x) => !/^(19|20)\d\d$/.test(x)).length >= 2;
/** the slide count in a request, kept to what NEXUS can make (3–30) */
export function slideCount(text: string): { n: number | null; asked: number | null } {
  const m = /\b(\d{1,3})[- ]?(?:slides?|pages?)\b/i.exec(text); if (!m) return { n: null, asked: null };
  const asked = Number(m[1]); return { n: Math.min(30, Math.max(3, asked)), asked };
}
interface Item { title: string }
/** changes to an outline that need no AI: remove, move, rename or add a line. Null = it has to be planned again. */
export function editList<T extends Item>(items: T[], text: string, part: string, make: (title: string) => T, limits: { min: number; max: number }): { items: T[]; say: string } | { error: string } | null {
  const t = text.trim(); const low = t.toLowerCase(); const n = items.length;
  const nums = [...low.matchAll(new RegExp(`\\b${part}s?\\s+((?:\\d{1,2})(?:\\s*(?:,|and|&)\\s*\\d{1,2})*)`, 'g'))].flatMap((m) => m[1].match(/\d+/g)!.map(Number));
  const last = new RegExp(`\\blast ${part}\\b`).test(low); if (last && !nums.length) nums.push(n);
  const bad = nums.find((x) => x < 1 || x > n); if (bad !== undefined) return { error: `There are only ${n} ${part}s, so I can't find ${part} ${bad}.` };
  if (nums.length && /\b(?:remove|delete|drop|cut|skip)\b/.test(low)) {
    const gone = new Set(nums.map((x) => x - 1)); if (n - gone.size < limits.min) return { error: `It needs at least ${limits.min} ${part}s.` };
    return { items: items.filter((_, i) => !gone.has(i)), say: `Removed ${part}${gone.size > 1 ? 's' : ''} ${[...gone].map((x) => x + 1).join(' and ')}.` };
  }
  const mv = new RegExp(`\\bmove ${part} (\\d{1,2}) (?:to|before|after) (?:position |${part} )?(\\d{1,2})\\b`).exec(low);
  if (mv) {
    const from = Number(mv[1]) - 1, to = Math.min(n, Math.max(1, Number(mv[2]))) - 1; const s = items.slice(); const [x] = s.splice(from, 1); s.splice(to, 0, x);
    return { items: s, say: `Moved “${x.title}” to position ${to + 1}.` };
  }
  const ren = new RegExp(`\\b(?:rename|change|make|set|replace)\\s+(?:${part}\\s+\\d{1,2}|the last ${part})\\s+(?:to(?: be)?|about|into|with|as)\\s+(?:be\\s+)?(?:about\\s+)?(.{2,120})$`, 'i').exec(t);
  if (ren && nums.length === 1) return { items: items.map((x, i) => (i === nums[0] - 1 ? { ...make(clean(ren[1])) } : x)), say: `${cap(part)} ${nums[0]} is now “${clean(ren[1])}”.` };
  const add = new RegExp(`\\b(?:add|insert|include)\\s+(?:an?|one|one more|another)\\s+(?:new\\s+)?${part}\\s+(?:about|on|for|called|titled)\\s+(.{2,140})$`, 'i').exec(t);
  if (add) {
    if (n >= limits.max) return { error: `It can have at most ${limits.max} ${part}s.` };
    const where = new RegExp(`\\s+(after|before|at the (?:end|start|beginning))(?:\\s+${part})?(?:\\s+(\\d{1,2}))?\\s*$`, 'i').exec(add[1]); const title = clean(where ? add[1].slice(0, where.index) : add[1]);
    const w = where?.[1].toLowerCase() ?? ''; const k = Number(where?.[2] ?? 0);
    const at = w === 'after' && k ? k : w === 'before' && k ? k - 1 : /start|beginning/.test(w) ? 0 : /end/.test(w) ? n : Math.max(1, n - 1);   // by default before the closing one
    return { items: [...items.slice(0, at), make(title), ...items.slice(at)], say: `Added “${title}” as ${part} ${at + 1}.` };
  }
  return null;
}
/** the request with the current outline and the wanted change, for planning again (the server takes 2000 characters) */
export function replanPrompt(request: string, titles: string[], change: string): string {
  const head = `${request.slice(0, 700)}\n\nThe current outline is:\n`, tail = `\n\nChange that outline like this, and keep the rest: ${change.slice(0, 400)}`;
  const room = 1990 - head.length - tail.length; const each = Math.max(12, Math.floor(room / Math.max(1, titles.length)) - 5);
  return `${head}${titles.map((x, i) => `${i + 1}. ${x.slice(0, each)}`).join('\n').slice(0, room)}${tail}`;
}
/** the file a message asks for; a presentation is a PDF unless PowerPoint is named */
export function formatIn(text: string, kind: ChatCreationKind): ChatFormat | null {
  const t = text.toLowerCase(); if (!/\b(download|export|save|(?:give|send) me)\b/.test(t) && !/\b(?:make|turn|convert|change)\b.*\b(?:it|this|that)\b.*\b(?:pdf|word|excel|power ?point|png|csv)\b/.test(t)) return null;
  const f: ChatFormat = /\b(power ?point|pptx?)\b/.test(t) ? 'pptx' : /\b(word|docx?)\b/.test(t) ? 'docx' : /\bcsv\b/.test(t) ? 'csv' : /\b(excel|xlsx)\b/.test(t) ? 'xlsx' : /\bsvg\b/.test(t) ? 'svg' : /\bpng\b/.test(t) ? 'png' : /\bpdf\b/.test(t) ? 'pdf' : DEFAULT_FORMAT[kind];
  return f;
}
const FORMATS: Record<ChatCreationKind, ChatFormat[]> = { deck: ['pdf', 'pptx'], document: ['pdf', 'docx'], sheet: ['xlsx', 'pdf', 'csv'], design: ['png', 'pdf', 'svg'], media: ['pdf', 'docx', 'pptx', 'xlsx'] };

/** "make the background green and the title bigger": the look, and what is left to do; null when it is not both */
export function splitLook(text: string): { look: string; rest: string } | null {
  if (parseLook(text)) return null;
  const parts = text.split(/\s*(?:,|;|\band then\b|\band also\b|\band\b|\bthen\b|\balso\b)\s*/i).filter(Boolean); if (parts.length < 2 || parts.length > 5) return null;
  const isLook = parts.map((x) => { const l = parseLook(x); return !!l && !l.shuffle; });
  const rest = parts.filter((_, i) => !isLook[i]); if (!isLook.includes(true) || !rest.length || rest.some((x) => x.trim().split(/\s+/).length < 2)) return null;
  const say = rest.join(' and '); return { look: parts.filter((_, i) => isLook[i]).join(' and '), rest: /^(?:make|change|rewrite|add|remove|delete|move|put|place|set|use|cent(?:er|re)|align|shorten|replace|turn|give|increase|reduce|translate|resize|draw|enlarge|shrink|update|rename)\b/i.test(say) ? say : `make ${say}` };
}
/** an answer (light Markdown) → a document with the same words */
export function answerToDraft(text: string, asked: string): DocDraft {
  const plain = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1').replace(/`([^`\n]+)`/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)').replace(/^```.*$/gm, '');
  const first = /^#{1,3}\s+(.+)$/m.exec(plain); const title = clean((first && plain.trimStart().startsWith('#') ? first[1] : asked.replace(/^(?:hey |ok )?nexus[, ]*/i, '').replace(/^(?:please |can you |could you )*(?:tell me|explain|describe|teach me|talk|write)(?: to me)?(?: something| more| all)?(?: about)?\s+(?=\S)/i, '').replace(/\?+$/, '').replace(/[\s,]+(?:simply|briefly|clearly|quickly|please|in (?:short|brief|detail|simple (?:words|terms|language)|a simple way|easy words)|for (?:kids|beginners|a child)|to me|step by step)(?:[\s,]+please)?$/i, '')) || 'Answer from NEXUS').slice(0, 120) || 'Answer from NEXUS';
  const body = first && plain.trimStart().startsWith('#') ? plain.replace(first[0], '') : plain; const sections: DocDraft['sections'] = [];
  for (const part of body.split(/^(?=#{1,2}\s)/m)) { const h = /^#{1,2}\s+(.+)\n?/.exec(part); const blocks = mdToBlocks(h ? part.slice(h[0].length) : part).slice(0, 80); if (h || blocks.length) sections.push({ id: newId(), heading: h ? h[1].trim().slice(0, 200) : '', blocks, pageBreak: false }); }
  return { id: newId(), title, subtitle: '', project: '', style: defaultStyle('general'), sections: sections.slice(0, 30) };
}

/* ------------------------------------------------------------------ the session */
interface Job { ref: string; kind: ChatCreationKind; msgId: string; stopped: boolean; done: Promise<void> }
class ChatCreate {
  version = 0;
  job: Job | null = null;
  private outlineOf: string | null = null;
  private subs = new Set<() => void>();
  subscribe(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private bump() { this.version++; this.subs.forEach((f) => f()); }

  private reply(text: string, user: string | undefined, c?: ChatCreation) { return companion.localReply(text, user, c); }
  private speak(text: string) { companion.speakOnly(text.replace(/[*“”]/g, '')); }

  async handle(r: Route, user: string | undefined, cur: ChatCreation | null, msgId?: string): Promise<void> {
    if (r.type === 'cancel') { this.cancel(cur, user); return; }
    // something that was stopped still has a request on its way; the next one waits for it
    if (this.job?.stopped) await this.job.done;
    if (this.job) { this.reply(stillWorking(this.job.kind), user); return; }
    if (r.type === 'new') return this.create(r.kind, r.text, user, msgId);
    if (r.type === 'answer-pdf') return this.answerPdf(user);
    if (!cur) return;
    if (r.type === 'decline') { this.reply('No problem — what should I change?', user, cur); return; }
    if (r.type === 'approve') return cur.state === 'working' && !cur.plan ? this.create(cur.kind, cur.request, user) : this.approve(cur, user);   // interrupted while planning (a reload): plan again
    if (r.type === 'change') return cur.state === 'outline' ? this.changeOutline(cur, r.text, user) : this.change(cur, r.text, user);
  }

  stop() {
    const j = this.job; if (!j || j.stopped) return;
    j.stopped = true; const c = CONTROLLERS[j.kind]; if ('cancel' in c) c.cancel(); this.bump();
    companion.updateReply(j.msgId, { text: 'Stopping…' });
  }
  private cancel(cur: ChatCreation | null, user?: string) {
    if (this.job) { this.stop(); return; }
    if (cur?.state === 'outline') { this.reply('Okay, I dropped that outline.', user, { ...cur, state: 'cancelled', plan: undefined }); return; }
    this.reply('Okay.', user);
  }

  /** one piece of work, shown on one message. `work` returns the finished text and creation. */
  private async run(label: string, c: ChatCreation, user: string | undefined, work: () => Promise<{ text: string; creation: ChatCreation }>, back: ChatCreation, onMsg?: string) {
    const msgId = onMsg && companion.updateReply(onMsg, { text: label, creation: { ...c, state: 'working' } }) ? onMsg : this.reply(label, user, { ...c, state: 'working' });
    let finish!: () => void; const job: Job = { ref: c.ref, kind: c.kind, msgId, stopped: false, done: new Promise((r) => { finish = r; }) };
    this.job = job; this.bump();
    const ctl = CONTROLLERS[c.kind]; const announce = ctl.onAnnounce; ctl.onAnnounce = null;   // the chat says it, not the studio page
    ctl.clearStatus();
    const end = companion.beginActivity('building', CREATION_NOUN[c.kind]);
    let out: { text: string; creation: ChatCreation }; let ok = false;
    try {
      out = await work(); ok = !job.stopped;
      if (job.stopped) out = { text: back.state === 'ready' ? 'Stopped.' : back.state === 'outline' ? 'Stopped. The outline is still here — say **yes** when you want it.' : 'Stopped.', creation: back.state === 'failed' ? { ...back, state: 'cancelled' } : back };
    } catch (e) {
      out = job.stopped ? { text: 'Stopped.', creation: back.state === 'failed' ? { ...back, state: 'cancelled' } : back }
        : { text: `I couldn't do that: ${(e as Error).message}${back.state === 'ready' ? ` Your ${CREATION_NOUN[c.kind]} is unchanged.` : back.state === 'outline' ? ' The outline is still here — say **yes** to try again.' : ''}`, creation: back };
    } finally { ctl.onAnnounce = announce; this.job = null; finish(); }
    end(ok ? 'done' : job.stopped ? 'cancelled' : 'failed');
    // when something was said meanwhile, the result comes as a new message so it is not left behind further up
    const all = companion.getSnapshot().messages; const here = all.some((m) => m.id === msgId); const buried = here && all.at(-1)?.id !== msgId;
    if (buried) { companion.updateReply(msgId, { text: job.stopped ? 'Stopped.' : 'Done, see below.', creation: { ...out.creation, plan: undefined, brief: undefined, summary: undefined } }); this.reply(out.text, user, out.creation); }
    const shown = buried || companion.updateReply(msgId, { text: out.text, creation: out.creation });
    if (!shown) { if (ok && out.creation.state === 'ready') companion.notifications.push('info', `Your ${CREATION_NOUN[c.kind]} is ready. It's in Create → My files.`, { react: false }); }
    else if (!job.stopped) this.speak(out.text);
    this.bump();
  }
  /** a maker reports problems in its state, not by throwing */
  private check(kind: ChatCreationKind) { const e = CONTROLLERS[kind].s.error; if (e) throw new Error(e); }

  /* -------------------------------------------------------------- start */
  private async create(kind: ChatCreationKind, text: string, user?: string, msgId?: string) {
    const c: ChatCreation = { ref: newId(), kind, state: 'working', request: text.slice(0, 2000) };
    const source = usesConversation(text) ? this.conversation(user) : '';
    const sourceName = source ? 'this conversation' : '';
    const label = workingLabel(kind);
    const back: ChatCreation = { ...c, state: 'failed' };   // what is left if it is stopped or fails: nothing yet, later the outline
    await this.run(label, c, user, async () => {
      if (kind === 'deck') {
        const { n, asked } = slideCount(text);
        deckCtl.reset(); deckCtl.setBrief({ prompt: c.request, slides: n ?? 10, source, sourceName });
        await deckCtl.makeOutline(false); this.check(kind);
        const limited = asked !== null && asked !== n ? ` (I can make 3 to 30 slides, so I planned ${n}.)` : '';
        return this.goOn(c, this.outlineReady(c, limited), back, limited);
      }
      if (kind === 'document') { docCtl.reset(); docCtl.briefFrom(c.request); docCtl.setBrief({ source, sourceName }); await docCtl.makePlan(false); this.check(kind); return this.goOn(c, this.outlineReady(c), back); }
      if (kind === 'sheet') { sheetCtl.reset(); await sheetCtl.command(c.request); }
      else if (kind === 'design') { designCtl.reset(); await designCtl.command(c.request); }
      else {
        const t = c.request; mediaCtl.setMode('video'); mediaCtl.resetVideo();
        mediaCtl.setBrief({ prompt: t, view: viewFromText(t), format: formatFromText(t), targetSeconds: secondsFromText(t) ?? (/\b(short|reel)\b/i.test(t) ? 45 : 120), source, sourceName });
        await mediaCtl.makePlan();
      }
      this.check(kind); return this.ready(c, CONTROLLERS[kind].s.note ?? 'Done.');
    }, back, msgId);
  }
  /** from the outline straight on to the finished thing, unless the outline itself was asked for */
  private async goOn(c: ChatCreation, planned: { text: string; creation: ChatCreation }, back: ChatCreation, extra = '') {
    if (wantsOutline(c.request) || this.job?.stopped) return planned;
    Object.assign(back, planned.creation);
    if (this.job) companion.updateReply(this.job.msgId, { creation: { ...planned.creation, state: 'working' } });
    return this.write(planned.creation, extra);
  }
  /** the last answer exactly as it was written, as a document that can be downloaded and styled */
  private async answerPdf(user?: string) {
    const m = companion.getSnapshot().messages; const end = m.findIndex((x) => x.id === user); const before = m.slice(0, end < 0 ? undefined : end);
    const i = before.map((x) => x.role === 'assistant' && x.status === 'complete' && !x.creation && x.text.trim().length > 1 && x.meta?.provider !== 'on-device').lastIndexOf(true);
    if (i < 0) { this.reply('There is no answer to save yet. Ask me something first, or say what the PDF should be about.', user); return; }
    const asked = before.slice(0, i).reverse().find((x) => x.role === 'user')?.text ?? ''; const draft = answerToDraft(before[i].text, asked);
    const c: ChatCreation = { ref: newId(), kind: 'document', state: 'working', request: (asked || draft.title).slice(0, 2000) };
    await this.run('Making the PDF…', c, user, async () => {
      docCtl.reset(); docCtl.briefFrom(asked || draft.title); docCtl.load(draft.id, { doc: draft, brief: docCtl.s.brief.prompt.trim().length >= 3 ? docCtl.s.brief : undefined }); this.check('document'); await docCtl.save();
      return this.ready(c, 'Here is that answer as a PDF, word for word.');
    }, { ...c, state: 'failed' });
  }
  /** the recent conversation as source material ("a presentation about this") */
  private conversation(before?: string): string {
    const m = companion.getSnapshot().messages; const end = m.findIndex((x) => x.id === before);
    return m.slice(0, end < 0 ? undefined : end).filter((x) => x.role !== 'system' && x.status === 'complete' && x.text.trim() && !x.creation).slice(-12)
      .map((x) => `${x.role === 'user' ? 'User' : 'NEXUS'}: ${x.text}`).join('\n\n').slice(-12_000);
  }

  /* -------------------------------------------------------------- outlines */
  private outlineReady(c: ChatCreation, extra = '', lead = ''): { text: string; creation: ChatCreation } {
    this.outlineOf = c.ref;
    const deck = c.kind === 'deck';
    if (deck) deckCtl.editOutline((o) => outlineForChat(o, hasFigures(c.request) || !!deckCtl.s.brief.source));
    const plan = deck ? deckCtl.s.outline! : docCtl.s.plan!; const brief = deck ? deckCtl.s.brief : docCtl.s.brief;
    const titles = deck ? (plan as Outline).slides.map((s) => s.title) : (plan as DocPlan).sections.map((s, i) => s.heading || `Part ${i + 1}`);
    const what = deck ? `${titles.length} slides` : `${titles.length} section${titles.length === 1 ? '' : 's'}`;
    return {
      text: `${lead ? `${lead} The outline now has ${what}` : `Here's the outline for “${plan.title}” — ${what}`}.${extra} Say **yes** and I'll make the PDF, or tell me what to change.`,
      creation: { ...c, state: 'outline', plan, brief, summary: `“${plan.title}” — outline only, not written yet\n${titles.map((x, i) => `${i + 1}. ${x}`).join('\n')}`.slice(0, 3000) },
    };
  }
  /** makes sure the outline shown in the message is the one the maker holds (after a reload, or if the studio page changed it) */
  private openOutline(c: ChatCreation) {
    if (c.kind === 'deck') {
      if (this.outlineOf === c.ref && deckCtl.s.outline && deckCtl.s.phase === 'outline') return;
      const o = OutlineSchema.safeParse(c.plan), b = DeckBriefSchema.safeParse(c.brief); if (!o.success || !b.success) throw new Error('That outline is no longer here. Ask me for the presentation again.');
      deckCtl.openOutline(b.data as DeckBrief, o.data);
    } else {
      if (this.outlineOf === c.ref && docCtl.s.plan && docCtl.s.phase === 'plan') return;
      const o = DocPlanSchema.safeParse(c.plan), b = DocBriefSchema.safeParse(c.brief); if (!o.success || !b.success) throw new Error('That outline is no longer here. Ask me for the document again.');
      docCtl.openPlan(b.data as DocBrief, o.data);
    }
    this.outlineOf = c.ref;
  }
  async approve(c: ChatCreation, user?: string) {
    if (this.job) return;
    await this.run(c.kind === 'deck' ? 'Writing the slides…' : 'Writing the document…', c, user, () => this.write(c), { ...c, state: 'outline' });
  }
  private async write(c: ChatCreation, extra = '') {
    this.openOutline(c);
    if (c.kind === 'document') { await docCtl.write(); this.check('document'); return this.ready(c, docCtl.s.note ?? 'Your document is ready.'); }
    deckCtl.nextLook = LookSchema.safeParse(c.look).data ?? null;
    await deckCtl.makeSlides(); this.check('deck');
    const fixed = await this.fillBlocked();
    const d = deckCtl.s.deck; if (!d) throw new Error('The slides were not written.');
    return this.ready(c, `Your ${d.slides.length}-slide presentation “${d.title}” is ready as a PDF.${extra}${fixed ? ` ${fixed} needed figures you haven't given me, so I used points instead of a chart.` : ''} Pick another style below, or tell me anything you want changed.`);
  }
  /** slides that still wait for data or a picture would block the PDF: they become points */
  private async fillBlocked(): Promise<string> {
    const d = deckCtl.s.deck; if (!d) return '';
    const at = d.slides.map((s, i) => (exportIssues({ ...d, slides: [s] }).length ? i : -1)).filter((i) => i >= 0);
    for (const i of at) {
      const s = d.slides[i]; const texts = slideTexts(s).slice(1).filter((x) => x.length > 12);
      if (texts.length < 2 && at.length <= 3) await deckCtl.regenerate(i, 'Use clear bullet points without any figures.', 'bullets');
      const now = deckCtl.s.deck?.slides[i]; if (now && exportIssues({ ...d, slides: [now] }).length) deckCtl.updateSlide(i, { ...convertSlide(now, 'bullets'), ...(texts.length ? { bullets: texts.slice(0, 8).map((x) => x.slice(0, 160)) } : {}) } as typeof now);
    }
    deckCtl.clearStatus(); await deckCtl.save();
    return at.length ? `Slide${at.length > 1 ? 's' : ''} ${at.map((i) => i + 1).join(' and ')}` : '';
  }
  private async changeOutline(c: ChatCreation, text: string, user?: string) {
    const deck = c.kind === 'deck';
    const lk = deck ? parseLook(text) : null;
    if (lk) {
      // colours and fonts are kept for the slides; the outline stays as it is
      const now = LookSchema.safeParse(c.look).data ?? {}; const n = lk.shuffle && !lk.nextStyle ? nextLook((now.cover ?? lookForTopic(c.request).cover)!) : null;
      const say = `${n ? `Okay, I'll use the ${n.name} colours.` : `Got it: ${lk.say.charAt(0).toLowerCase()}${lk.say.slice(1)}`} You'll see it once the slides are made. Say **yes** when the outline is right.`;
      this.reply(say, user, { ...c, look: { ...now, ...(n?.look ?? lk.look), ...(lk.nextStyle ? { style: nextStyle(now.style ?? '3d') } : {}) } }); this.speak(say); return;
    }
    await this.run('Changing the outline…', c, user, async () => {
      this.openOutline(c);
      if (deck) {
        const o = deckCtl.s.outline!;
        const e = editList(o.slides, text, 'slide', (title) => ({ title: title.slice(0, 140), layout: 'bullets' as Layout, intent: title.slice(0, 240) }), { min: 2, max: 30 });
        if (e && 'error' in e) throw new Error(e.error);
        if (e) { deckCtl.editOutline((x) => ({ ...x, slides: e.items })); return this.outlineReady(c, '', e.say); }
        const { n } = slideCount(text); const count = n && !/\badd\b/i.test(text) ? n : o.slides.length + (/\badd\b/i.test(text) ? Math.min(30 - o.slides.length, slideCount(text).asked ?? 1) : 0);
        const before = deckCtl.s.brief;
        deckCtl.setBrief({ prompt: replanPrompt(c.request, o.slides.map((s) => s.title), text), slides: Math.max(3, count) });
        await deckCtl.makeOutline(false); const err = deckCtl.s.error;
        // the slides are written from what the user asked for, with the change
        deckCtl.setBrief({ ...before, slides: deckCtl.s.outline!.slides.length, prompt: err ? before.prompt : `${before.prompt.slice(0, 1500)}\n${text.slice(0, 400)}` });
        if (err) throw new Error(err);
      } else {
        const p = docCtl.s.plan!;
        const e = editList(p.sections.map((s) => ({ ...s, title: s.heading })), text, 'section', (title) => ({ title, heading: title.slice(0, 200), intent: title.slice(0, 300) }), { min: 1, max: 20 });
        if (e && 'error' in e) throw new Error(e.error);
        if (e) { docCtl.editPlan((x) => ({ ...x, sections: e.items.map(({ heading, intent }) => ({ heading, intent })) })); return this.outlineReady(c, '', e.say); }
        const before = docCtl.s.brief;
        const length = /\b(longer|more detail(ed)?|in[- ]depth)\b/i.test(text) ? 'long' as const : /\b(shorter|brief|simpler)\b/i.test(text) ? 'short' as const : before.length;
        docCtl.setBrief({ prompt: replanPrompt(c.request, p.sections.map((s) => s.heading), text), length });
        await docCtl.makePlan(false); const err = docCtl.s.error;
        docCtl.setBrief({ ...before, length: err ? before.length : length, prompt: err ? before.prompt : `${before.prompt.slice(0, 1500)}\n${text.slice(0, 400)}` });
        if (err) throw new Error(err);
      }
      return this.outlineReady(c, '', 'Done.');
    }, { ...c, state: 'outline' });
  }

  /* -------------------------------------------------------------- finished things */
  /** the finished creation of a message, opened in its maker (from My files when something else is open there) */
  async open(c: ChatCreation) {
    const gone = () => new Error(`That ${CREATION_NOUN[c.kind]} is no longer saved in this browser. Ask me to make it again.`);
    if (!c.id) throw gone();
    const ctl = CONTROLLERS[c.kind]; if (ctl.s.artifactId === c.id) return;
    const saved = await creations.get(c.id); if (!saved) throw gone();
    this.put(c, saved.data);
  }
  /** earlier versions of each creation in this visit, for “undo” */
  private past = new Map<string, unknown[]>();
  private data(kind: ChatCreationKind): unknown { return kind === 'deck' ? { deck: deckCtl.s.deck, brief: deckCtl.s.brief } : kind === 'document' ? { doc: docCtl.s.doc, brief: docCtl.s.brief } : kind === 'sheet' ? { book: sheetCtl.s.book, brief: sheetCtl.s.brief } : kind === 'design' ? { design: designCtl.s.design, brief: designCtl.s.brief } : { type: 'plan', plan: mediaCtl.s.plan, brief: mediaCtl.s.brief }; }
  private put(c: ChatCreation, d: unknown) {
    const id = c.id!; if (c.kind === 'deck') deckCtl.load(id, d as Parameters<typeof deckCtl.load>[1]); else if (c.kind === 'document') docCtl.load(id, d as DocData); else if (c.kind === 'sheet') sheetCtl.load(id, d as SheetData); else if (c.kind === 'design') designCtl.load(id, d as DesignData); else mediaCtl.load(id, d as MediaData);
    this.check(c.kind);
  }
  private ready(c: ChatCreation, text: string): { text: string; creation: ChatCreation } {
    return { text, creation: { ref: c.ref, kind: c.kind, request: c.request, state: 'ready', id: CONTROLLERS[c.kind].s.artifactId ?? undefined, summary: this.summary(c.kind) } };
  }
  private summary(kind: ChatCreationKind): string {
    const out: string[] = [];
    if (kind === 'deck') { const d = deckCtl.s.deck; if (d) { out.push(`“${d.title}”`); d.slides.forEach((s, i) => out.push(`Slide ${i + 1}: ${slideTexts(s).join('; ')}`.slice(0, Math.max(80, Math.floor(2800 / d.slides.length))))); } }
    else if (kind === 'document') { const d = docCtl.s.doc; if (d) { out.push(`“${d.title}”`); d.sections.forEach((s, i) => out.push(`Section ${i + 1} ${s.heading}: ${blocksToMd(s.blocks).replace(/\s+/g, ' ')}`.slice(0, Math.max(80, Math.floor(2800 / d.sections.length))))); } }
    else if (kind === 'sheet') { const b = sheetCtl.s.book; if (b) { out.push(`“${b.title}”`); b.sheets.forEach((s) => out.push(`${s.name}: columns ${s.columns.map((x) => x.name).join(', ')}; ${s.rows.length} rows`)); } }
    else if (kind === 'design') { const d = designCtl.s.design; if (d) { const { image: _i, id: _d, theme: _t, ...words } = d as Record<string, unknown>; out.push(JSON.stringify(words)); } }
    else { const p = mediaCtl.s.plan; if (p) { out.push(`“${p.title}”`); p.scenes.forEach((s, i) => out.push(`Scene ${i + 1} ${s.heading} (${s.seconds}s): ${s.narration || s.visual}`.slice(0, Math.max(80, Math.floor(2800 / p.scenes.length))))); } }
    return out.join('\n').slice(0, 3000);
  }

  private async change(c: ChatCreation, asked: string, user?: string) {
    const f = formatIn(asked, c.kind);
    if (f) return this.downloadTurn(c, f, user);
    const both = c.kind === 'media' ? null : splitLook(asked); const text = both?.rest ?? asked;
    await this.run('Working on it…', c, user, async () => {
      await this.open(c); const ctl = CONTROLLERS[c.kind]; ctl.clearStatus();
      const back = this.past.get(c.ref) ?? []; this.past.set(c.ref, back);
      if (UNDO.test(text)) { const p = back.pop(); if (!p) throw new Error('There is nothing to undo.'); this.put(c, p); await ctl.save(); return this.ready(c, 'Undone.'); }
      back.push(this.data(c.kind)); if (back.length > 15) back.shift();
      const part = PART[c.kind];
      if (part) {
        const n = c.kind === 'deck' ? deckCtl.s.deck!.slides.length : c.kind === 'document' ? docCtl.s.doc!.sections.length : mediaCtl.s.plan?.scenes.length ?? 0;
        const k = Number(new RegExp(`\\b${part}\\s+(\\d{1,2})\\b`, 'i').exec(text)?.[1] ?? 1); if (k < 1 || k > n) throw new Error(`There are only ${n} ${part}s, so I can't find ${part} ${k}.`);
      }
      let did = '';
      if (both && ctl !== mediaCtl && 'restyle' in ctl && await ctl.restyle(both.look)) { this.check(c.kind); did = `${ctl.s.note ?? ''} `; ctl.clearStatus(); }
      const sayBoth = (t: string) => `${did}${t}`;
      if (c.kind === 'deck') {
        if (await deckCtl.restyle(text)) { this.check('deck'); await deckCtl.save(); return this.ready(c, sayBoth(deckCtl.s.note ?? 'Done.')); }
        const d = deckCtl.s.deck!; const parsed = parseDeckCommand(text, d, 0); const { n } = slideCount(text);
        if (n && n !== d.slides.length && !/\b(add|remove|delete)\b/i.test(text) && slideRef(text, d) === null) {
          // a different length is a different plan: back to an outline
          const old = deckCtl.s.brief; deckCtl.openOutline({ ...old, prompt: old.prompt || d.title, slides: n }, { title: d.title, subtitle: d.subtitle, slides: d.slides.slice(0, 30).map((s) => ({ title: s.title || s.layout, layout: s.layout, intent: '' })) });
          deckCtl.setBrief({ prompt: replanPrompt(c.request, d.slides.map((s) => s.title), text), slides: n });
          await deckCtl.makeOutline(false); const err = deckCtl.s.error; if (err) { await this.reopen(c); throw new Error(err); }
          deckCtl.setBrief({ prompt: old.prompt || d.title }); return this.outlineReady(c, '', 'I planned it again.');
        }
        if ((parsed.kind === 'unknown' || parsed.kind === 'regenerate') && asksForDesign(text)) { await deckCtl.redesign(text, slideRef(text, d)); this.check('deck'); await deckCtl.save(); return this.ready(c, sayBoth(`${deckCtl.s.note ?? 'Done.'} Say “undo” to go back.`)); }
        if (parsed.kind === 'add' && slideRef(text, d) === null) deckCtl.select(/\bat the end\b/i.test(text) || d.slides.at(-1)?.layout !== 'closing' ? d.slides.length - 1 : Math.max(0, d.slides.length - 2));
        if (parsed.kind === 'unknown') {
          const i = slideRef(text, d);
          if (i !== null) await deckCtl.regenerate(i, text); else await deckCtl.rewriteAll(text);
        } else await deckCtl.command(text);
        this.check('deck'); const note = deckCtl.s.note ?? 'Done.';
        const blocked = exportIssues(deckCtl.s.deck!)[0]; await deckCtl.save();
        const slide = blocked ? /Slide (\d+)/.exec(blocked)?.[1] : null;
        return this.ready(c, `${did}${note}${blocked ? ` Slide ${slide} still needs ${/image/.test(blocked) ? 'a picture, which you can add under **Edit in detail**' : `figures before I can make the PDF — tell me them, like “slide ${slide}: 2023 40, 2024 55”`}.` : ''}`);
      }
      if (c.kind === 'document') {
        const d = docCtl.s.doc!; if (parseDocCommand(text, d, 0).kind === 'unknown' && !parseLook(text)) await docCtl.rewriteAll(text); else await docCtl.command(text);
      } else await ctl.command(text);
      this.check(c.kind); const note = ctl.s.note ?? 'Done.'; await ctl.save();
      return this.ready(c, sayBoth(note));
    }, { ...c, state: 'ready' });
  }
  private async reopen(c: ChatCreation) { deckCtl.reset(); await this.open(c); }

  /* -------------------------------------------------------------- files */
  /** builds the file and downloads it; returns what to tell the user */
  async download(c: ChatCreation, format: ChatFormat): Promise<string> {
    if (!FORMATS[c.kind].includes(format)) throw new Error(`I can't make a ${format.toUpperCase()} from a ${CREATION_NOUN[c.kind]}. I can make ${FORMATS[c.kind].map((f) => f.toUpperCase()).join(' or ')}.`);
    await this.open(c); const ctl = CONTROLLERS[c.kind]; const announce = ctl.onAnnounce; ctl.onAnnounce = null; ctl.clearStatus();
    try {
      if (c.kind === 'deck') await deckCtl.exportFile(format as 'pdf' | 'pptx');
      else if (c.kind === 'document') await docCtl.exportFile(format as 'pdf' | 'docx');
      else if (c.kind === 'sheet') await sheetCtl.exportFile(format as 'xlsx' | 'pdf' | 'csv');
      else if (c.kind === 'design') await designCtl.exportFile(format as 'png' | 'pdf' | 'svg');
      else await mediaCtl.exportPlan(format as 'pdf' | 'docx' | 'pptx' | 'xlsx');
    } finally { ctl.onAnnounce = announce; }
    this.check(c.kind); return ctl.s.note ?? 'Downloaded.';
  }
  private downloadTurn(c: ChatCreation, f: ChatFormat, user?: string) {
    return this.run(`Creating the ${f.toUpperCase()}…`, c, user, async () => { const text = await this.download(c, f); return { text, creation: { ...c, state: 'ready' } }; }, { ...c, state: 'ready' });
  }
}
export const chatCreate = new ChatCreate();
