/**
 * Creation Studio — Media Studio. Video: one plan of scenes shown as a script, a storyboard or a shot list, edited
 * scene by scene and exported to Word/PDF, PowerPoint or Excel. Audio: a recording → transcript → summary.
 * NEXUS writes and plans media; it does not generate video or audio.
 */
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { useSnapshot, useStore } from '../components/hooks';
import { AUDIO_FOCUS, MEDIA_FORMAT_LABEL, MEDIA_FORMATS, MEDIA_VIEW_LABEL, MEDIA_VIEWS, SHOT_MOVES, SHOT_TYPES, clock, timingIssues, totalSeconds, type MediaPlan, type Scene, type Shot } from '../../shared/media';
import { MAX_AUDIO, mediaCtl } from './mediaController';
import { CommandBar, Field, SourcePick, Status, Txt } from './ui';

/* ------------------------------------------------------------------ video */
function VideoBrief() {
  const s = mediaCtl.s; const b = s.brief;
  const [min, sec] = [Math.floor(b.targetSeconds / 60), b.targetSeconds % 60];
  return (
    <section className="cs-panel cs-brief" aria-labelledby="cs-media-brief-h">
      <h2 id="cs-media-brief-h">Plan a video</h2>
      <p className="muted">NEXUS writes a scene-by-scene plan — script, storyboard and shot list together — for you to film or record. It does not make the video itself.</p>
      <div className="cs-row">
        <Field label="Start with"><select value={b.view} onChange={(e) => mediaCtl.setBrief({ view: e.target.value as typeof b.view })}>{MEDIA_VIEWS.map((v) => <option key={v} value={v}>{MEDIA_VIEW_LABEL[v]}</option>)}</select></Field>
        <Field label="Format"><select value={b.format} onChange={(e) => { const f = e.target.value as typeof b.format; mediaCtl.setBrief({ format: f, ...(f === 'short' || f === 'reel' ? { targetSeconds: Math.min(b.targetSeconds, 60) } : {}) }); }}>{MEDIA_FORMATS.map((f) => <option key={f} value={f}>{MEDIA_FORMAT_LABEL[f]}</option>)}</select></Field>
        <Field label="Length"><div className="cs-row cs-row-tight cs-len"><input type="number" min={0} max={60} value={min} aria-label="Minutes" onChange={(e) => mediaCtl.setBrief({ targetSeconds: Math.max(5, Math.min(3600, (Number(e.target.value) || 0) * 60 + sec)) })} /><span>min</span><input type="number" min={0} max={59} value={sec} aria-label="Seconds" onChange={(e) => mediaCtl.setBrief({ targetSeconds: Math.max(5, Math.min(3600, min * 60 + (Number(e.target.value) || 0))) })} /><span>s</span></div></Field>
      </div>
      <Field label="What is the video about?"><Txt rows={3} max={2000} value={b.prompt} onChange={(v) => mediaCtl.setBrief({ prompt: v })} placeholder="e.g. A YouTube video explaining how solar panels work, for school students" /></Field>
      <div className="cs-row"><Field label="Audience (optional)"><Txt max={120} value={b.audience} onChange={(v) => mediaCtl.setBrief({ audience: v })} /></Field><Field label="Tone (optional)"><Txt max={60} value={b.tone} onChange={(v) => mediaCtl.setBrief({ tone: v })} placeholder="e.g. energetic, calm, funny" /></Field></div>
      <SourcePick name={b.sourceName} onText={(t, n) => mediaCtl.setBrief({ source: t, sourceName: n })} onClear={() => mediaCtl.setBrief({ source: '', sourceName: '' })} />
      <div className="cs-actions"><button className="btn btn-primary" disabled={b.prompt.trim().length < 3 || !!s.busy} onClick={() => void mediaCtl.makePlan()}><Icon name="spark" /> Plan the video</button></div>
    </section>
  );
}

