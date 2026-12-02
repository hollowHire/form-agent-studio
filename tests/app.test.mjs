import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../lib/server.mjs';
import { Store } from '../lib/store.mjs';
import { validateHTML, standaloneHTML } from '../lib/sandbox.mjs';
import { demoPlan, renderDemo, seedVersion } from '../lib/demo.mjs';

const demo = { mode: 'demo', model: 'offline' };
async function setup(t, options = {}) {
  const app = createApp({ dataPath: ':memory:', provider: demo, ...options });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  async function request(path, { method = 'GET', value, headers = {}, anonymous = false } = {}) {
    const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(!anonymous && cookie ? { cookie } : {}), ...headers }, body: value === undefined ? undefined : JSON.stringify(value) });
    if (!anonymous && response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
    const content = await response.text();
    return { status: response.status, headers: response.headers, text: content, json: response.headers.get('content-type')?.includes('application/json') ? JSON.parse(content) : null };
  }
  const initial = (await request('/api/projects')).json[0];
  return { app, request, project: initial };
}
const generate = (request, id, prompt, requestId = crypto.randomUUID()) => request(`/api/projects/${id}/generate`, { method: 'POST', value: { prompt, requestId } });

test('anonymous workspaces isolate projects, versions, data and run events', async t => {
  const { request, project } = await setup(t);
  assert.equal((await request(`/api/projects/${project.id}`)).status, 200);
  for (const suffix of ['', '/export', '/data/cart', '/preview?token=' + 'a'.repeat(32)]) {
    assert.equal((await request(`/api/projects/${project.id}${suffix}`, { anonymous: true })).status, 404);
  }
  const run = await generate(request, project.id, '创建待办任务');
  assert.equal(run.status, 202);
  assert.equal((await request(`/api/runs/${run.json.runId}/events`, { anonymous: true })).status, 404);
});

test('generation produces versions; duplicate requests are idempotent; SSE supports replay', async t => {
  const { request, project } = await setup(t);
  const requestId = crypto.randomUUID();
  const run = await generate(request, project.id, '创建待办任务', requestId);
  const again = await generate(request, project.id, '创建待办任务', requestId);
  assert.equal(again.json.runId, run.json.runId);
  const events = await request(`/api/runs/${run.json.runId}/events`);
  assert.match(events.text, /event: plan/);
  assert.match(events.text, /event: complete/);
  const ids = [...events.text.matchAll(/^id: (\d+)$/gm)].map(x => Number(x[1]));
  const replay = await request(`/api/runs/${run.json.runId}/events?after=${ids.at(-2)}`);
  assert.doesNotMatch(replay.text, /event: plan/);
  assert.match(replay.text, /event: complete/);
  const result = (await request(`/api/projects/${project.id}`)).json;
  assert.equal(result.versions.length, 2);
  assert.match(result.active.html, /daylight/);
  assert.equal(result.messages.filter(m => m.role === 'user').length, 1);
  const prior = result.versions[1];
  await request(`/api/projects/${project.id}/restore`, { method: 'POST', value: { versionId: prior.id } });
  const restored = (await request(`/api/projects/${project.id}`)).json;
  assert.equal(restored.active.id, prior.id);
  assert.equal(restored.versions.length, 2);
  await generate(request, project.id, '把主题改为绿色');
  const next = (await request(`/api/projects/${project.id}`)).json;
  assert.equal(next.active.number, 3);
  assert.equal(next.active.plan.kind, 'shop');
  assert.equal(next.active.plan.buildReview.baseVersionId, prior.id);
  assert.equal(next.active.plan.buildReview.baseNumber, 1, 'restoring v1 then editing must compare against v1, not v2');
});

