/** Default NEXUS knows a bit of everything. When a question is plainly a specialist's, he says who knows it better. Words only; it never switches by itself. */
import type { ModeId } from './modes';
const HINTS: [Exclude<ModeId, 'default'>, RegExp][] = [
  ['it', /```|\b(?:typescript|javascript|python|java|c\+\+|html|css|sql|react|node\.?js|django|docker|kubernetes|github|regex|compiler?|debug(?:ging)?|stack trace|null pointer|segfault|api endpoint|syntax error|typeerror|npm|pip install|linux command|database (?:schema|index|query)|programming|coding)\b/i],
  ['medical', /\b(?:symptoms?|diabetes|asthma|fever|infection|blood pressure|cholesterol|vaccines?|antibiotics?|paracetamol|ibuprofen|allerg(?:y|ies|ic)|migraine|anaemi?a|thyroid|side effects?|(?:blood|lab|medical) (?:test|report)s?|disease|pregnan\w+|dengue|malaria|tuberculosis|cancer)\b/i],
  ['legal', /\b(?:legal(?:ly)?|lawyer|lawsuit|sue (?:me|him|her|them|my)|tenan(?:t|cy)|landlord|rent agreement|contract clause|copyright|trademark|\bFIR\b|bail|consumer court|divorce|custody of|legal notice|section \d+|ipc|bns|constitution(?:al)?|property dispute)\b/i],
  ['education', /\b(?:homework|revision|revise|(?:class|grade) \d{1,2}\b|ncert|cbse|board exam|exam prep\w*|solve (?:this|these|for)|practice questions?|study plan|chapter \d+|teach me)\b/i],
  ['scientist', /\b(?:how (?:do|does|did|is|are) .{0,40}(?:form(?:ed)?|erupt|evolve[d]?|orbit|explode)|black holes?|quantum|relativity|photosynthesis|volcano(?:es)?|tectonic|dna|atoms?|molecules?|gravity|galax(?:y|ies)|big bang|chemical reaction|evolution|thermodynamics)\b/i],
];
export function betterMode(text: string, now: ModeId): Exclude<ModeId, 'default'> | null { if (now !== 'default' || text.trim().length < 8) return null; return HINTS.find(([, r]) => r.test(text))?.[0] ?? null; }