function ShotRows({ shots, onChange }: { shots: Shot[]; onChange: (s: Shot[]) => void }) {
  const put = (k: number, p: Partial<Shot>) => onChange(shots.map((x, j) => (j === k ? { ...x, ...p } : x)));
  return (
    <div className="cs-list">
      {shots.map((sh, k) => (
        <div key={k} className="cs-shot">
          <select value={sh.type} aria-label="Shot type" onChange={(e) => put(k, { type: e.target.value as Shot['type'] })}>{SHOT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          <select value={sh.move} aria-label="Camera movement" onChange={(e) => put(k, { move: e.target.value as Shot['move'] })}>{SHOT_MOVES.map((t) => <option key={t}>{t}</option>)}</select>
          <input type="number" min={1} max={3600} value={sh.seconds} aria-label="Seconds" onChange={(e) => put(k, { seconds: Math.max(1, Math.min(3600, Number(e.target.value) || 1)) })} />
          <button className="icon-btn" aria-label={`Remove shot ${k + 1}`} onClick={() => onChange(shots.filter((_, j) => j !== k))}><Icon name="close" size={12} /></button>
          <input className="cs-shot-desc" value={sh.description} maxLength={240} aria-label="What the shot shows" onChange={(e) => put(k, { description: e.target.value })} />
        </div>
      ))}
      {shots.length < 12 && <button className="btn btn-ghost btn-sm" onClick={() => onChange([...shots, { type: 'medium', move: 'static', description: 'Describe the shot', seconds: 5 }])}><Icon name="plus" size={14} /> Add shot</button>}
    </div>
  );
}

function SceneEditor({ p, i }: { p: MediaPlan; i: number }) {
  const sc: Scene | undefined = p.scenes[i]; const busy = !!mediaCtl.s.busy; const caps = useSnapshot().caps;
  const [ask, setAsk] = useState(''); useEffect(() => setAsk(''), [sc?.id]);
  const ref = useRef<HTMLInputElement>(null);
  if (!sc) return null;
  const up = (x: Partial<Scene>) => mediaCtl.patchScene(i, x);
  const words = sc.narration.split(/\s+/).filter(Boolean).length;
  const shotSecs = sc.shots.reduce((a, s) => a + s.seconds, 0);
  return (
    <aside className="cs-inspector" aria-label={`Edit scene ${i + 1}`}>
      <div className="cs-panel-head"><h3>Scene {i + 1}</h3><span className="muted small">of {p.scenes.length}</span></div>
      <div className="cs-row cs-row-tight"><Field label="Heading"><Txt max={120} value={sc.heading} onChange={(v) => up({ heading: v })} /></Field><Field label="Seconds"><input type="number" min={1} max={3600} value={sc.seconds} onChange={(e) => up({ seconds: Math.max(1, Math.min(3600, Number(e.target.value) || 1)) })} /></Field></div>
      <Field label="What we see"><Txt rows={3} max={800} value={sc.visual} onChange={(v) => up({ visual: v })} /></Field>
      <Field label={p.format === 'podcast' ? 'What is said' : 'Voice-over / dialogue'} hint={`${words} words · about ${Math.ceil(words / 2.5)}s to say`}><Txt rows={4} max={2000} value={sc.narration} onChange={(v) => up({ narration: v })} /></Field>
      <div className="cs-row"><Field label="On-screen text"><Txt max={200} value={sc.onScreenText} onChange={(v) => up({ onScreenText: v })} /></Field><Field label="Music / sound"><Txt max={240} value={sc.audio} onChange={(v) => up({ audio: v })} /></Field></div>
      <fieldset className="cs-fs"><legend>Shots {sc.shots.length > 0 && <span className={`small ${shotSecs !== sc.seconds ? 'cs-warn-text' : 'muted'}`}>({shotSecs}s of {sc.seconds}s)</span>}</legend><ShotRows shots={sc.shots} onChange={(s) => up({ shots: s })} /></fieldset>
      <fieldset className="cs-fs"><legend>Frame (storyboard)</legend>
        {sc.frame && <img className="cs-thumbimg" src={sc.frame.data} alt={sc.frame.alt} />}
        <div className="cs-actions cs-actions-left">
          <button className="btn btn-sm" onClick={() => ref.current?.click()}><Icon name="upload" size={14} /> {sc.frame ? 'Replace' : 'Upload sketch'}</button>
          {caps?.image?.configured && <button className="btn btn-sm" disabled={busy} onClick={() => void mediaCtl.generateFrame(i)}><Icon name="spark" size={14} /> AI sketch</button>}
          {sc.frame && <button className="btn btn-ghost btn-sm" onClick={() => mediaCtl.removeFrame(i)}><Icon name="trash" size={14} /> Remove</button>}
        </div>
        <input ref={ref} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const f = e.target.files?.[0]; if (f) void mediaCtl.setFrame(i, f); e.target.value = ''; }} />
      </fieldset>
      <Field label="Notes"><Txt rows={2} max={400} value={sc.notes} onChange={(v) => up({ notes: v })} /></Field>
      <fieldset className="cs-fs"><legend>Rewrite with AI</legend>
        <Txt rows={2} max={400} value={ask} onChange={setAsk} placeholder="e.g. punchier hook, shorter, add a close-up" />
        <div className="cs-actions cs-actions-left"><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void mediaCtl.rewriteScene(i, ask.trim())}><Icon name="retry" size={14} /> {ask.trim() ? 'Rewrite' : 'Improve'}</button></div>
      </fieldset>
    </aside>
  );
}

