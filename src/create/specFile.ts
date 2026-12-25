import { DocSpecSchema } from '../../shared/docSpec';
import { StudioError } from '../studios/api';
import { API_BASE, WEB_DEMO } from '../webDemo';

/** a Word/PDF built from a DocSpec through the same server builder as documents */
export async function specFile(spec: unknown, format: 'docx' | 'pdf'): Promise<Blob> {
  const p = DocSpecSchema.safeParse(spec); if (!p.success) throw new StudioError('That file could not be prepared.');
  if (WEB_DEMO) throw new StudioError('Exporting needs the NEXUS server (this is the offline web demo).');
  let r: Response;
  try { r = await fetch(`${API_BASE}/api/files/create`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ format, doc: p.data }), signal: AbortSignal.timeout(90_000) }); }
  catch { throw new StudioError('Could not reach the NEXUS server.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})) as { error?: string }; throw new StudioError(j.error ?? 'The file could not be created.'); }
  return r.blob();
}