test('persistent storage survives restart and marks unfinished jobs interrupted', () => {
  const dir = mkdtempSync(join(tmpdir(), 'form-test-'));
  try {
    const path = join(dir, 'data.sqlite');
    let store = new Store(path);
    const p = store.create('owner');
    store.saveVersion(p.id, seedVersion());
    store.setData(p.id, 'cart', { 1: 2, note: '中文数据' });
    const runId = store.createRun(p.id, 'owner', 'pending', 'request-id');
    store.close();
    store = new Store(path);
    assert.deepEqual(store.getData(p.id, 'cart'), { 1: 2, note: '中文数据' });
    assert.equal(store.project(p.id, 'owner').versions.length, 1);
    assert.equal(store.run(runId, 'owner').status, 'interrupted');
    assert.equal(store.events(runId).at(-1).type, 'failed');
    store.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('failed validation preserves the last working version and emits failure', async t => {
  let repairs = 0;
  const provider = { mode: 'test', model: 'test', async plan() { return { title: 'Broken', summary: 'test', features: [] }; }, async build() { return '<html><head></head><body><script>const = broken</script></body></html>'; }, async repair(html) { repairs++; return html; } };
  const { request, project } = await setup(t, { provider });
  const before = (await request(`/api/projects/${project.id}`)).json;
  const run = await generate(request, project.id, '创建一个应用');
  const events = await request(`/api/runs/${run.json.runId}/events`);
  assert.match(events.text, /event: failed/);
  assert.equal(repairs, 1);
  const after = (await request(`/api/projects/${project.id}`)).json;
  assert.equal(after.active_version, before.active_version);
  assert.equal(after.versions.length, 1);
});

test('model connection progress is replayed and a provider timeout preserves the current version', async t => {
  const provider = {
    mode: 'openai', model: 'local-timeout-test',
    async plan(prompt, current, signal, progress) {
      progress({ status: 'connecting', chars: 0, waitLimitMs: 45000 });
      progress({ status: 'connected', chars: 0, waitLimitMs: 45000 });
      throw new Error('模型响应超时：等待 45 秒仍未收到需求规划内容，请稍后重试。');
    },
  };
  const { request, project } = await setup(t, { provider });
  const before = (await request(`/api/projects/${project.id}`)).json;
  const run = await generate(request, project.id, '改下UI，更清新一些');
  const events = await request(`/api/runs/${run.json.runId}/events`);
  assert.match(events.text, /event: progress/);
  assert.match(events.text, /"status":"connecting"/);
  assert.match(events.text, /"status":"connected"/);
  assert.match(events.text, /"phase":"plan","at":\d+/);
  assert.match(events.text, /event: failed/);
  const result = (await request(`/api/projects/${project.id}`)).json;
  assert.equal(result.run.status, 'failed');
  assert.match(result.run.error, /45 秒/);
  assert.equal(result.active.id, before.active.id);
  assert.equal(result.versions.length, 1);
  assert.match(result.messages.at(-1).content, /本次构建未完成/);
});

test('unchanged model output does not create a fake new version and failure survives reload', async t => {
  const provider = { mode: 'test', model: 'no-op', async plan(prompt, current) { return current.plan; }, async build(prompt, plan, current) { return current.html; } };
  const { request, project } = await setup(t, { provider });
  const run = await generate(request, project.id, '修改页面配色');
  assert.match((await request(`/api/runs/${run.json.runId}/events`)).text, /未保存重复版本/);
  const result = (await request(`/api/projects/${project.id}`)).json;
  assert.equal(result.active_version, project.active_version);
  assert.equal(result.versions.length, 1);
  assert.equal(result.run.status, 'failed');
  assert.equal(result.messages.filter(m => m.role === 'system' && m.content.includes('未保存重复版本')).length, 1);
});

test('version comparison reports the build base and keeps previews isolated and owner-only', async t => {
  const { request, project } = await setup(t);
  await request(`/api/projects/${project.id}/data/private`, { method: 'PUT', value: { value: 'not-in-comparison' } });
  await generate(request, project.id, '创建待办任务');
  const current = (await request(`/api/projects/${project.id}`)).json.active;
  const review = await request(`/api/projects/${project.id}/review?version=${current.id}`);
  assert.equal(review.json.baseVersionId, project.active_version);
  assert.equal(review.json.comparisonBasis, 'build-base');
  assert.equal(review.json.request, '创建待办任务');
  assert.ok(review.json.changed);
  const preview = await request(`/api/projects/${project.id}/comparison-preview?version=${current.id}`);
  assert.match(preview.text, /const data=new Map/);
  assert.doesNotMatch(preview.text, /not-in-comparison|parent.postMessage/);
  assert.match(preview.headers.get('content-security-policy'), /connect-src 'none'/);
  for (const path of [`review?version=${current.id}`, `comparison-preview?version=${current.id}`]) assert.equal((await request(`/api/projects/${project.id}/${path}`, { anonymous: true })).status, 404);
  const other = (await request('/api/projects', { method: 'POST', value: { templateId: 'studio-portfolio' } })).json;
  assert.equal((await request(`/api/projects/${project.id}/review?version=${other.active.id}`)).status, 404);
  assert.equal((await request(`/api/projects/${project.id}/review?version=${current.id}&before=${other.active.id}`)).status, 404);
});

test('cancellation aborts the provider and the project can generate again', async t => {
  const provider = { mode: 'test', model: 'test', plan(prompt, current, signal) { return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })); } };
  const { request, project } = await setup(t, { provider });
  const run = await generate(request, project.id, '创建一个应用');
  assert.equal((await generate(request, project.id, '另一个需求')).status, 409);
  const restore = await request(`/api/projects/${project.id}/restore`, { method: 'POST', value: { versionId: project.active_version } });
  assert.equal(restore.status, 409);
  await request(`/api/runs/${run.json.runId}/cancel`, { method: 'POST', value: {} });
  const events = await request(`/api/runs/${run.json.runId}/events`);
  assert.match(events.text, /event: failed/);
  assert.equal((await request(`/api/projects/${project.id}`)).json.run.status, 'cancelled');
  assert.equal((await generate(request, project.id, '重新生成')).status, 202);
});

