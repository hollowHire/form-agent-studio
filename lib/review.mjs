import { validateHTML } from './sandbox.mjs';

const blocks = (html, tag) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, 'gi'))].map(match => match[1].trim()).join('\n');
const markup = html => html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').trim();

export function reviewVersion(html, before = null, request = '') {
  return {
    baseVersionId: before?.id || null,
    baseNumber: before?.number || null,
    request: String(request).slice(0, 4000),
    changed: !before || html.trim() !== before.html.trim(),
    changes: before ? {
      markup: markup(html) !== markup(before.html),
      styles: blocks(html, 'style') !== blocks(before.html, 'style'),
      scripts: blocks(html, 'script') !== blocks(before.html, 'script'),
    } : null,
    bytesBefore: before ? Buffer.byteLength(before.html) : 0,
    bytesAfter: Buffer.byteLength(html),
    staticErrors: validateHTML(html),
  };
}

export function comparisonPreview(html) {
  const runtime = `<script>(()=>{const data=new Map();window.atomStore={async get(k,f=null){return data.has(k)?structuredClone(data.get(k)):f},async set(k,v){data.set(k,structuredClone(v));return v}}})();</script>`;
  return html.replace(/<head\b[^>]*>/i, head => head + runtime);
}
