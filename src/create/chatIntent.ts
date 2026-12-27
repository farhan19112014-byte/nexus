/**
 * Creating things inside the conversation — which messages belong to a creation. Pure and small (it ships with the
 * workspace); the makers themselves (src/create/chatCreate.ts) download the first time something is made.
 *
 * A message is one of: a request for something new, the topic NEXUS asked for, a yes/no to an outline, or a change to
 * the thing in this chat. Everything else is ordinary conversation and goes to the AI.
 */
import { isPresentationRequest } from '../../shared/deck';
import { isDocumentRequest } from '../../shared/docDraft';
import { isSheetRequest } from '../../shared/sheetBook';
import { isDesignRequest } from '../../shared/design';
import { isMediaRequest } from '../../shared/media';
import { parseLook } from '../../shared/look';
import { asEnglishAsk, asEnglishChange } from '../../shared/hinglish';
import { asMakeAsk } from './askWords';
import type { ChatCreation, ChatCreationKind } from '../../shared/chatCreation';

export type Route =
  | { type: 'new'; kind: ChatCreationKind; text: string }
  | { type: 'ask-topic'; kind: ChatCreationKind; text: string }
  | { type: 'approve' } | { type: 'decline' } | { type: 'cancel' }
  | { type: 'change'; text: string }
  /** NEXUS's last answer, word for word, as a PDF */
  | { type: 'answer-pdf' };
export interface RouteContext {
  /** the newest creation in this chat */
  current: ChatCreation | null;
  /** nothing was said after it (so "yes" or "make it blue" can only mean the creation) */
  fresh: boolean;
  /** NEXUS just asked "what should it be about?" for this request */
  awaitingTopic: { kind: ChatCreationKind; text: string } | null;
}