test('input limits, quotas, CSRF checks and preview policy are enforced', async t => {
  const { request, project } = await setup(t, { sessionLimit: 1 });
  const entry = await request('/');
  const sandbox = entry.text.match(/<iframe[^>]*sandbox="([^"]+)"/)?.[1].split(' ') || [];
  assert.ok(sandbox.includes('allow-scripts'));
  assert.ok(sandbox.includes('allow-forms'), 'generated apps need submit events for JavaScript forms');
  assert.ok(!sandbox.includes('allow-same-origin'));
  assert.equal((await generate(request, project.id, 'a')).status, 400);
  assert.equal((await generate(request, project.id, 'x'.repeat(4001))).status, 400);
  assert.equal((await request('/api/projects', { method: 'POST', value: null })).status, 400);
  assert.equal((await request('/api/projects', { method: 'POST', value: [] })).status, 400);
  assert.equal((await request('/api/projects', { method: 'POST', value: {}, headers: { origin: 'https://attacker.invalid' } })).status, 403);
  await generate(request, project.id, '创建待办任务');
  assert.equal((await generate(request, project.id, '创建待办任务')).status, 429);
  const preview = await request(`/api/projects/${project.id}/preview?token=${'a'.repeat(32)}`);
  assert.match(preview.headers.get('content-security-policy'), /connect-src 'none'/);
  assert.match(preview.headers.get('content-security-policy'), /form-action 'none'/);
  assert.match(preview.text, /window.atomStore=/);
  const exported = await request(`/api/projects/${project.id}/export`);
  assert.match(exported.headers.get('content-disposition'), /attachment/);
  assert.match(exported.text, /Content-Security-Policy/);
  assert.match(exported.text, /localStorage/);
  const save = await request(`/api/projects/${project.id}/data/test`, { method: 'PUT', value: { value: { message: '持久化中文 🍅' } } });
  assert.equal(save.status, 200);
  assert.equal((await request(`/api/projects/${project.id}/data/test`)).json.value.message, '持久化中文 🍅');
  assert.equal((await request(`/api/projects/${project.id}/data/invalid%20key`, { method: 'PUT', value: { value: 1 } })).status, 400);
});