function PlanView({ p, i }: { p: MediaPlan; i: number }) {
  let t = 0;
  if (p.view === 'shotlist') {
    const rows: { k: string; at: number; scene: number; sc: Scene; sh: Shot | null }[] = [];
    p.scenes.forEach((sc, si) => { (sc.shots.length ? sc.shots : [null]).forEach((sh, k) => { rows.push({ k: `${si + 1}.${k + 1}`, at: t, scene: si, sc, sh }); t += sh ? sh.seconds : sc.seconds; }); });
    return (
      <div className="cs-grid-wrap"><table className="cs-shotlist"><thead><tr><th>Shot</th><th>Starts</th><th>Scene</th><th>Type</th><th>Movement</th><th>Description</th><th>Length</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.k} className={r.scene === i ? 'on' : ''} onClick={() => mediaCtl.select(r.scene)}><td>{r.k}</td><td>{clock(r.at)}</td><td>{r.sc.heading}</td><td>{r.sh?.type ?? '—'}</td><td>{r.sh?.move ?? '—'}</td><td>{r.sh?.description ?? r.sc.visual}</td><td>{r.sh ? r.sh.seconds : r.sc.seconds}s</td></tr>)}</tbody></table></div>
    );
  }
  if (p.view === 'storyboard') return (
    <ol className="cs-board">
      {p.scenes.map((sc, k) => { const at = t; t += sc.seconds; return (
        <li key={sc.id || k} className={k === i ? 'on' : ''}>
          <button className="cs-frame" onClick={() => mediaCtl.select(k)} aria-label={`Scene ${k + 1}: ${sc.heading}`}>{sc.frame ? <img src={sc.frame.data} alt={sc.frame.alt} /> : <span className="cs-frame-ph">{sc.visual || 'No frame yet'}</span>}<span className="cs-frame-n">{k + 1}</span><span className="cs-frame-t">{clock(at)} · {sc.seconds}s</span></button>
          <strong>{sc.heading}</strong>
          {sc.narration && <p className="cs-say">“{sc.narration}”</p>}
          {sc.onScreenText && <p className="small muted">On screen: {sc.onScreenText}</p>}
        </li>
      ); })}
    </ol>
  );
  return (
    <article className="cs-paper cs-script" aria-label="Script">
      <h1>{p.title}</h1>{p.logline && <p className="cs-paper-sub">{p.logline}</p>}
      {p.scenes.map((sc, k) => { const at = t; t += sc.seconds; return (
        <section key={sc.id || k} className={`cs-paper-sec ${k === i ? 'on' : ''}`} onClick={() => mediaCtl.select(k)}>
          <h2>{k + 1}. {sc.heading} <small>{clock(at)}–{clock(at + sc.seconds)}</small></h2>
          {sc.visual && <p className="cs-vis"><b>VISUAL</b> {sc.visual}</p>}
          {sc.narration && <p className="cs-vo"><b>{p.format === 'podcast' ? 'SPEAKER' : 'VOICE'}</b> {sc.narration}</p>}
          {sc.onScreenText && <p><b>ON SCREEN</b> {sc.onScreenText}</p>}
          {sc.audio && <p className="cs-snd"><b>SOUND</b> {sc.audio}</p>}
        </section>
      ); })}
    </article>
  );
}

