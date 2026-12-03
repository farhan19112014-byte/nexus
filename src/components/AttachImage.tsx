/**
 * "Attach an image" control for the composers: a button that opens the file picker, and a chip that previews the
 * attached picture with a remove button. Paste (Ctrl+V) and drop are handled by `useImagePaste` on the text field.
 */
import { useRef, useState } from 'react';
import { companion } from '../core/runtime';
import { prepareImage, imageFromTransfer } from '../vision/attach';
import { Icon } from './Icon';
import { useSnapshot } from './hooks';

async function attach(file: Blob & { name?: string }, onError: (m: string) => void) {
  const r = await prepareImage(file);
  if (!r.ok) { onError(r.error); return; }
  if (!companion.attachImage(r.dataUrl, r.name)) onError('The image could not be attached.');
}

/** onPaste / onDrop handlers for a text field: an image in the clipboard or the drop is attached, text pastes normally. */
export function imageInputHandlers(onError: (m: string) => void) {
  return {
    onPaste: (e: React.ClipboardEvent) => { const f = imageFromTransfer(e.clipboardData); if (f) { e.preventDefault(); void attach(f, onError); } },
    onDrop: (e: React.DragEvent) => { const f = imageFromTransfer(e.dataTransfer); if (f) { e.preventDefault(); void attach(f, onError); } },
  };
}

export function AttachImage({ onError }: { onError?: (m: string) => void }) {
  const snap = useSnapshot();
  const file = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const report = (m: string) => { setErr(m); onError?.(m); };
  const a = snap.attachment;
  return (
    <>
      <button type="button" className="attach-btn" onClick={() => file.current?.click()} aria-label="Attach an image or screenshot" title="Attach an image or screenshot (or paste one)" data-testid="attach-image">
        <Icon name="image" />
      </button>
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif" hidden data-testid="attach-input"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; setErr(null); if (f) void attach(f, report); }} />
      {a && (
        <span className="attach-chip" data-testid="attach-chip">
          <img src={a.dataUrl} alt="" />
          <span className="attach-name">{a.name}</span>
          <button type="button" className="link" onClick={() => companion.clearAttachment()} aria-label={`Remove the attached image ${a.name}`}><Icon name="close" size={14} /></button>
        </span>
      )}
      {err && !a && <span className="attach-err small" role="alert">{err}</span>}
    </>
  );
}
