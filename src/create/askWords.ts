/**
 * The many ways of asking for something to be made. "Give me a ppt on the moon", "I need a report about bees",
 * "presentation about volcanoes" and "make a presentaion" all mean "make …"; the code that recognises requests only has to
 * know that one form. Anything else comes back unchanged.
 */
const SHOW = String.raw`(?:presentations?|slide ?shows?|slide ?decks?|slides|power ?points?|ppts?|pptx|pitch decks?|posters?|flyers?|banners?|infographics?|flow ?charts?|mind ?maps?|spread ?sheets?|excel sheets?|excel files?|storyboards?|video scripts?|youtube scripts?|reel scripts?)`;
const WRITTEN = String.raw`(?:reports?|documents?|letters?|resumes?|résumés?|cv|project proposals?|proposals?|study notes)`;
// up to four describing words; a preposition ends them ("give me ideas for a presentation" is a question, not a request)
const DESCRIBED = String.raw`(?:(?!(?:for|on|about|of|to|with|from|in|the|my|your|this|that|ideas?|tips?|help)\b)[\p{L}\p{N}'-]+[\s-]+){0,4}?`;
const THING = (w: string) => String.raw`(?=(?:(?:an?|one|some|another)\s+)?${DESCRIBED}${w}\b(?!\s+(?:ideas?|tips?|topics?|nerves|skills?|help|template)))`;
const GIVE = String.raw`(?:give|get|send|show|bring|do|build|prepare|whip up|put together|design)\s+(?:me|us)\s+`;
const NEED = String.raw`(?:i|we)(?:'d| would)?\s+(?:really |just |also )?(?:want|need|like)\s+(?!to\b)`;
const DO = String.raw`(?:put together|whip up)\s+`;
const START = String.raw`(^|[\s,.!:;])`;
const ASKS = [
  new RegExp(START + `(?:${GIVE}|${NEED}|${DO}|can (?:i|we) (?:get|have)\\s+)` + THING(SHOW), 'iu'),
  new RegExp(START + `(?:(?:give|send|get)\\s+(?:me|us)\\s+|${NEED}|${DO})` + THING(WRITTEN), 'iu'),
  new RegExp(String.raw`(^(?:(?:hey |ok )?nexus[\s,]+)?(?:(?:please|pls|now|(?:can|could|will|would) you)\s+)*)do\s+` + THING(SHOW), 'iu'),
];
/** "presentation about the moon", "5 slide ppt on bees": only the thing and its topic */
const BARE = new RegExp(String.raw`^((?:(?:hey |ok )?nexus[\s,]+)?(?:please\s+)?)(?=(?:an?\s+)?${DESCRIBED}${SHOW}\s+(?:on|about|for|of)\s+\S)`, 'iu');
/** "moon presentation please", "moon par ek ppt de do" */
const LAST = new RegExp(String.raw`^(?!(?:the|my|your|this|that|no|not|nice|good|great)\b)(.{2,80}\s${SHOW})\s+(?:please|pls|plz|de ?do|de ?dijiye|dedo|chahie)[\s.!]*$`, 'iu');
const MADE = /\b(?:make|create|build|generate|prepare|design|write|draft|draw|compose)\b/i;
const TELLS = /\b(?:is|was|are|were|went|has|had|have|looks?|tomorrow|today)\b/i;
// how "presentation" is often typed
const spell = (t: string) => t.replace(/\bp(?:re|er|ra|r)s+[aei]n?t[a-z]{0,4}[iou]{1,2}o?n(s?)\b/gi, (m, s: string) => (/^presentations?$/i.test(m) ? m : `presentation${s}`)).replace(/\bpower-point\b/gi, 'powerpoint').replace(/\bpp\.?t\.?x?\b(?=\s|$)/gi, (m) => (/x/i.test(m) ? 'pptx' : 'ppt'));

export function asMakeAsk(text: string): string {
  const t = spell(text.replace(/[’‘]/g, "'"));
  if (/\bhow (?:do|can|to|should)\b/i.test(t)) return t;
  for (const r of ASKS) if (r.test(t)) return t.replace(r, '$1make ').trim();
  if (MADE.test(t)) return t;
  if (LAST.test(t)) return t.replace(LAST, 'make $1');
  if (BARE.test(t) && !TELLS.test(t) && !t.trim().endsWith('?')) return t.replace(BARE, '$1make ').trim();
  return t;
}
