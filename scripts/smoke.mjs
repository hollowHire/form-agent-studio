import assert from 'node:assert/strict';
import { createApp } from '../lib/server.mjs';

let app;
try {
  let base = process.argv[2];
  if (!base) {
    app = createApp({ dataPath: ':memory:', provider: { mode: 'demo', model: 'offline' } });
    await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${app.server.address().port}`;
  }
  const origin = new URL(base).origin;
  for (const [path, type] of [['/healthz', 'application/json'], ['/', 'text/html'], ['/app.js', 'javascript'], ['/home.js', 'javascript'], ['/sharing.js', 'javascript'], ['/comparison.js', 'javascript'], ['/publication.js', 'javascript'], ['/publication.css', 'text/css'], ['/api/templates', 'application/json'], ['/api/config', 'application/json']]) {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, 200, `${path}: HTTP ${response.status}`);
    assert.ok(response.headers.get('content-type')?.includes(type), `${path}: invalid content type`);
    assert.ok(response.headers.get('content-security-policy'), `${path}: missing CSP`);
    const text = await response.text();
    if (path === '/healthz') assert.equal(JSON.parse(text).ok, true);
    if (path === '/api/templates') assert.equal(JSON.parse(text).length, 6);
    if (path === '/') for (const id of ['home-screen', 'template-dialog', 'share-dialog', 'comparison-dialog']) assert.ok(text.includes(`id="${id}"`));
    console.log(`PASS ${path}`);
  }
  console.log(`Smoke checks passed: ${origin}${app ? ' (isolated in-memory instance)' : ''}`);
} catch (error) {
  console.error(`Smoke check failed: ${error.message}`);
  process.exitCode = 1;
} finally { await app?.close(); }
