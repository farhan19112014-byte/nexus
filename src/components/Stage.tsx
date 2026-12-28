/** Main companion stage: the robot, pointer-driven gaze (Asset 23), live status text and body controls. */
import { spaceOf } from '../rooms/space';
import { isWinter, obsidianAllowed, snowmanAllowed } from '../winter/season';
import { Icon } from './Icon';
import { useCallback, useEffect, useRef } from 'react';
import type { RigHandle } from '../character/Robot';
import { RobotAuto } from '../character3d/RobotAuto';
import { companion, engine, expressions, memory, runtime } from '../core/runtime';
import { usePoll, useSnapshot, useStore } from './hooks';
import { useResolvedTheme } from '../themeHook';
import { studyMode } from '../study/studyMode';

const STATE_TEXT: Record<string, string> = {
  idle: 'Ready', greeting: 'Saying hello', listening: 'Listening — microphone on', processing: 'Waiting for the AI…', responding: 'Replying',
  speaking: 'Speaking', paused: 'Paused', acting: 'Moving', interrupted: 'Interrupted', error: 'Something went wrong', recovering: 'Recovering', resting: 'Resting (still available)',
};

/** compact: robot view — only the state line; movement controls live in the voice dock */
export default function Stage({ compact = false }: { compact?: boolean }) {
  const rig = useRef<RigHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  const snap = useSnapshot();
  useStore(memory);
  const s = memory.settings; const theme = useResolvedTheme();
  const accKey = JSON.stringify(s.accessories);
  useEffect(() => { if (!rig.current) return; const off = runtime.attach(rig.current); runtime.start(); return () => { off(); }; }, [s.environment, s.effects, accKey]);
  const live = usePoll(useCallback(() => ({ acts: engine.active().filter((a) => a.phase !== 'out' && !a.preview).map((a) => a.name), expr: expressions.current(), pose: engine.getPose() }), []), 200);
  useEffect(() => { rig.current?.setSeat(live.pose === 'sitting'); }, [live.pose]);
  useEffect(() => () => runtime.set3d(false), []);
  // Snowman NEXUS, in any season: chosen by the visitor, light mode only (an outfit being tried on is shown on the robot)
  const indoors = compact && !!spaceOf(companion.mode.id, s.highContrast); const winter = isWinter(s.winter) && !s.highContrast && !indoors; const snowman = !indoors && s.form === 'snowman' && snowmanAllowed(theme, s.highContrast) && !snap.outfitPreview; const obsidian = !indoors && s.darkForm === 'obsidian' && obsidianAllowed(theme, s.highContrast) && !snap.outfitPreview;
  const onMove = (e: React.PointerEvent) => {
    if (snap.state === 'listening' || snap.state === 'responding') return;
    const r = box.current!.getBoundingClientRect();
    engine.lookAt(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1.1, 'user');
  };
  return (
    <section className={`stage${compact ? ' compact' : ''}`} aria-label={`${s.robotName}, your robot`}>
      <div className={`stage-box env-${s.environment} size-${s.robotSize}`} ref={box} onPointerMove={onMove} onPointerLeave={() => engine.lookAt(null)}>
        {studyMode() === 'voice'
          ? <div className={`voice-only st-${snap.state}`} data-testid="voice-only" role="img" aria-label="Voice chat (study comparison: robot hidden)"><span /></div>
          : <RobotAuto ref={rig} staged={compact} indoors={indoors} winter={winter && !obsidian} snowman={snowman} obsidian={obsidian} onReady3d={() => runtime.set3d(true)} onFallback={(why) => { runtime.set3d(false); companion.notifications.push('info', `The 3D robot could not start: ${why}.`, { react: false }); }} outfit={{ id: obsidian ? 'obsidian' : snowman ? 'default' : companion.outfit(), accessories: s.appearance.accessories, reduced: s.reducedMotion }} onOutfit={(_worn, err) => { if (err) companion.notifications.push('info', `${err} — NEXUS keeps its current look.`, { react: false }); }} environment={s.environment} effects={s.effects && !s.highContrast} accessories={s.accessories} className="robot" title={`${s.robotName} — ${STATE_TEXT[snap.state] ?? snap.state}, expression ${live.expr}`} />}
        <div className="stage-status" role="status" aria-live="polite">
          <span className={`dot st-${snap.state}`} aria-hidden /> {STATE_TEXT[snap.state] ?? snap.state}
          {!compact && <span className="muted"> · face: {live.expr}{live.acts.length ? ` · ${live.acts.join(', ')}` : ''}</span>}
          {snap.preview && <span className="muted" data-testid="previewing"> · previewing “{snap.preview.name}” in the sandbox</span>}
        </div>
      </div>
      {!compact && <div className="stage-controls" role="toolbar" aria-label="Body controls">
        <button onClick={() => companion.stopAction()} title="Stop the current movement (Esc)"><Icon name="stop" /> Stop action</button>
        <button onClick={() => companion.resetCharacter()} title="Stop everything and return to neutral"><Icon name="reset" /> Reset character</button>
      </div>}
    </section>
  );
}