test('all offline templates have valid scripts; malformed scripts and unsupported dependencies fail', () => {
  for (const prompt of ['待办任务', '个人记账', '家居商店']) assert.deepEqual(validateHTML(renderDemo(demoPlan(prompt))), []);
  assert.throws(() => demoPlan('造一艘宇宙飞船'), /离线引擎仅支持/);
  assert.ok(validateHTML('<html><head></head><body><script>const = 1</script></body></html>').length);
  assert.ok(validateHTML('<html><head></head><body><script src="https://external.invalid/x.js"></script></body></html>').length);
  assert.ok(validateHTML('<html><head></head><body><script>localStorage.getItem("x")</script></body></html>').length);
  assert.match(standaloneHTML(seedVersion().html, 'test'), /formBridge|window.atomStore/);
});

test('template discovery, safe interactive previews and project creation require no generation credits', async t => {
  const { request, app } = await setup(t, { sessionLimit: 0 });
  const catalog = (await request('/api/templates')).json;
  assert.equal(catalog.length, 6);
  for (const template of catalog) {
    assert.equal(Object.hasOwn(template, 'html'), false);
    const preview = await request(`/api/templates/${template.id}/preview`);
    assert.equal(preview.status, 200);
    assert.match(preview.text, /window.atomStore/);
    assert.match(preview.headers.get('content-security-policy'), /connect-src 'none'/);
    assert.match(preview.headers.get('content-security-policy'), /form-action 'none'/);
    const thumbnail = await request(`/api/templates/${template.id}/thumbnail`);
    assert.equal(thumbnail.status, 200);
    assert.match(thumbnail.headers.get('content-type'), /image\/svg\+xml/);
  }
  const before = (await request('/api/projects')).json.length;
  assert.equal((await request('/api/projects', { method: 'POST', value: { templateId: 'invalid' } })).status, 404);
  assert.equal((await request('/api/projects', { method: 'POST', value: { templateId: 7 } })).status, 400);
  assert.equal((await request('/api/projects')).json.length, before);
  const created = await request('/api/projects', { method: 'POST', value: { templateId: 'studio-portfolio', title: '我的作品集' } });
  assert.equal(created.status, 201);
  assert.equal(created.json.title, '我的作品集');
  assert.equal(created.json.active.provider, 'template');
  assert.equal(created.json.active.plan.templateId, 'studio-portfolio');
  assert.equal(created.json.active.number, 1);
  assert.equal(created.json.run, null);
  const listed = (await request('/api/projects')).json.find(p => p.id === created.json.id);
  assert.equal(listed.template_id, 'studio-portfolio');
  assert.equal(listed.active_number, 1);
  assert.equal(app.store.db.prepare('SELECT count(*) AS n FROM runs').get().n, 0);
});

test('each template copy owns separate versions and application data, and customization receives its source', async t => {
  let seen;
  const provider = {
    mode: 'test', model: 'test',
    async plan(prompt, current) {
      seen = { prompt, current };
      return { ...current.plan, summary: '新增品牌标题' };
    },
    async build(prompt, plan, current) { return current.html.replace('FRAME / STUDIO', 'HUANG / DESIGN'); },
  };
  const { request } = await setup(t, { provider });
  const first = (await request('/api/projects', { method: 'POST', value: { templateId: 'studio-portfolio' } })).json;
  const second = (await request('/api/projects', { method: 'POST', value: { templateId: 'studio-portfolio' } })).json;
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.active.id, second.active.id);
  await request(`/api/projects/${first.id}/data/savedWorks`, { method: 'PUT', value: { value: [1] } });
  assert.equal((await request(`/api/projects/${second.id}/data/savedWorks`)).json.value, null);
  const run = await generate(request, first.id, '只把品牌标题改为 HUANG / DESIGN');
  const events = await request(`/api/runs/${run.json.runId}/events`);
  assert.match(events.text, /event: complete/);
  assert.match(seen.current.html, /FRAME \/ STUDIO/);
  assert.equal(seen.current.plan.templateId, 'studio-portfolio');
  assert.match(seen.prompt, /HUANG/);
  const changed = (await request(`/api/projects/${first.id}`)).json;
  assert.equal(changed.versions.length, 2);
  assert.match(changed.active.html, /HUANG \/ DESIGN/);
  await request(`/api/projects/${first.id}/restore`, { method: 'POST', value: { versionId: first.active.id } });
  assert.match((await request(`/api/projects/${first.id}`)).json.active.html, /FRAME \/ STUDIO/);
  assert.deepEqual((await request(`/api/projects/${first.id}/data/savedWorks`)).json.value, [1]);
  assert.equal((await request(`/api/projects/${second.id}`)).json.versions.length, 1);
});

