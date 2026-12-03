/** Browser side of the studios: calls to the NEXUS server (keys stay there) and file downloads. */
import { API_BASE, WEB_DEMO } from '../webDemo';
import type { DocFormat, DocSpec } from '../../shared/docSpec';
import { fileNameFor } from '../../shared/docSpec';

export class StudioError extends Error { constructor(m: string, public code = 'error') { super(m); } }
const noServer = () => new StudioError('The studios need the NEXUS server (this is the offline web demo).', 'offline');

export async function studioPost<T>(path: string, body: unknown, timeoutMs = 120_000): Promise<T> {
  if (WEB_DEMO) throw noServer();
  let r: Response;
  try { r = await fetch(`${API_BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) }); }
  catch (e) { throw new StudioError((e as Error).name === 'TimeoutError' ? 'The NEXUS server did not answer in time.' : 'Could not reach the NEXUS server.', 'network'); }
  const j = await r.json().catch(() => ({})) as { error?: string; code?: string; issues?: string[] };
  if (!r.ok) throw new StudioError(`${j.error ?? `Request failed (${r.status})`}${j.issues?.length ? ` — ${j.issues[0]}` : ''}`, j.code);
  return j as T;
}

export interface Extracted { kind: string; name: string; bytes: number; text: string; tables: { name: string; rows: string[][] }[]; pages: number | null; truncated: boolean; warnings: string[] }
export async function extract(file: File): Promise<Extracted> {
  if (WEB_DEMO) throw noServer();
  if (file.size > 10 * 1024 * 1024) throw new StudioError('That file is larger than 10 MB.');
  let r: Response;
  try { r = await fetch(`${API_BASE}/api/files/extract`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) }, body: file, signal: AbortSignal.timeout(90_000) }); }
  catch { throw new StudioError('Could not reach the NEXUS server.', 'network'); }
  const j = await r.json().catch(() => ({})) as Extracted & { error?: string };
  if (!r.ok) throw new StudioError(j.error ?? `The file could not be read (${r.status}).`);
  return j;
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A document description → a real file download (built by the server). */
export async function download(format: DocFormat, doc: DocSpec) {
  if (WEB_DEMO) throw noServer();
  const r = await fetch(`${API_BASE}/api/files/create`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ format, doc }), signal: AbortSignal.timeout(60_000) });
  if (!r.ok) { const j = await r.json().catch(() => ({})) as { error?: string; issues?: string[] }; throw new StudioError(`${j.error ?? 'The file could not be created.'}${j.issues?.length ? ` — ${j.issues[0]}` : ''}`); }
  saveBlob(await r.blob(), fileNameFor(doc.title, format));
}
