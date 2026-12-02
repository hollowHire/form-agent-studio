import { createHome } from '/home.js?v=4';
import { createSharing } from '/sharing.js?v=1';
import { createComparison } from '/comparison.js?v=1';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const paths = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  sliders: '<path d="M4 7h16M4 17h16"/><circle cx="8" cy="7" r="2.5" fill="currentColor" stroke="none"/><circle cx="16" cy="17" r="2.5" fill="currentColor" stroke="none"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  play: '<path d="m9 5 10 7-10 7z"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  chart: '<path d="M4 4v16h17M8 15v-4m5 4V7m5 8v-6"/>',
  'arrow-up': '<path d="M12 20V4m-6 6 6-6 6 6"/>',
  eye: '<path d="M2 12S6 5 12 5s10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  code: '<path d="m8 5-6 7 6 7m8-14 6 7-6 7m-3-17-2 20"/>',
  history: '<path d="M3 5v5h5M3 10a9 9 0 1 1 1 8m8-12v6l4 2"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4"/>',
  refresh: '<path d="M20 4v5h-5M4 20v-5h5M20 9a8 8 0 0 0-14-5M4 15a8 8 0 0 0 14 5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  warning: '<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v5m0 3v.1"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  sparkles: '<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3ZM20 2v4m-2-2h4"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  'panel-left': '<path d="m14 7-5 5 5 5M21 4v16"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'arrow-down': '<path d="M12 4v16m-6-6 6 6 6-6"/>',
  'arrow-right': '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.8 13a9 9 0 0 1-9.8-9.8A9 9 0 1 0 20.8 13Z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 8a2.5 2.5 0 0 1 5 .5c0 1.7-2.5 1.8-2.5 3.5m0 4v.1"/>',
  wrap: '<path d="M3 6h18M3 11h14a4 4 0 0 1 0 8h-5m3-3-3 3 3 3M3 16h4"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v11h5v-7h4v7h5V10"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
  book: '<path d="M12 5v16M12 5C9 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 1Z"/>',
  share: '<path d="M8 12a4 4 0 0 1 4-4h4m-4 8H8a4 4 0 0 1 0-8m8 0a4 4 0 0 1 0 8h-4"/>',
};
function icon(name) { return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.grid}</svg>`; }
function fillIcons(root = document) { root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); }); }
fillIcons();

const state = { config: null, projects: [], project: null, screen: 'home', view: 'preview', mobile: false, busy: false, source: null, runId: null, token: '', timer: null, started: 0, code: '', draftCode: '', runtimeError: '', load: 0, loading: false, poll: null, followChat: true, chatWidth: null };
let home;
function preference(key, fallback = null) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function savePreference(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* Preferences are optional; project data is saved on the server. */ }
}
const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = value => new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  const result = await response.json().catch(() => ({ error: '服务器响应异常。' }));
  if (!response.ok) throw new Error(result.error || '请求失败，请重试。');
  return result;
}
const post = (path, value = {}) => api(path, { method: 'POST', body: JSON.stringify(value) });
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.add('hidden'), 3800);
}
function disconnect() {
  state.source?.close(); state.source = null;
  clearInterval(state.timer); state.timer = null;
  clearTimeout(state.poll); state.poll = null;
}
function setBusy(busy) {
  state.busy = busy;
  $('#send').classList.toggle('hidden', busy);
  $('#stop').classList.toggle('hidden', !busy);
  $('#prompt').disabled = busy || state.loading;
  $('#send').disabled = state.loading || !state.project;
  $('#team-state').textContent = busy ? '正在构建' : '已就绪';
  $('.session-state').classList.toggle('working', busy);
  const active = state.project?.active;
  const nextVersion = Math.max(0, ...(state.project?.versions || []).map(v => v.number)) + 1;
  $('#save-state').innerHTML = `<span></span>${busy ? `正在构建 v${nextVersion}` : '已保存'}`;
  $('#preview-build-banner').classList.toggle('hidden', !busy);
  $('#preview-build-text').textContent = `正在构建 v${nextVersion}${active ? `，当前预览仍为 v${active.number}` : '，完成后自动显示预览'}`;
  $('#run-card').classList.toggle('hidden', !busy);
  $$('#history-list button').forEach(b => { b.disabled = busy; });
}
function renderProjects() {
  $('#project-count').textContent = state.projects.length;
  $('#project-list').innerHTML = state.projects.map(p => `<button class="project-item ${p.id === state.project?.id ? 'active' : ''}" data-project="${p.id}" title="${escape(p.title)}" aria-label="打开项目：${escape(p.title)}" ${p.id === state.project?.id ? 'aria-current="page"' : ''}><span class="icon">${icon('layers')}</span><span class="project-name">${escape(p.title)}</span><span class="project-mini">${p.version_count ? 'v' + p.version_count : '新项目'}</span></button>`).join('');
}
function renderMessages() {
  const project = state.project;
  const versions = [...project.versions].reverse();
  let assistantIndex = 0;
  $('#messages').innerHTML = project.messages.map(m => {
    if (m.role === 'user') return `<article class="message user">${m.content.length > 300 ? `<div class="message-text">${escape(m.content.slice(0, 135))}…</div><details class="message-expand"><summary>查看完整需求 ↓</summary><div class="message-text">${escape(m.content)}</div></details>` : `<div class="message-text">${escape(m.content)}</div>`}</article>`;
    if (m.role === 'system') return `<div class="message system">${escape(m.content)}</div>`;
    const version = versions[assistantIndex++];
    return `<article class="message assistant"><div class="message-header"><span class="agent-avatar engineer">F</span><strong>${['seed','template'].includes(version?.provider) ? 'FORM' : version?.provider === 'demo' ? '模板引擎' : '工程智能体'}</strong><span class="message-role">${version?.provider === 'seed' ? '欢迎来到工作室' : version?.provider === 'template' ? '模板已就绪' : '应用构建'}</span></div><div class="message-text">${escape(m.content)}</div>${version ? `<button class="version-card ${version.id === project.active_version ? 'current' : ''}" data-history="${version.id}"><span class="icon">${icon('check')}</span><div><strong>版本 v${version.number}${version.id === project.active_version ? ' · 当前预览' : ''}</strong><small>${escape(version.plan.title)}${version.provider === 'seed' ? ' · 内置示例' : version.provider === 'template' ? ' · 起始模板' : ''}</small></div><span class="version-arrow">↗</span></button><button class="version-review" data-compare="${version.id}">${version.number > 1 ? '对比变化，核对本次结果' : '查看版本与检查记录'} ↗</button>` : ''}${version?.provider === 'seed' ? '<p class="seed-note">在右侧体验示例，或告诉团队你想修改什么。</p>' : ''}</article>`;
  }).join('');
  $('#intro').classList.toggle('hidden', project.messages.length > 0);
  $('#suggestions').classList.toggle('hidden', project.messages.some(m => m.role === 'user') || project.active?.provider === 'template');
}
function renderHistory() {
  const p = state.project;
  $('#version-count').textContent = p.versions.length;
  $('#history-list').innerHTML = p.versions.length ? p.versions.map(v => `<article class="history-item ${v.id === p.active_version ? 'active' : ''}"><div class="history-number">${String(v.number).padStart(2, '0')}</div><div class="history-detail"><strong>${escape(v.plan.title)}</strong><p>${escape(v.summary)}</p><div class="history-meta"><span>${date(v.created_at)}</span><span>${v.provider === 'seed' ? '内置示例' : escape(v.provider)}</span></div></div>${v.id === p.active_version ? '<span class="history-current">当前版本 ●</span>' : `<button data-restore="${v.id}" ${state.busy ? 'disabled' : ''}>恢复此版本 ↗</button>`}</article>`).join('') : '<p class="dialog-description">还没有版本。完成第一次生成后，成果会保存在这里。</p>';
}
function renderPreview() {
  const p = state.project;
  const active = p.active;
  state.token = [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
  const frame = $('#preview-frame');
  state.runtimeError = '';
  $('#runtime-error').classList.add('hidden');
  $('#preview-empty').classList.toggle('hidden', !!active);
  frame.classList.toggle('hidden', !active);
  if (active) frame.src = `/api/projects/${p.id}/preview?version=${active.id}&token=${state.token}`;
  else frame.removeAttribute('src');
  $('#preview-address').textContent = active ? `${active.plan.title.replace(/[^\w\u4e00-\u9fff ·-]/g, '').slice(0, 32)} / 预览` : '项目预览';
  $('#preview-caption').textContent = !active ? '等待你的第一个想法' : active.provider === 'seed' ? '内置交互示例' : active.provider === 'template' ? '从模板创建 · 可以继续修改' : active.provider === 'demo' ? '离线模板 · 交互应用' : '模型生成 · 交互应用';
  $('#preview-version').textContent = active ? `v${active.number}` : '—';
  $('#export').disabled = !active;
  $('#share').disabled = !active;
  $('#inspect-changes').disabled = !active;
  $('#preview-health').textContent = active ? '正在载入页面…' : '等待生成页面';
  setCode(active?.html || '<!-- 这里将展示智能体生成的完整应用源码。 -->');
}
function setCode(code) {
  state.code = code;
  $('#code-output').textContent = code;
  $('#code-size').textContent = `${(new TextEncoder().encode(code).length / 1024).toFixed(1)} KB`;
}
function showView(view) {
  state.view = view;
  $$('[data-view]').forEach(button => { const selected = button.dataset.view === view; button.classList.toggle('active', selected); button.setAttribute('aria-selected', String(selected)); });
  for (const name of ['preview', 'code', 'history']) $(`#view-${name}`).classList.toggle('hidden', name !== view);
  $('.device-toggle').classList.toggle('hidden', view !== 'preview');
  $('#refresh-preview').classList.toggle('hidden', view !== 'preview');
  if (view === 'code') setCode(state.busy && state.draftCode ? state.draftCode : state.project?.active?.html || '<!-- 等待团队生成应用代码。 -->');
}
function scrollChat(force = false) {
  if (!force && !state.followChat) return;
  requestAnimationFrame(() => {
    $('#chat-scroll').scrollTop = $('#chat-scroll').scrollHeight;
    $('#jump-latest').classList.add('hidden');
  });
}
function showError(message, retry = '') {
  $('#generation-error').textContent = message;
  if (retry) {
    const button = document.createElement('button');
    button.textContent = '重试这条需求';
    button.onclick = () => { $('#prompt').value = retry; submitPrompt(); };
    $('#generation-error').append(button);
  }
  $('#generation-error').classList.remove('hidden');
  scrollChat();
}
async function loadProject(id, { scroll = true } = {}) {
  const load = ++state.load;
  state.screen = 'workspace';
  $('#app').classList.remove('home-mode');
  $('#app').classList.toggle('sidebar-collapsed', preference('form-sidebar', 'collapsed') !== 'expanded');
  $$('[data-home-tab]').forEach(b => { b.classList.remove('active'); b.removeAttribute('aria-current'); });
  setLocation(`#project/${id}`);
  state.loading = true;
  disconnect();
  setBusy(false);
  try {
    const project = await api(`/api/projects/${id}`);
    if (load !== state.load) return;
    state.project = project;
    state.followChat = true;
    state.loading = false;
    try { localStorage.setItem('form-last-project', id); } catch { /* Workspace data remains stored on the server. */ }
    $('#project-title').textContent = project.title;
    $('#project-badge').textContent = project.active?.provider === 'seed' ? '示例' : ['demo','template'].includes(project.active?.provider) ? '模板' : '作品';
    if (state.chatWidth) applyChatWidth(state.chatWidth);
    $('#generation-error').classList.add('hidden');
    renderProjects(); renderMessages(); renderHistory(); renderPreview();
    setBusy(false);
    if (project.run?.status === 'running') connectRun(project.run.id, project.run.created_at);
    else if (project.run?.error) showError(project.run.error, project.run.prompt);
    if (scroll && project.messages.length) scrollChat(true);
    $('#sidebar').classList.remove('open');
    updateSidebarButton();
    $('#prompt').placeholder = project.active ? '告诉团队下一步想修改什么…' : '描述你的想法，或选择一个示例开始…';
  } catch (error) {
    if (load !== state.load) return;
    state.loading = false;
    setBusy(false);
    toast(error.message);
  }
}
async function refreshConfig() {
  state.config = await api('/api/config');
  const config = state.config;
  const demo = config.provider === 'demo';
  $('#model-label').textContent = demo ? '离线模板引擎' : config.model.replace(/^claude-sonnet-/i, 'Claude Sonnet ').replace(/^claude-opus-/i, 'Claude Opus ');
  $('#model-info').title = demo ? '离线模板引擎 · 点击查看能力范围' : `${config.model} · 真实模型生成`;
  $('#mode-note').textContent = demo ? '离线模式 · 支持三类模板' : '由 AI 构建 · 项目自动保存';
  $('#remaining').textContent = `今日剩余 ${config.remaining} 次`;
  $('#provider-dot').classList.toggle('orange', demo);
  $('#setting-provider').textContent = demo ? '离线模板引擎（非大模型）' : `${config.provider} · 服务端接入`;
  $('#setting-model').textContent = config.model;
  $('#setting-remaining').textContent = `${config.remaining} / ${config.sessionLimit}`;
  $('#setting-note').textContent = demo ? '当前未配置模型。六个模板可以直接使用；离线对话仅支持待办、记账、商店与主题色修改。' : `需求规划与应用编码由真实模型完成。${config.streaming ? '流式模式展示实际收到的代码。' : '当前为非流式模式，完整结果返回后一次性显示代码。'}结构与脚本语法检查通过后保存新版本，运行逻辑仍需在预览中验证。`;
  home?.updateConfig();
}
function stage(stageName, label) {
  $('#run-label').textContent = label;
  const index = { plan: 0, build: 1, review: 2, repair: 2 }[stageName] ?? 0;
  $('#run-steps').innerHTML = ['需求规划', '编写代码', '检查保存'].map((text, i) => `<span class="run-step ${i < index ? 'done' : i === index ? 'current' : ''}"><b>${i < index ? '✓' : i + 1}</b>${text}</span>`).join('');
}
function connectRun(runId, createdAt) {
  disconnect();
  state.runId = runId;
  const projectId = state.project.id;
  setBusy(true);
  state.started = createdAt ? new Date(createdAt).getTime() : Date.now();
  $('#elapsed').textContent = '0:00';
  $('#run-plan').replaceChildren();
  $('#code-progress').textContent = '';
  stage('plan', '正在理解你的想法');
  let generatedCode = '';
  let feedback = { phase: 'plan', status: 'connecting', chars: 0, at: state.started, waitLimitMs: 45000 };
  function renderFeedback() {
    const seconds = Math.max(0, Math.floor((Date.now() - feedback.at) / 1000));
    const slow = seconds >= (feedback.streaming === false && feedback.phase !== 'plan' ? 60 : 15);
    const content = feedback.phase === 'plan' ? '需求规划' : '应用代码';
    const waiting = feedback.status === 'connected' ? `模型接口已连接，等待${content}` : '等待模型服务响应';
    $('#run-feedback').textContent = feedback.status === 'checking' ? '正在检查完整页面，检查通过后才会保存新版本。'
      : feedback.status === 'received' ? `已收到完整${content}，正在处理返回结果。`
      : feedback.status === 'streaming' ? `已收到 ${feedback.chars.toLocaleString()} 字${content}${seconds >= 10 ? ` · 最近 ${seconds} 秒没有新内容` : ' · 正在接收'}`
      : `${waiting} · 已等待 ${seconds} 秒${feedback.streaming === false ? ' · 非流式模式，完成后一次性显示结果' : ''}${slow ? `。服务响应偏慢，无内容最多等待 ${Math.round(feedback.waitLimitMs / 1000)} 秒。` : ''}`;
    $('#run-feedback').classList.toggle('slow', feedback.status !== 'checking' && slow);
  }
  state.draftCode = '';
  renderFeedback();
  state.timer = setInterval(() => {
    const seconds = Math.max(0, Math.floor((Date.now() - state.started) / 1000));
    $('#elapsed').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    renderFeedback();
  }, 1000);
  const source = new EventSource(`/api/runs/${runId}/events`);
  state.source = source;
  const live = () => state.source === source && state.project?.id === projectId && state.screen === 'workspace';
  source.addEventListener('stage', event => {
    if (!live()) return;
    const data = JSON.parse(event.data);
    feedback = { phase: data.stage, status: data.stage === 'review' ? 'checking' : 'connecting', chars: 0, at: Date.now(), waitLimitMs: data.stage === 'plan' ? 45000 : 60000 };
    renderFeedback();
    if (data.stage === 'build' || data.stage === 'repair') { generatedCode = ''; state.draftCode = ''; }
    stage(data.stage, data.label); scrollChat();
  });
  source.addEventListener('progress', event => {
    if (!live()) return;
    feedback = JSON.parse(event.data);
    renderFeedback();
  });
  source.addEventListener('plan', event => {
    if (!live()) return;
    const plan = JSON.parse(event.data);
    $('#run-plan').innerHTML = `<strong>${escape(plan.title)}</strong><ul>${plan.features.map(f => `<li>${escape(f)}</li>`).join('')}</ul>`;
    scrollChat();
  });
  source.addEventListener('delta', event => {
    if (!live()) return;
    generatedCode += JSON.parse(event.data).text;
    state.draftCode = generatedCode;
    $('#code-progress').textContent = `已接收 ${(new TextEncoder().encode(generatedCode).length / 1024).toFixed(1)} KB 代码 · 完成后自动更新预览`;
    if (state.view === 'code') setCode(generatedCode);
  });
  async function finish(event) {
    if (!live()) return;
    disconnect(); setBusy(false);
    try {
      state.projects = await api('/api/projects');
      if (state.project?.id === projectId) {
        await loadProject(projectId);
        if (event?.type === 'complete') toast(`版本 v${state.project.active?.number} 已就绪，预览已更新。`);
      }
      await refreshConfig();
    } catch (error) { toast(error.message); }
  }
  source.addEventListener('complete', finish);
  source.addEventListener('failed', finish);
  source.onopen = () => { if (live()) $('#team-state').textContent = '正在构建'; };
  function pollStatus() {
    if (!live() || state.poll) return;
    state.poll = setTimeout(async () => {
      state.poll = null;
      if (!live()) return;
      try {
        const project = await api(`/api/projects/${projectId}`);
        if (project.run?.status !== 'running') { await finish(); return; }
      } catch { /* Keep checking while EventSource reconnects. */ }
      pollStatus();
    }, 5000);
  }
  source.onerror = () => {
    if (!live()) return;
    $('#team-state').textContent = '正在重新连接';
    pollStatus();
  };
  pollStatus();
  scrollChat();
}
async function submitPrompt() {
  const prompt = $('#prompt').value.trim();
  if (state.busy || state.loading || !state.project) return;
  if (prompt.length < 2) return toast('再多描述一点吧，至少输入 2 个字。');
  const projectId = state.project.id;
  state.loading = true; setBusy(false);
  state.followChat = true;
  $('#generation-error').classList.add('hidden');
  try {
    const { runId } = await post(`/api/projects/${projectId}/generate`, { prompt, requestId: crypto.randomUUID() });
    $('#prompt').value = '';
    if (state.project.id !== projectId) return;
    state.project = await api(`/api/projects/${projectId}`);
    renderMessages();
    connectRun(runId, state.project.run?.created_at);
    refreshConfig().catch(() => {});
  } catch (error) { showError(error.message); }
  finally { state.loading = false; setBusy(state.busy); }
}

