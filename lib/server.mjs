import http from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { Store } from './store.mjs';
import { createProvider } from './provider.mjs';
import { Runner } from './runner.mjs';
import { seedVersion } from './demo.mjs';
import { catalog, getTemplate, templateVersion, templatePreview, templateThumbnail } from './templates.mjs';
import { PREVIEW_CSP, bootstrapSource, standaloneHTML } from './sandbox.mjs';
import { publicPage, publicApplication, unavailablePage } from './publication.mjs';
import { reviewVersion, comparisonPreview } from './review.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const parentCSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/home.js', ['home.js', 'text/javascript; charset=utf-8']],
  ['/sharing.js', ['sharing.js', 'text/javascript; charset=utf-8']],
  ['/comparison.js', ['comparison.js', 'text/javascript; charset=utf-8']],
  ['/publication.js', ['publication.js', 'text/javascript; charset=utf-8']],
  ['/publication.css', ['publication.css', 'text/css; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/icon.svg', ['icon.svg', 'image/svg+xml']],
]);

class HTTPError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function body(req, limit = 20_000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HTTPError(413, '请求内容过大。');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected object');
    return value;
  }
  catch { throw new HTTPError(400, '请求不是有效的 JSON。'); }
}

export function createApp(options = {}) {
  const store = new Store(options.dataPath || resolve(process.env.DATA_DIR || resolve(root, 'data'), 'studio.sqlite'));
  const provider = options.provider || createProvider();
  const runner = new Runner(store, provider);
  const sessionLimit = options.sessionLimit ?? Number(process.env.SESSION_DAILY_LIMIT || (provider.mode === 'demo' ? 100 : 8));
  const globalLimit = options.globalLimit ?? Number(process.env.GLOBAL_DAILY_LIMIT || (provider.mode === 'demo' ? 1000 : 40));
  const concurrency = Number(process.env.MAX_CONCURRENT_RUNS || 2);
  const publicOrigin = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
  const traffic = new Map();

  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', parentCSP);
    const json = (value, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      if (req.method === 'GET' && path === '/healthz') return json({ ok: true });
      if (req.method === 'GET' && staticFiles.has(path)) {
        const [name, type] = staticFiles.get(path);
        res.writeHead(200, { 'Content-Type': type });
        return res.end(readFileSync(resolve(root, 'public', name)));
      }
      const publishedMatch = path.match(/^\/p\/([a-f0-9]{48})(\/app)?$/);
      if (publishedMatch && req.method === 'GET') {
        const published = store.published(publishedMatch[1]);
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        if (!published) {
          res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end(unavailablePage());
        }
        if (publishedMatch[2]) res.setHeader('Content-Security-Policy', PREVIEW_CSP + "; frame-ancestors 'self'");
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(publishedMatch[2] ? publicApplication(published) : publicPage(published));
      }
      if (!path.startsWith('/api/')) throw new HTTPError(404, '页面不存在。');
      const address = req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      if (traffic.size > 2000) for (const [key, entry] of traffic) if (entry.until <= now) traffic.delete(key);
      const bucket = traffic.get(address);
      if (!bucket || bucket.until <= now) traffic.set(address, { until: now + 60_000, count: 1 });
      else if (++bucket.count > 240) throw new HTTPError(429, '请求过于频繁，请稍后再试。');

      let owner = req.headers.cookie?.match(/(?:^|;\s*)form_session=([a-f0-9]{64})(?:;|$)/)?.[1];
      if (!owner) {
        owner = randomBytes(32).toString('hex');
        const secure = publicOrigin?.startsWith('https://') ? '; Secure' : '';
        res.setHeader('Set-Cookie', `form_session=${owner}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`);
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        const expectedOrigin = publicOrigin || `http://${req.headers.host}`;
        if ((req.headers.origin && req.headers.origin !== expectedOrigin) || req.headers['sec-fetch-site'] === 'cross-site') throw new HTTPError(403, '请求来源不匹配。');
        if (!req.headers['content-type']?.startsWith('application/json')) throw new HTTPError(415, '请使用 application/json。');
      }

      if (path === '/api/config' && req.method === 'GET') {
        const usage = store.usage(owner);
        return json({ provider: provider.mode, model: provider.model, streaming: provider.streaming !== false, sessionLimit, remaining: Math.max(0, sessionLimit - usage.session) });
      }
      if (path === '/api/templates' && req.method === 'GET') return json(catalog);
      const templateMatch = path.match(/^\/api\/templates\/([a-z0-9-]+)\/(preview|thumbnail)$/);
      if (templateMatch && req.method === 'GET') {
        const template = getTemplate(templateMatch[1]);
        if (!template) throw new HTTPError(404, '模板不存在。');
        if (templateMatch[2] === 'thumbnail') {
          res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
          return res.end(templateThumbnail(template));
        }
        res.setHeader('Content-Security-Policy', PREVIEW_CSP + "; frame-ancestors 'self'");
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(templatePreview(template));
      }
      if (path === '/api/projects' && req.method === 'GET') {
        if (!store.list(owner).length) {
          const project = store.create(owner, 'Quiet Things · 家居选物');
          store.saveVersion(project.id, seedVersion());
        }
        return json(store.list(owner));
      }
      if (path === '/api/projects' && req.method === 'POST') {
        if (store.list(owner).length >= 30) throw new HTTPError(429, '作品数量已达上限（30 个）。');
        const input = await body(req);
        const title = typeof input.title === 'string' ? input.title.trim().slice(0, 80) : '未命名作品';
        if (input.templateId !== undefined) {
          if (typeof input.templateId !== 'string') throw new HTTPError(400, '模板标识无效。');
          const template = getTemplate(input.templateId);
          if (!template) throw new HTTPError(404, '模板不存在。');
          const projectTitle = typeof input.title === 'string' && title ? title : template.title;
          return json(store.createFromTemplate(owner, projectTitle, templateVersion(template, projectTitle)), 201);
        }
        return json(store.create(owner, title || '未命名作品'), 201);
      }

      const projectMatch = path.match(/^\/api\/projects\/([a-f0-9-]+)(?:\/(generate|restore|export|preview|data|publication|review|comparison-preview)(?:\/([^/]+))?)?$/);
      if (projectMatch) {
        const [, id, action, keyPart] = projectMatch;
        if (!store.owns(id, owner)) throw new HTTPError(404, '作品不存在。');
        if (!action && req.method === 'GET') return json(store.project(id, owner));
        if (['review', 'comparison-preview'].includes(action) && req.method === 'GET') {
          const project = store.project(id, owner);
          const version = store.version(id, url.searchParams.get('version') || project.active_version);
          if (!version) throw new HTTPError(404, '版本不存在。');
          if (action === 'comparison-preview') {
            res.setHeader('Content-Security-Policy', PREVIEW_CSP + "; frame-ancestors 'self'");
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(comparisonPreview(version.html));
          }
          const prior = project.versions.find(v => v.number < version.number);
          const baseId = url.searchParams.get('before') || version.plan.buildReview?.baseVersionId || prior?.id;
          const before = baseId ? store.version(id, baseId) : null;
          if (baseId && !before) throw new HTTPError(404, '对比版本不存在。');
          const review = reviewVersion(version.html, before, version.plan.buildReview?.request);
          return json({ ...review, number: version.number, versionId: version.id, comparisonBasis: url.searchParams.has('before') ? 'selected' : version.plan.buildReview?.baseVersionId ? 'build-base' : prior ? 'adjacent' : 'initial', summary: version.summary });
        }
        if (action === 'publication') {
          const info = () => { const result = store.publicationInfo(id); return result ? { ...result, path: `/p/${result.id}` } : null; };
          if (req.method === 'GET') return json(info());
          if (req.method === 'POST') {
            const input = await body(req);
            const project = store.project(id, owner);
            const versionId = input.versionId ?? project.active_version;
            if (typeof versionId !== 'string') throw new HTTPError(400, '请先生成可分享的版本。');
            const result = store.publish(id, versionId, randomBytes(24).toString('hex'));
            if (!result) throw new HTTPError(404, '版本不存在。');
            return json(info(), 201);
          }
          if (req.method === 'DELETE') { store.unpublish(id); return json({ ok: true }); }
        }
        if (action === 'generate' && req.method === 'POST') {
          const input = await body(req);
          const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
          if (prompt.length < 2 || prompt.length > 4000) throw new HTTPError(400, '请输入 2–4000 字的需求。');
          if (typeof input.requestId !== 'string' || !/^[\w-]{8,80}$/.test(input.requestId)) throw new HTTPError(400, '请求标识无效。');
          const prior = store.priorRequest(id, input.requestId);
          if (prior) return json({ runId: prior.id, status: prior.status }, 200);
          if (runner.busy(id)) throw new HTTPError(409, '此作品正在生成，请等待或停止后再试。');
          if (runner.active.size >= concurrency) throw new HTTPError(429, '当前生成任务较多，请稍后再试。');
          const usage = store.usage(owner);
          if (usage.session >= sessionLimit) throw new HTTPError(429, '今天的体验次数已用完，请明天再来。');
          if (usage.global >= globalLimit) throw new HTTPError(429, '本站今日生成额度已用完。');
          const project = store.project(id, owner);
          const runId = store.createRun(id, owner, prompt, input.requestId);
          runner.start(runId, project, prompt);
          return json({ runId, status: 'running' }, 202);
        }
        if (action === 'restore' && req.method === 'POST') {
          if (runner.busy(id)) throw new HTTPError(409, '请先停止当前生成，再切换版本。');
          const input = await body(req);
          if (typeof input.versionId !== 'string') throw new HTTPError(400, '请选择版本。');
          const version = store.restore(id, input.versionId);
          if (!version) throw new HTTPError(404, '版本不存在。');
          return json(store.project(id, owner));
        }
        if (['preview', 'export'].includes(action) && req.method === 'GET') {
          const project = store.project(id, owner);
          const version = url.searchParams.get('version') ? store.version(id, url.searchParams.get('version')) : project.active;
          if (!version) throw new HTTPError(404, '尚未生成可预览的版本。');
          let html;
          if (action === 'preview') {
            const token = url.searchParams.get('token') || '';
            if (!/^[a-f0-9]{32}$/.test(token)) throw new HTTPError(400, '预览标识无效。');
            html = version.html.replace(/<head\b[^>]*>/i, head => `${head}<script>${bootstrapSource({ token })}</script>`);
          } else {
            html = standaloneHTML(version.html, project.id);
            res.setHeader('Content-Disposition', `attachment; filename="form-app-v${version.number}.html"`);
          }
          res.setHeader('Content-Security-Policy', PREVIEW_CSP + "; frame-ancestors 'self'");
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end(html);
        }
        if (action === 'data' && keyPart) {
          let key;
          try { key = decodeURIComponent(keyPart); } catch { throw new HTTPError(400, '数据键无效。'); }
          if (!/^[\w.-]{1,64}$/.test(key)) throw new HTTPError(400, '数据键应为 1–64 位字母、数字或 ._-。');
          if (req.method === 'GET') return json({ value: store.getData(id, key) });
          if (req.method === 'PUT') {
            const input = await body(req, 64_000);
            if (!Object.hasOwn(input, 'value')) throw new HTTPError(400, '缺少 value。');
            store.setData(id, key, input.value);
            return json({ value: input.value });
          }
        }
      }

      const runMatch = path.match(/^\/api\/runs\/([a-f0-9-]+)\/(events|cancel)$/);
      if (runMatch) {
        const [, runId, action] = runMatch;
        const run = store.run(runId, owner);
        if (!run) throw new HTTPError(404, '生成任务不存在。');
        if (action === 'cancel' && req.method === 'POST') { runner.cancel(runId); return json({ ok: true }); }
        if (action === 'events' && req.method === 'GET') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
          res.write(': connected\n\n');
          const rawAfter = Number(req.headers['last-event-id'] || url.searchParams.get('after') || 0);
          const after = Number.isFinite(rawAfter) && rawAfter >= 0 ? rawAfter : 0;
          const write = event => res.write(`id: ${event.seq}\nevent: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
          for (const event of store.events(runId, after)) write(event);
          if (run.status !== 'running') return res.end();
          const unsubscribe = runner.subscribe(runId, event => { write(event); if (['complete', 'failed'].includes(event.type)) res.end(); });
          const timer = setInterval(() => res.write(': heartbeat\n\n'), 15000);
          res.on('close', () => { clearInterval(timer); unsubscribe(); });
          return;
        }
      }
      throw new HTTPError(404, '接口不存在。');
    } catch (error) {
      if (res.headersSent) return res.end();
      if (!error.status) console.error('Request failed:', error.message);
      json({ error: error.status ? error.message : '服务暂时不可用，请稍后重试。' }, error.status || 500);
    }
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  return {
    server, store, runner, provider,
    async close() {
      await runner.close();
      const closed = new Promise(resolve => server.listening ? server.close(resolve) : resolve());
      server.closeAllConnections();
      await closed;
      store.close();
    },
  };
}