function VideoEditor({ p }: { p: MediaPlan }) {
  const s = mediaCtl.s; const i = Math.min(s.selected, p.scenes.length - 1); const busy = !!s.busy;
  const total = totalSeconds(p); const issues = timingIssues(p);
  return (
    <div className="cs-editor">
      <div className="cs-toolbar">
        <input className="cs-title-input" value={p.title} maxLength={140} onChange={(e) => mediaCtl.setPlan({ title: e.target.value || ' ' })} aria-label="Video title" />
        <span className={`cs-runtime ${Math.abs(total - p.targetSeconds) > Math.max(5, p.targetSeconds * 0.15) ? 'warn' : ''}`} title="Running time / target"><Icon name="timer" size={14} /> {clock(total)} / {clock(p.targetSeconds)}</span>
        <div className="cs-seg" role="tablist" aria-label="View">{MEDIA_VIEWS.map((v) => <button key={v} role="tab" aria-selected={p.view === v} className={p.view === v ? 'on' : ''} onClick={() => mediaCtl.setPlan({ view: v })}>{MEDIA_VIEW_LABEL[v]}</button>)}</div>
        <span className="cs-spacer" />
        <button className="btn" disabled={busy} onClick={() => void mediaCtl.exportPlan('docx')} title={`${MEDIA_VIEW_LABEL[p.view]} as Word`}><Icon name="download" /> Word</button>
        <button className="btn" disabled={busy} onClick={() => void mediaCtl.exportPlan('pdf')}><Icon name="download" /> PDF</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => void mediaCtl.exportPlan('pptx')} title="Storyboard as PowerPoint slides"><Icon name="download" /> Slides</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => void mediaCtl.exportPlan('xlsx')} title="Shot list as Excel"><Icon name="download" /> Excel</button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm('Plan a new video? This one stays in My files.')) mediaCtl.resetVideo(); }}><Icon name="plus" /> New</button>
      </div>
      {issues.length > 0 && <ul className="cs-issues" role="note">{issues.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="cs-work cs-work-doc">
        <ol className="cs-sections" aria-label="Scenes">
          {p.scenes.map((sc, k) => (
            <li key={sc.id || k} className={k === i ? 'on' : ''}>
              <button className="cs-sec-btn" onClick={() => mediaCtl.select(k)} aria-current={k === i}><span className="cs-num">{k + 1}</span><span className="cs-sec-name">{sc.heading}</span><small className="muted">{sc.seconds}s</small></button>
              {k === i && <div className="cs-thumb-tools">
                <button className="icon-btn" aria-label="Move up" disabled={k === 0 || busy} onClick={() => mediaCtl.moveScene(k, k - 1)}>↑</button>
                <button className="icon-btn" aria-label="Move down" disabled={k === p.scenes.length - 1 || busy} onClick={() => mediaCtl.moveScene(k, k + 1)}>↓</button>
                <button className="icon-btn" aria-label="Delete scene" disabled={p.scenes.length <= 1 || busy} onClick={() => mediaCtl.removeScene(k)}><Icon name="trash" size={14} /></button>
              </div>}
            </li>
          ))}
          <li><button className="btn btn-ghost btn-sm cs-add" disabled={p.scenes.length >= 40 || busy} onClick={() => mediaCtl.addScene(i)}><Icon name="plus" size={14} /> Add scene</button></li>
        </ol>
        <div className="cs-stage cs-stage-doc"><PlanView p={p} i={i} /></div>
        <SceneEditor p={p} i={i} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ audio */
function Recorder({ onDone }: { onDone: (b: Blob) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null); const [secs, setSecs] = useState(0); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!rec) return; const t = setInterval(() => setSecs((x) => x + 1), 1000); return () => clearInterval(t); }, [rec]);
  const start = async () => {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream); const parts: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(null); onDone(new Blob(parts, { type: r.mimeType || 'audio/webm' })); };
      r.start(1000); setSecs(0); setRec(r);
    } catch { setErr('The microphone could not be used — allow it in the browser, or upload a file instead.'); }
  };
  return <>{rec ? <button className="btn btn-primary" onClick={() => rec.stop()}><Icon name="stop" /> Stop recording ({clock(secs)})</button> : <button className="btn" onClick={() => void start()} disabled={typeof MediaRecorder === 'undefined'}><Icon name="mic" /> Record</button>}{err && <p className="st-err" role="alert">{err}</p>}</>;
}
function AudioPanel() {
  const s = mediaCtl.s; const a = s.audio; const caps = useSnapshot().caps; const busy = !!s.busy;
  const sttOn = caps?.speech?.stt?.configured ?? false;
  const ref = useRef<HTMLInputElement>(null);
  const pick = (f?: File) => { if (f) void mediaCtl.transcribe(f, f.name); };
  return (
    <div className="cs-audio">
      <section className="cs-panel" aria-labelledby="cs-audio-h">
        <div className="cs-panel-head"><h2 id="cs-audio-h">Audio to notes</h2><span className="muted small">Transcribe a recording, then summarise it</span></div>
        {!sttOn && <p className="cs-warn" role="note"><Icon name="alarm" size={14} /> {caps?.speech?.stt?.note ?? 'Transcription needs a speech-to-text service on the NEXUS server (Settings → Voice).'} You can still paste a transcript below.</p>}
        <div className="st-file" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
          <button className="btn" disabled={!sttOn || busy} onClick={() => ref.current?.click()}><Icon name="upload" /> Upload audio</button>
          {sttOn && <Recorder onDone={(b) => void mediaCtl.transcribe(b, `Recording ${new Date().toLocaleString()}`)} />}
          <span className="small muted">MP3, M4A, WAV, WebM, OGG or MP4 · up to {MAX_AUDIO / 1024 / 1024} MB · sent to the transcription service, not stored</span>
          <input ref={ref} type="file" hidden accept="audio/*,video/mp4,video/webm" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {!a && <PasteTranscript />}
      </section>
      {a && (
        <div className="cs-audio-grid">
          <section className="cs-panel">
            <div className="cs-panel-head"><h3>Transcript</h3><span className="muted small">{a.name} · {a.transcript.split(/\s+/).filter(Boolean).length.toLocaleString()} words · check names and numbers</span></div>
            <TranscriptBox text={a.transcript} />
            <div className="cs-actions cs-actions-left">
              <Field label="It is"><select value={a.focus} onChange={(e) => mediaCtl.setFocus(e.target.value as typeof a.focus)}>{AUDIO_FOCUS.map((f) => <option key={f} value={f}>{f === 'general' ? 'a recording' : `a ${f}`}</option>)}</select></Field>
              <button className="btn btn-primary" disabled={busy} onClick={() => void mediaCtl.summarise()}><Icon name="spark" /> {a.summary ? 'Summarise again' : 'Summarise'}</button>
              <button className="btn btn-ghost" onClick={() => void mediaCtl.exportAudio('txt')}><Icon name="download" /> Transcript .txt</button>
              <button className="btn btn-ghost" onClick={() => { if (confirm('Start over with another recording? This one stays in My files.')) mediaCtl.resetAudio(); }}><Icon name="plus" /> New</button>
            </div>
          </section>
          <section className="cs-panel">
            <div className="cs-panel-head"><h3>Summary</h3>{a.summary && <span className="muted small">Written by AI from the transcript only</span>}</div>
            {!a.summary ? <p className="muted">Press “Summarise” for key points, decisions, action items and open questions.</p> : (
              <div className="cs-summary">
                <p><strong>{a.summary.title}</strong></p><p>{a.summary.summary}</p>
                {a.summary.keyPoints.length > 0 && <><h4>Key points</h4><ul>{a.summary.keyPoints.map((x) => <li key={x}>{x}</li>)}</ul></>}
                {a.summary.decisions.length > 0 && <><h4>Decisions</h4><ul>{a.summary.decisions.map((x) => <li key={x}>{x}</li>)}</ul></>}
                {a.summary.actions.length > 0 && <><h4>Action items</h4><table className="cs-stats"><thead><tr><th>Action</th><th>Owner</th><th>Due</th></tr></thead><tbody>{a.summary.actions.map((x, k) => <tr key={k}><td>{x.task}</td><td>{x.owner || '—'}</td><td>{x.due || '—'}</td></tr>)}</tbody></table></>}
                {a.summary.questions.length > 0 && <><h4>Open questions</h4><ul>{a.summary.questions.map((x) => <li key={x}>{x}</li>)}</ul></>}
                <div className="cs-actions cs-actions-left"><button className="btn" disabled={busy} onClick={() => void mediaCtl.exportAudio('docx')}><Icon name="download" /> Word</button><button className="btn" disabled={busy} onClick={() => void mediaCtl.exportAudio('pdf')}><Icon name="download" /> PDF</button></div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
function TranscriptBox({ text }: { text: string }) {
  const [t, setT] = useState(text); useEffect(() => setT(text), [text]);
  return <textarea className="cs-transcript" rows={14} value={t} maxLength={100_000} onChange={(e) => setT(e.target.value)} onBlur={() => { if (t !== text) mediaCtl.setTranscript(t); }} aria-label="Transcript" />;
}
function PasteTranscript() {
  const [t, setT] = useState('');
  return <details className="cs-pastetr"><summary>…or paste a transcript you already have</summary><textarea rows={6} value={t} onChange={(e) => setT(e.target.value)} maxLength={100_000} /><button className="btn btn-sm" disabled={t.trim().length < 20} onClick={() => mediaCtl.useTranscript('Pasted transcript', t.trim())}>Use this transcript</button></details>;
}

export function MediaStudio() {
  useStore(mediaCtl); const s = mediaCtl.s;
  return (
    <div className="cs-maker">
      <div className="cs-seg cs-seg-big" role="tablist" aria-label="Media">
        <button role="tab" aria-selected={s.mode === 'video'} className={s.mode === 'video' ? 'on' : ''} onClick={() => mediaCtl.setMode('video')}><Icon name="play" size={14} /> Video planning</button>
        <button role="tab" aria-selected={s.mode === 'audio'} className={s.mode === 'audio' ? 'on' : ''} onClick={() => mediaCtl.setMode('audio')}><Icon name="mic" size={14} /> Audio to notes</button>
      </div>
      {s.mode === 'video' && <CommandBar busy={!!s.busy} onCommand={(t) => mediaCtl.command(t)} placeholder={s.plan ? 'e.g. “make the hook punchier”, “add a scene about safety”, “show the storyboard”, “export as PDF”' : 'e.g. “write a 60-second reel script about our bakery”'} />}
      <Status busy={s.busy} err={s.error} note={s.note} />
      {s.mode === 'video' ? (s.plan ? <VideoEditor p={s.plan} /> : <VideoBrief />) : <AudioPanel />}
    </div>
  );
}