$('#prompt-form').onsubmit = event => { event.preventDefault(); submitPrompt(); };
$('#prompt').onkeydown = event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.isComposing) { event.preventDefault(); submitPrompt(); } };
$('#stop').onclick = async () => { try { await post(`/api/runs/${state.runId}/cancel`); } catch (error) { toast(error.message); } };
$('#new-project').onclick = () => { showHome('discover'); home.focusComposer(); };
$('#project-list').onclick = event => { const button = event.target.closest('[data-project]'); if (button && !state.loading) loadProject(button.dataset.project); };
$$('[data-prompt]').forEach(button => { button.onclick = () => { if (!state.busy) { $('#prompt').value = button.dataset.prompt; $('#prompt').focus(); } }; });
$$('[data-view]').forEach(button => { button.onclick = () => showView(button.dataset.view); });
const comparison = createComparison({ api, getProject: () => state.project, toast });
$('#messages').onclick = event => {
  const compare = event.target.closest('[data-compare]');
  if (compare) comparison.open(compare.dataset.compare);
  else if (event.target.closest('[data-history]')) showView('history');
};
$('#inspect-changes').onclick = () => comparison.open();
$('#history-list').onclick = async event => {
  const button = event.target.closest('[data-restore]');
  if (!button || state.busy) return;
  button.disabled = true;
  try {
    const projectId = state.project.id;
    await post(`/api/projects/${projectId}/restore`, { versionId: button.dataset.restore });
    state.projects = await api('/api/projects');
    if (state.project.id === projectId) await loadProject(projectId);
    toast('已恢复版本，其他版本仍然保留。');
  } catch (error) { button.disabled = false; toast(error.message); }
};
function setDevice(mobile) {
  state.mobile = mobile;
  $('#browser-frame').classList.toggle('mobile', mobile);
  $('#mobile').classList.toggle('active', mobile); $('#mobile').setAttribute('aria-pressed', String(mobile));
  $('#desktop').classList.toggle('active', !mobile); $('#desktop').setAttribute('aria-pressed', String(!mobile));
}
$('#mobile').onclick = () => setDevice(true);
$('#desktop').onclick = () => setDevice(false);
$('#refresh-preview').onclick = () => { if (state.project) { renderPreview(); toast('预览已刷新，应用数据已保留。'); } };
$('#copy-code').onclick = async () => { try { await navigator.clipboard.writeText(state.code); toast('源码已复制。'); } catch { toast('浏览器未允许复制，请在代码区域手动选择复制。'); } };
$('#wrap-code').onclick = () => {
  const wrap = $('#code-output').classList.toggle('wrap');
  $('#wrap-code').setAttribute('aria-pressed', String(wrap));
  $('#wrap-code').setAttribute('aria-label', wrap ? '关闭代码自动换行' : '开启代码自动换行');
};
$('#inspect-code').onclick = () => showView('code');
$('#export').onclick = () => {
  if (!state.project?.active) return;
  const link = document.createElement('a');
  link.href = `/api/projects/${state.project.id}/export?version=${state.project.active.id}`;
  link.download = `form-app-v${state.project.active.number}.html`;
  link.click();
  toast('已导出独立 HTML。导出文件会使用浏览器本地存储。');
};
const sharing = createSharing({ api, post, getProject: () => state.project, toast });
$('#share').onclick = () => sharing.open();
function settings() { refreshConfig().catch(e => toast(e.message)); $('#settings-dialog').showModal(); }
$('#settings').onclick = settings; $('#model-info').onclick = settings;
$('#help-button').onclick = () => $('#help-dialog').showModal();
$$('.close-dialog').forEach(button => { button.onclick = () => button.closest('dialog').close(); });
$$('dialog').forEach(dialog => { dialog.onclick = event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } }; });
function updateSidebarButton() {
  const isMobile = matchMedia('(max-width: 760px)').matches;
  const expanded = isMobile ? $('#sidebar').classList.contains('open') : !$('#app').classList.contains('sidebar-collapsed');
  $('#sidebar').inert = isMobile && !expanded;
  $('#menu-toggle').setAttribute('aria-expanded', String(expanded));
  $('#menu-toggle').setAttribute('aria-label', expanded ? '收起项目列表' : '展开项目列表');
  $('#menu-toggle').title = expanded ? '收起项目列表' : '展开项目列表';
  $('#home-menu').setAttribute('aria-expanded', String(expanded));
}
function closeMobileSidebar() { $('#sidebar').classList.remove('open'); updateSidebarButton(); }
function toggleSidebar() {
  if (matchMedia('(max-width: 760px)').matches) $('#sidebar').classList.toggle('open');
  else savePreference('form-sidebar', $('#app').classList.toggle('sidebar-collapsed') ? 'collapsed' : 'expanded');
  updateSidebarButton();
  if (state.chatWidth) applyChatWidth(state.chatWidth);
}
$('#menu-toggle').onclick = toggleSidebar;
$('#home-menu').onclick = toggleSidebar;
$('#sidebar-scrim').onclick = closeMobileSidebar;
document.addEventListener('click', event => { if (!event.target.closest('#sidebar') && !event.target.closest('#menu-toggle') && !event.target.closest('#home-menu')) closeMobileSidebar(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMobileSidebar(); });

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('meta[name="theme-color"]').content = theme === 'dark' ? '#202020' : '#f6f7f9';
  const label = theme === 'dark' ? '切换浅色主题' : '切换深色主题';
  $('#theme-toggle').setAttribute('aria-label', label);
  $('#theme-toggle').title = label;
  $('#theme-toggle').innerHTML = `<span class="icon">${icon(theme === 'dark' ? 'sun' : 'moon')}</span>`;
  $('#home-theme').setAttribute('aria-label', label);
  $('#home-theme').innerHTML = `<span class="icon">${icon(theme === 'dark' ? 'sun' : 'moon')}</span>`;
  savePreference('form-theme', theme);
}
$('#theme-toggle').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
$('#home-theme').onclick = $('#theme-toggle').onclick;
$('#home-settings').onclick = settings;
function setChatHidden(hidden) {
  $('#app').classList.toggle('chat-hidden', hidden);
  const label = hidden ? '展开聊天' : '收起聊天';
  $('#toggle-chat').setAttribute('aria-label', label);
  $('#toggle-chat').setAttribute('aria-pressed', String(hidden));
  $('#toggle-chat').title = label;
  $('#toggle-chat').style.transform = hidden ? 'rotate(180deg)' : '';
}
$('#toggle-chat').onclick = () => setChatHidden(!$('#app').classList.contains('chat-hidden'));
$('#chat-scroll').addEventListener('scroll', () => {
  const box = $('#chat-scroll');
  state.followChat = box.scrollHeight - box.scrollTop - box.clientHeight < 85;
  $('#jump-latest').classList.toggle('hidden', state.followChat);
}, { passive: true });
$('#jump-latest').onclick = () => { state.followChat = true; scrollChat(true); };

