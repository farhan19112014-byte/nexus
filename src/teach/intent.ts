/** "teach nexus", "I'll teach you", "teach me life processes", "main tumhe padhata hoon" */
export function teachIntent(text: string): boolean {
  const s = text.trim().replace(/^(?:hey |ok |okay )?nexus[,\s]+/i, '').replace(/[\s.!?]+$/, '').toLowerCase(); if (s.length > 80) return false;
  return /^(?:please )?(?:start |open |play )?(?:teach nexus|teach[- ]?back|(?:let me|i(?:'|’)?ll|i will|i want to|can i|now i(?:'|’)?ll) teach you|(?:main|mai|mein) (?:tumhe|tumko|aapko) (?:padha|sikha)\w*(?: hoo?n| hu)?)(?: mode)?(?: now)?$/.test(s)
    || /^(?:please )?(?:(?:teach me|learn|study|revise|let(?:'|’)?s (?:learn|study|do|revise)|i want to (?:learn|study|revise)|start) )?(?:the )?(?:chapter )?(?:class 10 )?life process(?:es)?(?: chapter)?(?: class 10)?(?: padhao| sikhao)?$/.test(s);
}
