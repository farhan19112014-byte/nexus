/** The show lines of a reply written inside the textbook (shared/show.ts reads them): found and left out wherever the reply is read as words. */
export const LINE = /^\s*@\s?(picture|flow|cycle|parts|compare|timeline|sum|bars)\b[ \t:]*(.*)$/i;
/** names of objects that belong into a show line, left in a sentence by mistake: "blood coming into the heart [heart]" */
const TAG = /[ \t]*\[[A-Za-z]?[a-z][a-z-]{1,15}\](?!\()/g;   // one plain word in square brackets: the model also makes up objects of its own
/** `f` for the words of a text, not for its code: `list[index]` is no mark */
export const words = (t: string, f: (words: string) => string) => (t.includes('`') ? t.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/).map((x, i) => (i % 2 ? x : f(x))).join('') : f(t));
export const untag = (t: string) => words(t, (x) => x.replace(TAG, ''));
/** the text without its show lines (also one that is still arriving) */
export const stripShow = (t: string) => (t.includes('@') ? (/^\s*@\s?(?:picture|flow|cycle|parts|compare|timeline|sum|bars)\b/im.test(t) ? untag : (x: string) => x)(t.split('\n').filter((l) => !LINE.test(l) && !/^\s*@[a-z]{0,8}$/i.test(l)).join('\n')) : t);
/** the same for text that arrives in pieces: what may be said now */
export class ShowGate {
  private hold = ''; private start = true; private pages = false;
  /** a whole sentence, ready to be said */
  clean(sentence: string): string { return this.pages ? untag(sentence) : sentence; }
  next(piece: string): string {
    let out = ''; this.hold += piece;
    for (;;) {
      const nl = this.hold.indexOf('\n');
      if (this.start && /^\s*(?:@|$)/.test(this.hold) && nl < 0) return out;               // perhaps a show line: wait for its end
      const line = nl < 0 ? this.hold : this.hold.slice(0, nl + 1); const drop = this.start && LINE.test(line.trimEnd());
      if (drop) this.pages = true; else out += line; this.hold = nl < 0 ? '' : this.hold.slice(nl + 1); this.start = nl >= 0; if (nl < 0) return out;
    }
  }
  end(): string { const t = this.start && (LINE.test(this.hold.trimEnd()) || /^\s*@/.test(this.hold)) ? '' : this.hold; this.hold = ''; this.start = true; return t; }
}
