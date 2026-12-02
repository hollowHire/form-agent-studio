import { Script } from 'node:vm';

export function validateHTML(html) {
  const errors = [];
  if (!/<html[\s>]/i.test(html) || !/<head[\s>]/i.test(html) || !/<body[\s>]/i.test(html) || !/<\/html>/i.test(html)) errors.push('缺少完整 HTML 文档结构');
  if (/\b(?:localStorage|sessionStorage)\s*[.[]/.test(html)) errors.push('请使用 window.atomStore 替代 localStorage / sessionStorage');
  if (/<script\b[^>]*\bsrc\s*=/i.test(html)) errors.push('不支持外部脚本，请内联所有脚本');
  if (/<(?:iframe|object|embed)\b/i.test(html)) errors.push('不支持嵌套 iframe / object / embed');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = match[1];
    if (/type\s*=\s*["']?module/i.test(attrs)) { errors.push('请使用普通内联脚本替代 module'); continue; }
    if (/type\s*=\s*["'](?:application\/ld\+json|application\/json)/i.test(attrs)) continue;
    try { new Script(match[2]); } catch (error) { errors.push(`JavaScript 语法错误：${error.message}`); }
  }
  return errors;
}

export const PREVIEW_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";

// This bootstrap is shared by iframe previews and standalone HTML exports.
export function bootstrapSource({ token = '', standalone = false, storageId = 'form-app' } = {}) {
  if (standalone) return `(() => {const prefix=${JSON.stringify(storageId)};window.atomStore={async get(k,f=null){const s=localStorage.getItem(prefix+':'+k);return s===null?f:JSON.parse(s)},async set(k,v){localStorage.setItem(prefix+':'+k,JSON.stringify(v));return v}};})();`;
  return `(() => {
    const token=${JSON.stringify(token)}; let next=0; const pending=new Map();
    function call(op,key,value){return new Promise((resolve,reject)=>{const id=++next;const timer=setTimeout(()=>{pending.delete(id);reject(new Error('数据保存超时，请重试'))},10000);pending.set(id,{resolve,reject,timer});try{parent.postMessage({formBridge:true,token,id,op,key,value},'*')}catch(e){clearTimeout(timer);pending.delete(id);reject(new Error('应用数据必须可序列化：'+e.message))}})}
    window.atomStore={async get(key,fallback=null){const value=await call('get',key);return value===null?fallback:value},set(key,value){return call('set',key,value)}};
    addEventListener('message',e=>{if(e.source!==parent||!e.data?.formBridge||e.data.token!==token)return;const p=pending.get(e.data.id);if(!p)return;clearTimeout(p.timer);pending.delete(e.data.id);e.data.error?p.reject(new Error(e.data.error)):p.resolve(e.data.value)});
    const report=message=>parent.postMessage({formBridge:true,token,op:'error',message:String(message).slice(0,500)},'*');
    addEventListener('error',e=>report(e.message));addEventListener('unhandledrejection',e=>report(e.reason?.message||e.reason));
    addEventListener('load',()=>parent.postMessage({formBridge:true,token,op:'loaded'},'*'),{once:true});
  })();`;
}

export function standaloneHTML(html, projectId) {
  const script = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}"><script>${bootstrapSource({ standalone: true, storageId: projectId })}</script>`;
  return html.replace(/<head\b[^>]*>/i, match => match + script);
}