test('share links pin a version, exclude owner data, and require ownership to update or revoke', async t => {
  const { request, app, project } = await setup(t, { sessionLimit: 0 });
  assert.equal((await request(`/api/projects/${project.id}/publication`)).json, null);
  await request(`/api/projects/${project.id}/data/private-note`, { method: 'PUT', value: { value: 'owner-only-record' } });
  const shared = await request(`/api/projects/${project.id}/publication`, { method: 'POST', value: { versionId: project.active_version } });
  assert.equal(shared.status, 201);
  assert.match(shared.json.path, /^\/p\/[a-f0-9]{48}$/);
  const link = shared.json.path;
  const visitor = await request(link, { anonymous: true });
  assert.equal(visitor.status, 200);
  assert.equal(visitor.headers.get('set-cookie'), null, 'public viewing must not initialize an author workspace');
  assert.match(visitor.headers.get('x-robots-tag'), /noindex/);
  assert.match(visitor.text, /sandbox="allow-scripts allow-forms"/);
  const application = await request(link + '/app', { anonymous: true });
  assert.equal(application.status, 200);
  assert.match(application.text, /window.atomStore/);
  assert.match(application.headers.get('content-security-policy'), /connect-src 'none'/);
  for (const text of [visitor.text, application.text]) {
    assert.ok(!text.includes('owner-only-record'));
    assert.ok(!text.includes(project.owner));
  }
  for (const method of ['POST', 'DELETE']) assert.equal((await request(`/api/projects/${project.id}/publication`, { method, value: {}, anonymous: true })).status, 404);
  const next = app.store.saveVersion(project.id, { ...seedVersion(), html: seedVersion().html.replace('quiet things', 'SHARED NEXT VERSION') });
  assert.equal((await request(link + '/app', { anonymous: true })).text, application.text, 'new builds do not automatically change the shared snapshot');
  const updated = await request(`/api/projects/${project.id}/publication`, { method: 'POST', value: { versionId: next.id } });
  assert.equal(updated.json.path, link, 'explicit updates retain the link');
  assert.equal(updated.json.number, 2);
  assert.match((await request(link + '/app', { anonymous: true })).text, /SHARED NEXT VERSION/);
  const other = (await request('/api/projects', { method: 'POST', value: { templateId: 'studio-portfolio' } })).json;
  assert.equal((await request(`/api/projects/${project.id}/publication`, { method: 'POST', value: { versionId: other.active.id } })).status, 404);
  await request(`/api/projects/${project.id}/publication`, { method: 'DELETE', value: {} });
  assert.equal((await request(link, { anonymous: true })).status, 404);
  assert.equal((await request(link + '/app', { anonymous: true })).status, 404);
  assert.equal((await request(`/api/projects/${project.id}`)).json.versions.length, 2);
  assert.equal(app.store.db.prepare('SELECT count(*) AS n FROM runs').get().n, 0);
});

test('published snapshots survive database reopen and revoked links remain unavailable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'form-share-test-'));
  try {
    const path = join(dir, 'studio.sqlite');
    let store = new Store(path);
    const project = store.create('author');
    const version = store.saveVersion(project.id, seedVersion());
    const id = 'a'.repeat(48);
    store.publish(project.id, version.id, id);
    store.close();
    store = new Store(path);
    assert.equal(store.published(id).html, version.html);
    assert.equal(store.publicationInfo(project.id).number, 1);
    store.unpublish(project.id);
    store.close();
    store = new Store(path);
    assert.equal(store.published(id), null);
    assert.equal(store.project(project.id, 'author').active.id, version.id);
    store.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
