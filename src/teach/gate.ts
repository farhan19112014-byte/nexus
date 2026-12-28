/**
 * The small part of "Teach NEXUS" that is always there: whether a lesson is on, and what starts one. The lesson itself
 * downloads with the lab (Room-*) when it is used.
 */
import { examIntent, teachIntent } from './intent';
export interface Host { /** false: not for the lesson */ hear: (text: string) => boolean; pupil: () => boolean; leave: () => void }
let host: Host | null = null; const subs = new Set<() => void>(); const tell = () => subs.forEach((f) => f());
const load = () => import('../scientist/Room');
export const lesson = {
  /** 0 = none, 1 = he explains, 2 = he is the pupil */
  phase: (): 0 | 1 | 2 => (!host ? 0 : host.pupil() ? 2 : 1), subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  set(h: Host | null) { host = h; tell(); }, changed: tell, leave() { host?.leave(); },
  exam() { void load().then((m) => m.startExam()); },
  start() { void load().then((m) => m.startLesson()); },
  /** a message while he is the pupil belongs to the lesson; "teach nexus" starts one */
  take(text: string): boolean { if (host) return host.hear(text); if (examIntent(text)) { this.exam(); return true; } if (!teachIntent(text)) return false; this.start(); return true; },
};