const divider = $('#panel-divider');
function applyChatWidth(width) {
  if (matchMedia('(max-width: 760px)').matches) { state.chatWidth = width; return; }
  const max = Math.min(700, Math.max(300, $('#workspace').clientWidth - 420));
  const bounded = Math.round(Math.max(300, Math.min(max, width)));
  state.chatWidth = bounded;
  $('#app').style.setProperty('--chat-width', `${bounded}px`);
  divider.setAttribute('aria-valuenow', bounded);
  divider.setAttribute('aria-valuemax', max);
}
let dragging = false;
divider.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  event.preventDefault();
  dragging = true;
  divider.focus(); divider.setPointerCapture(event.pointerId);
  divider.classList.add('dragging'); document.body.classList.add('resizing');
});
divider.addEventListener('pointermove', event => {
  if (dragging) applyChatWidth(event.clientX - $('#workspace').getBoundingClientRect().left);
});
function endResize() {
  if (!dragging) return;
  dragging = false;
  divider.classList.remove('dragging'); document.body.classList.remove('resizing');
  if (state.chatWidth) savePreference('form-chat-width', state.chatWidth);
}
divider.addEventListener('pointerup', endResize);
divider.addEventListener('pointercancel', endResize);
divider.addEventListener('lostpointercapture', endResize);
function resetChatWidth() {
  state.chatWidth = null;
  $('#app').style.removeProperty('--chat-width');
  savePreference('form-chat-width', '');
  divider.setAttribute('aria-valuenow', Math.round($('.chat-panel').getBoundingClientRect().width));
}
divider.addEventListener('dblclick', resetChatWidth);
divider.addEventListener('keydown', event => {
  if (event.key === 'Home') { event.preventDefault(); resetChatWidth(); }
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  applyChatWidth($('.chat-panel').getBoundingClientRect().width + (event.key === 'ArrowLeft' ? -20 : 20));
  savePreference('form-chat-width', state.chatWidth);
});
window.addEventListener('resize', () => { if (state.chatWidth && state.screen === 'workspace') applyChatWidth(state.chatWidth); updateSidebarButton(); });
$('.view-tabs').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = $$('.view-tabs [role="tab"]');
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
  showView(tabs[next].dataset.view); tabs[next].focus();
});

