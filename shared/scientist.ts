/** Scientist mode, shared by the browser and the server: what a question is about, and when it asks for a deep dive. */
import type { ModeId } from './modes';
import { topicFromText } from './visual';

const DIVE = /\b(?:deep(?:ly)?[- ]?div(?:e|ing)|div(?:e|ing) (?:deep(?:er|ly)?|in(?:to)?)|go (?:much )?deeper|in[- ]depth|gehrai (?:se|mein|me))\b/i;
export const isDeepDive = (t: string) => DIVE.test(t);
/** in Default mode, where one says all sorts of things, only the words themselves count: not "go deeper" or "in depth", not a file to be made, and not a diver under water */
export const isMindDive = (t: string) => /\b(?:deep(?:ly)?[- ]?dive|dive (?:deep(?:er|ly)?|in(?:to)? (?:your|nexus'?s?) mind)|gehrai (?:se|mein|me))\b/i.test(t) && !/\b(?:make|create|design|write|generate|build|prepare)\b[^.?!]*\b(?:presentations?|slides?|decks?|ppts?|pdfs?|documents?|reports?|essays?|sheets?|spreadsheets?|posters?|flyers?|videos?|scripts?)\b/i.test(t) && !/\b(?:scuba|snorkel\w*|freediv\w*|swim\w*|div(?:er|ing) (?:suit|gear|course))\b/i.test(t);
export const wantsLab = (t: string) => /^(?:(?:hey |ok |okay )?nexus[,\s]+)?(?:please |let'?s |can we |take me |bring (?:me|us) )*(?:go |come |fly |head |return |back )+(?:back )?(?:to )?(?:the |your )?(?:lab(?:oratory)?|home|earth)(?: please)?[\s.!]*$/i.test(t.trim()) || /^(?:leave|exit) (?:the )?(?:space ?)?ship[\s.!]*$/i.test(t.trim());
/** the subject of a message without the words that ask for a deep dive; null when it only points back ("deep dive into this") */
export function subjectOf(text: string): string | null {
  const t = text.replace(/^(?:hey |ok |okay )?nexus[,\s]+/i, '').replace(/\b(?:let'?s|can we|can you|could you|please|now|do|take|take me on|make|give me|i want|want|we|a|an)\b(?=[^.?!]*\bdiv(?:e|ing)\b)/gi, ' ')
    .replace(/\b(?:a |an )?(?:deep(?:ly)?[- ]?div(?:e|ing)|div(?:e|ing) (?:deep(?:er|ly)?)|go (?:much )?deeper|gehrai (?:se|mein|me))\b/gi, ' ').replace(/\bin[- ]depth\b/gi, ' ').replace(/^\s*(?:in|on|into|about|of|to|with|for|and)\b/i, ' ').replace(/^(?:\s*(?:i want to|in|on|into|about|of|to|dive|the topic of)\b)+/i, ' ').replace(/\s+(?:par|pe|ke baare (?:mein|me)|ko)?\s*(?:batao|samjhao|bataiye|samjhaiye|btao)[\s.!]*$/i, '').replace(/\s+/g, ' ').trim();
  if (!t || /^(?:why|how|when|where|who|what|really|and then|then|so|it|this|that|these|those|them|here|there|more|(?:this|that|the) (?:topic|subject|one|thing))[\s.?!]*$/i.test(t)) return null;
  return topicFromText(t);
}
/** what to look up for the references: this message's subject, or the one before it when this one only points back */
export function scholarQuery(messages: { role: string; content: string }[]): string | null {
  const asked = messages.filter((m) => m.role === 'user').map((m) => m.content).reverse();
  for (const t of asked.slice(0, 4)) { const s = subjectOf(t); if (s) return s; }
  return null;
}

/** "obsidian mode", "become obsidian nexus" / "take off the armour" */
export function obsidianAsked(t: string): boolean | null {
  const s = t.trim().replace(/^(?:hey |ok |okay )?nexus[,\s]+/i, '');
  if (/^(?:please )?(?:(?:switch|change|turn|go) (?:in)?to |turn on |become |be |use |enter |put on )?(?:the |your )?(?:obsidian|crystal)(?: (?:nexus|mode|form|armou?r|nexus mode))?(?: on| please)?[\s.!]*$/i.test(s)) return true;
  if (/^(?:please )?(?:take off|remove|turn off|switch off|stop) (?:the |your )?(?:obsidian|crystal)?\s*(?:nexus|mode|form|armou?r|nexus mode)[\s.!]*$/i.test(s) && /obsidian|crystal|armou?r/i.test(s)) return false;
  return null;
}
const SAID: [RegExp, ModeId][] = [[/^(?:scientist|science|scientific|lab)$/, 'scientist'], [/^(?:normal|default|regular|usual)$/, 'default'], [/^(?:education|educational|teacher|study)$/, 'education'], [/^(?:medical|doctor|health)$/, 'medical'], [/^(?:legal|lawyer|law)$/, 'legal'], [/^(?:it|coding|developer)$/, 'it']];
/** "scientist mode", "switch to normal mode": the mode named, when the message says nothing else */
export function modeAsked(t: string): ModeId | null {
  const m = /^(?:(?:hey |ok |okay )?nexus[,\s]+)?(?:please |can you |now )*(?:switch (?:back )?(?:in)?to |turn on |go (?:back )?(?:in)?to |change to |enter |start |activate |open |use |be in )?(?:the |your )?([a-z]+)(?: nexus)? mode(?: on| please| now| karo| on karo)?[\s.!]*$/i.exec(t.trim());
  return m ? SAID.find(([r]) => r.test(m[1].toLowerCase()))?.[1] ?? null : null;
}
