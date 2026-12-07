/** Regression: a malformed %-escape in X-File-Name is a client mistake, not a server error. */
import { afterAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../../../server/app';
import { readConfig } from '../../../server/config';
let s: Server;
afterAll(() => s?.close());
describe('/api/files/extract', () => {
  it('reads the file even when X-File-Name has a broken %-escape (was a 500)', async () => {
    const app = createApp(readConfig({ RUNTIME_CONFIG_PATH: '/tmp/nexus-sec-test.json', BUDGET_STORE: 'memory' } as NodeJS.ProcessEnv), { persistRuntime: false });
    s = app.listen(0, '127.0.0.1'); await new Promise((r) => s.once('listening', r));
    const u = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    const r = await fetch(`${u}/api/files/extract`, { method: 'POST', headers: { origin: u, 'content-type': 'application/octet-stream', 'x-file-name': '%E0%A4%A.txt' }, body: 'plain text body for the test' });
    expect(r.status).toBe(200);
    expect((await r.json()).text).toContain('plain text body');
  });
});