const NOUN: Record<ChatCreationKind, RegExp> = {
  deck: /\b(presentations?|slide ?decks?|decks?|slides?|ppts?|pptx|power ?points?|outline|theme|colou?rs?|palette|fonts?|background|cover|design|layout|style|text|circles?|box(?:es)?|borders?|pictures?|images?|bullets?|charts?|tables?|timeline|titles?|headings?|pdf|file)\b/,
  document: /\b(documents?|docs?|docx|word|reports?|proposals?|letters?|resumes?|résumés?|cv|notes|minutes|sections?|paragraphs?|outline|plan|headings?|font|intro(duction)?|conclusion|page numbers?|titles?|tables?|pdf|file)\b/,
  sheet: /\b(spreadsheets?|sheets?|excel|xlsx|csv|workbook|tracker|columns?|rows?|totals?|averages?|formulas?|charts?|graphs?|summary|budget|table|file|colou?rs?|header|font|background)\b/,
  design: /\b(posters?|banners?|flyers?|infographics?|flow ?charts?|mind ?maps?|diagrams?|designs?|headlines?|heading|subhead|text|colou?rs?|theme|size|square|pictures?|images?|photos?|dates?|time|venue|steps?|branch(es)?|png|svg|file)\b/,
  media: /\b(scripts?|videos?|storyboards?|shot ?lists?|scenes?|hook|intro|outro|narration|shots?|reel|podcast|pdf|word|file)\b/,
};
/** something else entirely, even when it starts like an instruction */
const ELSEWHERE = /\b(remind(er|ers)?|timer|alarm|jokes?|stor(y|ies)|songs?|sing|wave|nod|dance|bow|sit|stand up|jump|smile|gesture|expressions?|outfit|memory|remember|your|yourself|make me|mode)\b/;
const LEAD = String.raw`^(?:(?:hey |ok |okay )?nexus[,:!]*\s+)?(?:(?:yes|yeah|ok|okay|good|great|nice|now|also|and|but|then|please|just|actually|no|can you|could you|would you|will you|i want you to|i want to|let'?s)[,.!]*\s+)*`;
const VERB = new RegExp(`${LEAD}(?:make|change|rewrite|redo|regenerate|add|insert|include|remove|delete|drop|move|swap|replace|rename|shorten|simplify|expand|improve|polish|fix|update|turn|convert|switch|set|use|apply|translate|edit|put|reorder|merge|split|cut|increase|reduce|resize|undo|revert|redesign|design|arrange|align|cent(?:er|re)|position|place|enlarge|shrink|draw|give|bring|go back)\\b`);
const DOWNLOAD = new RegExp(`${LEAD}(?:download|export|save|(?:give|send) me)\\b.{0,60}\\b(?:it|this|pdf|word|docx?|excel|xlsx|csv|png|svg|power ?point|pptx?|files?|presentation|document|spreadsheet|slides|deck|poster|script)\\b`);
const YES = /^(?:(?:hey |ok |okay )?nexus[,:!]*\s*)?(?:(?:yes|yeah|yep|yup|ok|okay|k|sure|approved?|perfect|great|nice|good|fine|cool|awesome|correct|exactly|please|do it|go|go ahead|proceed|continue|start|create it|make it|generate it|write it|build it|looks? (?:good|great|fine|perfect)|(?:it|that|this)(?:'?s| is| looks?) (?:good|great|fine|perfect|ok|okay)|all good|i like it|i approve(?: it)?|haan|han|haa|ji|theek hai|thik hai|chalo|bana do|banao|bana de|kar do|हाँ|हां|जी|ठीक है|बना दो|बनाओ)[\s,.!👍]*)+$/u;
const APPROVE_NOUN = new RegExp(`${LEAD}(?:create|make|generate|write|build|approve|start)\\s+(?:the|this|my|that)\\s+(?:full |whole |final )?(?:slides|presentation|deck|ppt|pdf|document|report|proposal|letter|resume|notes|outline|plan)(?:\\s+(?:now|please))?[.!]*$`);
const NO = /^(?:no|nope|nah|nahin|नहीं|not (?:really|yet|like this)|nahi|i don'?t like (?:it|this|that))[\s.!]*$/;
/** "save that as a PDF", "turn your answer into a pdf", "make a pdf of this" */
const THIS_PDF_HI = /^(?:nexus[,\s]+)?(?:yeh|ise|isko|iska|iski|is (?:ka|ko|jawab)|jawab|इसका|इसे|इसको|यह)(?=\s).{0,20}\bpdf\b.{0,30}$/;
const THIS_PDF = new RegExp(`${LEAD}(?:save|turn|convert|export|download|put|make|create|give me|send me|get)\\b(?=.*\\bpdf\\b)(?=.*\\b(?:it|this|that|these|those|above|(?:your|the|last|previous) (?:last |previous )?(?:answer|reply|message|response|text|explanation|list))\\b).{3,80}$`);
export const UNDO = /^(?:please )?(?:undo|revert|go back|change it back|put it back)(?: (?:it|that|this|the last change))?(?: please)?[\s.!]*$/i;
const CANCEL = /^(?:(?:no|nope|nah|nahi|nahin|ok|okay|actually|please|hey|nexus)[\s,.!]+)*(?:(?:cancel|stop|forget|leave|discard|drop)(?: (?:about )?(?:it|this|that|making it|the (?:presentation|deck|slides|document|outline|spreadsheet|design|poster|script|video)))?|never ?mind|(?:rehne|rahne) (?:do|de|dijiye)|chh?odo|chh?od do|mat banao|band karo|ruko|रहने दो|छोड़ो|मत बनाओ|रुको)(?: (?:please|then|now))?[\s.!]*$/;

const KINDS: [ChatCreationKind, (t: string) => boolean][] = [['deck', isPresentationRequest], ['media', isMediaRequest], ['design', isDesignRequest], ['sheet', isSheetRequest], ['document', isDocumentRequest]];
/** a request for something to be made, or null — questions ("what makes a good deck?") and reminders are not */
export function creationKind(text: string): ChatCreationKind | null {
  const asked = asMakeAsk(text); const t = asEnglishAsk(asked).toLowerCase().trim();
  if (/\bremind(er)?\b/.test(t) || /^(what|why|when|where|who|which|should|is|are|do|does|did|was|were|tell me about)\b/.test(t)) return null;
  return KINDS.find(([, is]) => is(asked))?.[0] ?? null;
}
/** "a presentation", "another poster", "create presentation on …" — not "make the presentation blue" */
export function asksForNew(text: string, kind: ChatCreationKind): boolean {
  if (/(?<!\p{L})(?:ek|naya|nayi|एक|नया|नई)(?!\p{L})/iu.test(text)) return true;
  const t = text.toLowerCase(); const n = NOUN[kind].source.replace(/^\\b/, '').replace(/\\b$/, '');
  return new RegExp(`\\b(?:an?|another|new|one more)\\s+(?:[\\w'-]+\\s+){0,6}?${n}\\b`).test(t)
    || new RegExp(`\\b(?:create|make|generate|prepare|write|draft|design|build|plan)\\s+(?:me\\s+)?(?:\\d+[- ]?(?:slides?|page|minutes?|seconds?)?\\s+)?${n}\\s+(?:on|about|for|of)\\b`).test(t);
}
const FILLER = /\b(hey|ok|nexus|please|can|could|would|you|me|i|want|need|like|to|us|help|create|make|build|generate|prepare|design|write|draft|compose|plan|draw|set|up|an?|the|some|one|new|another|good|nice|great|best|simple|short|long|quick|professional|beautiful|detailed|presentations?|slide|slides|decks?|pitch|ppts?|pptx|power|powerpoint|pages?|pdf|documents?|docs?|docx|word|file|reports?|spreadsheets?|excel|xlsx|workbook|sheet|posters?|banners?|flyers?|infographics?|flow|flowchart|chart|mind|mindmap|map|video|youtube|script|storyboard|in|as|with|for|of|on|about|now|minutes?|seconds?|mujhe|mujhko|mere|meri|mera|ek|ki|ka|ke|ko|par|pe|liye|zara|bhai|yaar|hai|do|abhi)\b|[\d\s.,!?-]+/g;
/** nothing says what it is about ("make a presentation") */
export const lacksTopic = (text: string) => asEnglishAsk(asMakeAsk(text)).toLowerCase().replace(/मुझे|एक|मेरे लिए/g, ' ').replace(FILLER, '') === '';
/** "a presentation about this", "…on what we discussed": the conversation itself is the source */
export const usesConversation = (text: string) => /\b(?:about|on|from|of|for|with|using)\s+(?:all\s+)?(?:this|that|it|these|those|the above|our (?:chat|conversation|discussion)|this (?:chat|conversation|topic)|what (?:we|you)(?:'ve| have)? (?:just )?(?:discussed|talked about|said|explained))\s*(?:$|[.,!?]|\b(?:in|with|for|please|as)\b)/i.test(text);

const lookOnly = (text: string, kind: ChatCreationKind) => kind !== 'media' && !!parseLook(text);

/** the plan is shown first only when it is asked for; otherwise the finished thing is made straight away */
export const wantsOutline = (text: string) => /\b(?:outline|plan)\s+(?:first|only)\b|\b(?:just|only|first|make|create|write|give me|show me)\s+(?:me\s+)?(?:an?\s+|the\s+)?outline\b|\bbefore (?:you )?(?:make|making|writ(?:e|ing)|creat(?:e|ing))\b/i.test(text);

export function routeMessage(text: string, c: RouteContext): Route | null {
  const t = text.toLowerCase().trim().replace(/[’‘]/g, "'"); const cur = c.current;
  const kind = creationKind(text);
  if (c.awaitingTopic && !kind) {
    if (CANCEL.test(t) || NO.test(t)) return { type: 'cancel' };
    if (!t.endsWith('?') && !ELSEWHERE.test(t) && t.length > 1) return { type: 'new', kind: c.awaitingTopic.kind, text: `${c.awaitingTopic.text.replace(/[\s.!?]+$/, '')} about ${text.trim().replace(/^(?:it(?:'s| is| should be)?\s+)?(?:about|on)\s+/i, '')}` };
  }
  const asPdf = (THIS_PDF.test(t) || THIS_PDF_HI.test(t)) && !/\b(?:about|on) (?!this|that|it\b)/.test(t) && !/\b(?:presentation|slides|deck|poster|report|letter|resume|spreadsheet|conversation|chat|discussion)\b/.test(t);
  if (asPdf && !c.fresh) return { type: 'answer-pdf' };
  const open = cur && (cur.state === 'outline' || cur.state === 'ready' || cur.state === 'working') ? cur : null;
  if (open) {
    if (CANCEL.test(t) && open.state !== 'ready' && c.fresh) return { type: 'cancel' };
    // an early "yes" or "go ahead" is about what is being made, not a question for the AI
    if (open.state === 'working' && c.fresh && (YES.test(t) || APPROVE_NOUN.test(t))) return { type: 'approve' };
    if (open.state === 'outline') {
      if (APPROVE_NOUN.test(t) || (c.fresh && YES.test(t))) return { type: 'approve' };
      if (c.fresh && NO.test(t)) return { type: 'decline' };
    }
    if (asPdf && open.state === 'outline') return { type: 'approve' };
    if (asPdf && open.state === 'ready') return { type: 'change', text: 'download the pdf' };
    // "give me a ppt" right after slides were made asks for the file, not for other slides
    const file = DOWNLOAD.test(t) && kind === open.kind && lacksTopic(text);
    const fresh = kind && !file && (kind !== open.kind || asksForNew(text, kind));
    if (!fresh && !ELSEWHERE.test(t)) {
      if (c.fresh && open.state === 'ready' && UNDO.test(t)) return { type: 'change', text };
      if (DOWNLOAD.test(t)) return { type: 'change', text };
      // "black and gold", "why is it always blue", "handwritten font": the look of what was just made
      if (open.kind !== 'media' && (c.fresh || NOUN[open.kind].test(t)) && parseLook(text)) return { type: 'change', text };
      const hi = c.fresh ? asEnglishChange(t) : null; if (hi && !t.endsWith('?')) return { type: 'change', text: parseLook(hi) ? hi : text };
      const question = t.endsWith('?') && !/\b(can|could|would|will) you\b/.test(t);
      const names = NOUN[open.kind].test(t); const part = /\b(?:slide|section|scene|sheet)\s+\d{1,2}\b/.test(t);
      if (!question && ((VERB.test(t) && (c.fresh || names)) || (part && c.fresh) || (open.state === 'outline' && c.fresh && /\b(?:shorter|longer|simpler|fewer|more|less|instead)\b/.test(t) && !/^(what|why|how|who|when|where|tell)\b/.test(t)))) return { type: 'change', text };
    }
  }
  // "make a red poster" says how it should look, not what it is about
  if (kind) return lacksTopic(text) || lookOnly(text, kind) ? { type: 'ask-topic', kind, text: asMakeAsk(text) } : { type: 'new', kind, text: asMakeAsk(text) };
  return null;
}
