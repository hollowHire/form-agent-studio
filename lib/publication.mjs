import { bootstrapSource } from './sandbox.mjs';

const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function publicPage(publication) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(publication.title)} · FORM</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/publication.css"><script src="/publication.js" defer></script></head><body><header><a href="/" aria-label="FORM 工作室"><img src="/icon.svg" width="24" height="24" alt="">FORM<span>作品预览</span></a><span>${escape(publication.title)} <small>v${publication.number}</small></span><button id="reload-app" type="button">刷新预览</button></header><div class="viewer-note">这是作者分享的页面快照。你输入的数据只保存在当前浏览器，不会写入作者的项目。<span id="viewer-error" role="status"></span></div><main><iframe id="public-app" title="${escape(publication.title)}交互预览" sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer" src="/p/${publication.id}/app"></iframe></main></body></html>`;
}

export function publicApplication(publication) {
  return publication.html.replace(/<head\b[^>]*>/i, head => head + `<script>${bootstrapSource({ token: publication.id })}</script>`);
}

export function unavailablePage() {
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>分享不可用 · FORM</title><link rel="stylesheet" href="/publication.css"></head><body><main class="unavailable"><h1>这个分享已停止。</h1><p>链接可能已被作者撤回，或地址不完整。</p><a href="/">回到 FORM 工作室</a></main></body></html>';
}
