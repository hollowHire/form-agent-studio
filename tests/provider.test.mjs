import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createProvider, extractHTML } from '../lib/provider.mjs';

test('OpenAI-compatible stream handles split packets, planner JSON and complete HTML', async t => {
  let requests = 0;
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    assert.equal(input.model, 'test-model');
    assert.equal(req.headers.authorization, 'Bearer test-key');
    requests++;
    const output = requests === 1 ? JSON.stringify({ title: '专注', summary: '一个番茄钟', features: ['计时'], design: '自然' }) : '<!DOCTYPE html><html><head></head><body>专注<script>let timer=0;</script></body></html>';
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const packet = `data: ${JSON.stringify({ choices: [{ delta: { content: output } }] })}\n\n`;
    res.write(packet.slice(0, 17)); res.write(packet.slice(17));
    res.end('data: [DONE]\n\n');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const provider = createProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'test-key', OPENAI_BASE_URL: `http://127.0.0.1:${server.address().port}`, AI_MODEL: 'test-model' });
  const plan = await provider.plan('番茄钟');
  assert.equal(plan.title, '专注');
  let received = '';
  const html = await provider.build('番茄钟', plan, null, null, delta => { received += delta; });
  assert.match(html, /^<!DOCTYPE html>/);
  assert.equal(html, received);
});

test('provider rejects incomplete documents and invalid configuration', () => {
  assert.throws(() => extractHTML('<div>incomplete</div>'), /完整 HTML/);
  assert.equal(extractHTML('```html\n<!doctype html><html><head></head><body></body></html>\n```').startsWith('<!doctype'), true);
  assert.throws(() => createProvider({ AI_PROVIDER: 'unknown' }), /AI_PROVIDER/);
  assert.throws(() => createProvider({ AI_PROVIDER: 'anthropic' }), /Missing credentials/);
  assert.equal(createProvider({}).mode, 'demo');
});

for (const scenario of ['headers', 'heartbeat', 'partial', 'deadline']) {
  test(`provider bounds ${scenario} stalls and preserves the timeout reason`, async t => {
    const server = http.createServer(async (req, res) => {
      for await (const chunk of req) { /* Drain the request before simulating the provider. */ }
      if (scenario === 'headers') return;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.flushHeaders();
      if (scenario === 'heartbeat') res.write(': ping\n\n');
      if (scenario === 'partial') res.write('data: {"choices":[{"delta":{"content":"<!doctype html>"}}]}\n\n');
      if (scenario === 'deadline') {
        const interval = setInterval(() => res.write('data: {"choices":[{"delta":{"content":"x"}}]}\n\n'), 15);
        res.on('close', () => clearInterval(interval));
      }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    const provider = createProvider({
      AI_PROVIDER: 'openai', OPENAI_API_KEY: 'test-key', OPENAI_BASE_URL: `http://127.0.0.1:${server.address().port}`,
      AI_PLAN_TIMEOUT_MS: '1500', AI_REQUEST_TIMEOUT_MS: '1200', AI_FIRST_TOKEN_TIMEOUT_MS: '1000', AI_IDLE_TIMEOUT_MS: '500',
    });
    const progress = [], chunks = [];
    const start = Date.now();
    const request = ['headers', 'heartbeat'].includes(scenario)
      ? provider.plan('test', null, null, data => progress.push(data))
      : provider.build('test', {}, null, null, text => chunks.push(text), data => progress.push(data));
    await assert.rejects(request, /模型.*超时/);
    assert.ok(Date.now() - start < 4000, 'request must not remain pending');
    assert.equal(progress[0].status, 'connecting');
    if (scenario !== 'headers') assert.ok(progress.some(p => p.status === 'connected'));
    if (['partial', 'deadline'].includes(scenario)) {
      assert.ok(chunks.length > 0, 'first text must be delivered before the stream ends');
      assert.ok(progress.some(p => p.status === 'streaming' && p.chars > 0));
    } else assert.equal(progress.some(p => p.status === 'streaming'), false);
  });
}

test('user cancellation remains distinct from a model timeout', async t => {
  const server = http.createServer(() => {});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const provider = createProvider({ AI_PROVIDER: 'openai', OPENAI_API_KEY: 'test-key', OPENAI_BASE_URL: `http://127.0.0.1:${server.address().port}` });
  const controller = new AbortController();
  const request = provider.plan('test', null, controller.signal);
  controller.abort();
  await assert.rejects(request, /已停止/);
});

for (const mode of ['anthropic', 'openai']) {
  test(`${mode} non-streaming responses support planning, HTML and progress without fake deltas`, async t => {
    let requests = 0;
    const html = '<!doctype html><html><head></head><body>完成</body></html>';
    const server = http.createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      const input = JSON.parse(body);
      assert.equal(input.stream, false);
      assert.equal(mode === 'anthropic' ? req.headers['x-api-key'] : req.headers.authorization, mode === 'anthropic' ? 'test-key' : 'Bearer test-key');
      requests++;
      const text = requests === 1 ? JSON.stringify({ title: '清新页面', summary: '更新配色', features: ['保留交互'], design: '清新' }) : html;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(mode === 'anthropic' ? { content: [{ type: 'text', text }], stop_reason: 'end_turn' } : { choices: [{ message: { content: text }, finish_reason: 'stop' }] }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    const provider = createProvider({ AI_PROVIDER: mode, AI_STREAM: 'false', AI_FIRST_TOKEN_TIMEOUT_MS: '1', ANTHROPIC_API_KEY: 'test-key', OPENAI_API_KEY: 'test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, OPENAI_BASE_URL: `http://127.0.0.1:${server.address().port}/v1` });
    assert.equal(provider.streaming, false);
    const progress = [], chunks = [];
    const plan = await provider.plan('test', null, null, p => progress.push(p));
    assert.equal(plan.title, '清新页面');
    assert.equal(await provider.build('test', plan, null, null, text => chunks.push(text), p => progress.push(p)), html);
    assert.deepEqual(chunks, [html]);
    assert.equal(progress.filter(p => p.status === 'received').length, 2);
    assert.ok(progress.every(p => p.status !== 'streaming' && p.streaming === false));
  });
}
