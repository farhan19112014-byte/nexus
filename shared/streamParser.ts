/**
 * Asset 43/48 — incremental parser for the streaming output contract:
 *
 *   HEAD {"expression":"happy","gesture":"wave","pose":"neutral","speakingStyle":"warm","emotionIntensity":0.7}
 *   <reply text, streamed to the user as it arrives…>
 *   <<<META>>>
 *   {"actions":[…],"memoryCandidates":[…],"skillProposal":null,…}
 *
 * HEAD and META are optional; anything that does not follow the contract is treated as reply text.
 * The marker is never leaked into the visible text even when split across chunks.
 */
export const META_MARKER = '<<<META>>>';

const GARBLED = /(?:^|\n)[ \t]*<{2,3}(?!META>>>)[^<>\n]{1,24}>{2,3}[ \t]*\r?\n/;

export interface StreamParse { head: unknown | null; headError: string | null; text: string; metaRaw: string | null }

export class StreamParser {
  private buf = '';
  private state: 'head' | 'text' | 'meta' = 'head';
  private text = '';
  private meta = '';
  head: unknown | null = null;
  headError: string | null = null;
  private leadNl = false;
  private garbled = false;

  /** Feed a chunk; returns newly visible text and whether the head was just parsed. */
  feed(chunk: string): { delta: string; headParsed: boolean } {
    this.buf += chunk;
    let headParsed = false;
    if (this.state === 'head') {
      const trimmed = this.buf.replace(/^\s+/, '');
      if (!trimmed.length) return { delta: '', headParsed };
      // the head line is "HEAD" + optional spaces + a JSON object; a reply that merely starts with the word HEAD
      // ("HEADS UP", "HEAD office …") is reply text
      const couldBeHead = /^HEAD\s*\{/.test(trimmed) || /^(?:H|HE|HEA|HEAD\s*)$/.test(trimmed);   // complete head, or still too short to tell
      if (!couldBeHead) { this.state = 'text'; this.buf = trimmed; }
      else {
        // the head ends where its JSON object closes — some models continue the reply on the same line
        const end = headEnd(trimmed);
        if (end < 0) {
          const nl = trimmed.indexOf('\n');
          // not complete yet — some models spread the object over several lines, so keep waiting while they look like JSON
          if (trimmed.length < 800 && (nl < 0 || trimmed.slice(nl + 1).split('\n').every(jsonLine))) return { delta: '', headParsed };
          // never closes: an unusable head line is dropped (reported), the rest is the reply
          this.headError = 'the HEAD line is not a complete JSON object';
          const rest = nl < 0 ? [] : trimmed.slice(nl + 1).split('\n');
          while (rest.length && jsonLine(rest[0])) rest.shift();   // the broken head's own lines are never shown
          this.buf = rest.join('\n').replace(/^\s*\n?/, '');
        } else {
          try { this.head = JSON.parse(trimmed.slice(trimmed.indexOf('{'), end)); headParsed = true; }
          catch (e) { this.headError = (e as Error).message; }
          this.buf = trimmed.slice(end).replace(/^[\s}]+/, '');   // some models close the head twice
          this.leadNl = !this.buf;   // the line break after the head may come in the next chunk
        }
        this.state = 'text';
      }
    }
    if (this.leadNl && this.state === 'text' && this.buf) { if (/^[\s}]+$/.test(this.buf)) return { delta: '', headParsed }; this.buf = this.buf.replace(/^[\s}]+/, ''); this.leadNl = false; }
    if (this.state === 'meta') { this.meta += this.buf; this.buf = ''; return { delta: '', headParsed }; }
    // text state: emit everything except a possible partial marker at the end
    const idx = this.buf.indexOf(META_MARKER);
    if (idx >= 0) {
      const visible = this.buf.slice(0, idx);
      this.meta += this.buf.slice(idx + META_MARKER.length);
      this.buf = ''; this.state = 'meta';
      this.text += visible;
      return { delta: visible, headParsed };
    }
    // a marker the model misspelt ("<<슐타>>") on a line of its own; not inside a code block
    const bad = GARBLED.exec(this.buf);
    if (bad && ((this.text + this.buf.slice(0, bad.index)).match(/```/g) ?? []).length % 2 === 0) {
      const visible = this.buf.slice(0, bad.index); this.meta += this.buf.slice(bad.index + bad[0].length); this.buf = ''; this.state = 'meta'; this.garbled = true; this.text += visible;
      return { delta: visible, headParsed };
    }
    let keep = 0;
    const open = /(?:^|\n)[ \t]*<<[^<>\n]{0,24}>{0,2}$|(?:^|\n)[ \t]*<<<[^<>\n]{0,24}>{0,3}$/.exec(this.buf); if (open) keep = this.buf.length - open.index;
    for (let k = Math.min(META_MARKER.length - 1, this.buf.length); k > keep; k--) if (META_MARKER.startsWith(this.buf.slice(-k))) { keep = k; break; }
    const visible = this.buf.slice(0, this.buf.length - keep);
    this.buf = this.buf.slice(this.buf.length - keep);
    this.text += visible;
    return { delta: visible, headParsed };
  }

  end(): StreamParse {
    // the stream ended while the head was still incomplete: never show the raw HEAD line as reply text
    if (this.state === 'head') { const t = this.buf.replace(/^\s+/, ''); if (/^HEAD\s*\{/.test(t) || /^(?:H|HE|HEA|HEAD\s*)$/.test(t)) { this.headError ??= 'the reply ended inside the HEAD line'; this.buf = ''; } this.state = 'text'; }
    if (this.state === 'text' && this.buf) { if (this.leadNl) this.buf = this.buf.replace(/^[\s}]+/, ''); const m = /(?:^|\n)[ \t]*<{2,3}[^<>\n]{1,24}>{2,3}\s*$/.exec(this.buf); if (m && (this.text.match(/```/g) ?? []).length % 2 === 0) this.buf = this.buf.slice(0, m.index); this.text += this.buf; this.buf = ''; }
    // what followed a misspelt marker was more of the reply, not data
    if (this.garbled && this.meta.trim() && !/^(?:```(?:json)?\s*)?\{/.test(this.meta.trim())) { this.text = `${this.text.trimEnd()}\n${this.meta}`; this.meta = ''; this.state = 'text'; }
    return { head: this.head, headError: this.headError, text: this.text.trim(), metaRaw: this.state === 'meta' ? this.meta.trim() : null };
  }
}

/** Could this (possibly partial) line belong to a JSON object spread over several lines? A key, a bracket, or blank. */
const jsonLine = (l: string) => { const t = l.trim(); return !t || /^[{}[\],]/.test(t) || /^"\w*(?:"\s*(?::.*)?)?$/.test(t); };

/** Index just after the HEAD line's JSON object (strings and nesting respected), or -1 while it is not complete. */
export function headEnd(s: string): number {
  const start = s.indexOf('{'); if (start < 0) return -1;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}') { depth--; if (depth === 0) return i + 1; }
  }
  return -1;
}