function setLocation(hash) { if (location.hash !== hash) history.pushState(null, '', hash); }
function showHome(tab = 'discover') {
  ++state.load;
  disconnect();
  state.loading = false;
  state.screen = 'home';
  setBusy(false);
  $('#app').classList.add('home-mode');
  $('#app').classList.remove('sidebar-collapsed');
  closeMobileSidebar();
  setLocation({ discover: '#home', projects: '#projects', templates: '#templates' }[tab]);
  home.show(tab);
  renderProjects();
  api('/api/projects').then(projects => { if (state.screen === 'home') { state.projects = projects; renderProjects(); home.render(); } }).catch(error => toast(error.message));
}
async function route() {
  const match = location.hash.match(/^#project\/([a-f0-9-]+)$/);
  if (match && state.projects.some(p => p.id === match[1])) await loadProject(match[1]);
  else showHome(location.hash === '#templates' ? 'templates' : location.hash === '#projects' ? 'projects' : 'discover');
}
home = createHome({ api, post, icon, escape, toast, getProjects: () => state.projects, getConfig: () => state.config,
  navigate: showHome,
  async openProject(id) {
    state.projects = await api('/api/projects');
    await loadProject(id);
    if (state.project?.id !== id) throw new Error('项目未能打开，请从我的项目中重试。');
    setChatHidden(false); showView('preview');
  },
  async generate(prompt) { $('#prompt').value = prompt; await submitPrompt(); },
});
window.addEventListener('popstate', () => route().catch(error => toast(error.message)));
window.addEventListener('hashchange', () => route().catch(error => toast(error.message)));

window.addEventListener('message', async event => {
  const data = event.data;
  const frame = $('#preview-frame');
  if (event.source !== frame.contentWindow || !data?.formBridge || data.token !== state.token) return;
  if (data.op === 'error') {
    state.runtimeError = String(data.message).slice(0, 500);
    $('#runtime-error-text').textContent = `预览运行异常：${state.runtimeError}`;
    $('#runtime-error').classList.remove('hidden');
    $('#preview-health').textContent = '发现运行错误 · 请查看提示';
    return;
  }
  if (data.op === 'loaded') {
    if (!state.runtimeError) $('#preview-health').textContent = '页面已加载 · 核心交互待验收';
    return;
  }
  if (!['get', 'set'].includes(data.op) || typeof data.key !== 'string' || !/^[\w.-]{1,64}$/.test(data.key)) return;
  const source = event.source, token = state.token, projectId = state.project.id;
  try {
    const result = await api(`/api/projects/${projectId}/data/${encodeURIComponent(data.key)}`, data.op === 'set' ? { method: 'PUT', body: JSON.stringify({ value: data.value }) } : {});
    if (state.token === token) source.postMessage({ formBridge: true, token, id: data.id, value: result.value }, '*');
  } catch (error) { if (state.token === token) source.postMessage({ formBridge: true, token, id: data.id, error: error.message }, '*'); }
});
$('#repair').onclick = () => {
  if (state.busy) return toast('请等待当前生成结束后再发起修复。');
  $('#prompt').value = `请修复当前应用的运行错误，保留所有已有功能。错误信息：${state.runtimeError}`;
  $('#prompt').focus();
  $('#chat-scroll').scrollIntoView({ behavior: 'smooth', block: 'start' });
};
window.addEventListener('online', () => toast('网络已恢复。'));
window.addEventListener('offline', () => toast('网络已断开。生成任务会继续在服务端运行。'));

try {
  setTheme(preference('form-theme', 'dark') === 'light' ? 'light' : 'dark');
  $('#app').classList.toggle('sidebar-collapsed', preference('form-sidebar', 'collapsed') !== 'expanded');
  updateSidebarButton();
  const savedWidth = Number(preference('form-chat-width'));
  if (Number.isFinite(savedWidth) && savedWidth >= 300) state.chatWidth = savedWidth;
  await refreshConfig();
  state.projects = await api('/api/projects');
  await home.init();
  await route();
} catch (error) { toast(`工作室打开失败：${error.message}`); $('#model-label').textContent = '连接失败，刷新重试'; }
