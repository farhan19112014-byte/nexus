/** "teach nexus", "I'll teach you", "teach me life processes", "main tumhe padhata hoon" */
export function teachIntent(text: string): boolean {
  const s = text.trim().replace(/^(?:hey |ok |okay )?nexus[,\s]+/i, '').replace(/[\s.!?]+$/, '').toLowerCase(); if (s.length > 80) return false;
  return /^(?:please )?(?:start |open |play )?(?:teach nexus|teach[- ]?back|(?:let me|i(?:'|’)?ll|i will|i want to|can i|now i(?:'|’)?ll) teach you|(?:main|mai|mein) (?:tumhe|tumko|aapko) (?:padha|sikha)\w*(?: hoo?n| hu)?)(?: mode)?(?: now)?$/.test(s)
    || /^(?:please )?(?:(?:teach me|learn|study|revise|let(?:'|’)?s (?:learn|study|do|revise)|i want to (?:learn|study|revise)|start) )?(?:the )?(?:chapter )?(?:class 10 )?life process(?:es)?(?: chapter)?(?: class 10)?(?: padhao| sikhao)?$/.test(s);
}
/** "give me an exam question", "check my answer", "board question", "practice question for boards" */
export function examIntent(text: string): boolean {
  const s = text.trim().replace(/^(?:hey |ok |okay )?nexus[,\s]+/i, '').replace(/[\s.!?]+$/, '').toLowerCase(); if (s.length > 80) return false;
  return /^(?:please )?(?:(?:give|ask) me |i want |start |open |next |do )?(?:an? |the |another |today(?:'|’)?s )?(?:class 10 |science |board |exam |practice )*(?:exam|board) (?:question|practice)s?(?: please| now)?$/.test(s) || /^(?:please |can you )?(?:check|mark|grade) my (?:exam |written |board )?answer(?: please)?$/.test(s);
}
