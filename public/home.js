export function createHome({ api, post, icon, escape, toast, getProjects, getConfig, openProject, generate, navigate }) {
  const $ = selector => document.querySelector(selector);
  let templates = [], tab = 'discover', category = '全部', query = '', selected = null, detail = null, creating = false;
  const categories = ['全部', '商业', '电商', '作品集', '数据看板', '效率工具'];
  const date = value => new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(new Date(value));
  const picture = id => `/api/templates/${encodeURIComponent(id)}/thumbnail`;

  function templateCard(t) {
    return `<article class="template-card"><button class="template-card-image" data-template="${t.id}" aria-label="预览模板：${escape(t.title)}"><img src="${picture(t.id)}" alt="${escape(t.subtitle)}模板示意" loading="lazy"><span class="template-card-overlay"><span>预览模板 ↗</span></span></button><div class="template-card-info"><div class="template-card-title"><h3>${escape(t.title)}</h3><span class="template-category">${escape(t.category)}</span></div><p class="template-card-description">${escape(t.description)}</p><div class="template-card-bottom"><span>${escape(t.subtitle)}</span><button data-template="${t.id}">使用模板<span class="icon">${icon('arrow-right')}</span></button></div></div></article>`;
  }
  function projectCard(p) {
    return `<article class="template-card project-card"><button class="template-card-image" data-open-project="${p.id}" aria-label="打开项目：${escape(p.title)}">${p.template_id ? `<img src="${picture(p.template_id)}" alt="项目起始模板" loading="lazy">` : `<span class="project-card-art"><span>${escape(p.title.slice(0, 1))}</span></span>`}<span class="template-card-overlay"><span>继续构建 ↗</span></span></button><div class="template-card-info"><div class="template-card-title"><h3>${escape(p.title)}</h3><span class="template-category">${p.active_number ? `v${p.active_number}` : '未生成'}</span></div><div class="project-card-meta"><span>${date(p.updated_at)} 更新</span><span>${p.version_count} 个版本</span></div><div class="template-card-bottom" style="margin-top:14px"><span>你的工作室</span><button data-open-project="${p.id}">继续构建<span class="icon">${icon('arrow-right')}</span></button></div></div></article>`;
  }
  function render() {
    const projects = getProjects();
    $('#home-project-count').textContent = projects.length ? projects.length : '';
    $('#home-location').textContent = { discover: '首页', projects: '我的项目', templates: '模板库' }[tab];
    document.querySelectorAll('[data-library-tab]').forEach(b => { const active = b.dataset.libraryTab === tab; b.classList.toggle('active', active); b.setAttribute('aria-selected', String(active)); b.tabIndex = active ? 0 : -1; });
    document.querySelectorAll('[data-home-tab]').forEach(b => { const active = b.dataset.homeTab === tab; b.classList.toggle('active', active); if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('#home-hero').classList.toggle('hidden', tab === 'projects');
    $('#all-templates').classList.toggle('hidden', tab !== 'discover');
    $('#library-controls').classList.toggle('hidden', tab === 'discover');
    $('#category-filters').classList.toggle('hidden', tab !== 'templates');
    $('#project-sort').classList.toggle('hidden', tab !== 'projects');
    $('#library-search').placeholder = tab === 'projects' ? '搜索你的项目' : '搜索模板名称或用途';
    $('#library-search').setAttribute('aria-label', tab === 'projects' ? '搜索你的项目' : '搜索模板名称或用途');
    $('#library-title').textContent = tab === 'projects' ? '好想法，值得继续。' : tab === 'templates' ? '从一个喜欢的模板开始。' : '一个好起点，让想法走得更远。';
    $('#library-description').textContent = tab === 'projects' ? '你的项目和每一个版本，都保存在这里。' : tab === 'templates' ? '预览真实交互，直接使用，或交给 AI 按你的需求定制。' : '精选的可交互模板。先预览，再变成你的作品。';
    $('#category-filters').innerHTML = categories.map(c => `<button data-category="${c}" class="${category === c ? 'active' : ''}" aria-pressed="${category === c}">${c}</button>`).join('');
    let items;
    if (tab === 'projects') {
      items = projects.filter(p => p.title.toLowerCase().includes(query.toLowerCase()));
      const sort = $('#project-sort').value;
      items.sort(sort === 'name' ? (a,b) => a.title.localeCompare(b.title, 'zh-CN') : (a,b) => b[sort === 'created' ? 'created_at' : 'updated_at'].localeCompare(a[sort === 'created' ? 'created_at' : 'updated_at']));
      $('#home-grid').innerHTML = items.map(projectCard).join('');
    } else {
      items = templates.filter(t => (tab !== 'discover' || t.featured) && (category === '全部' || t.category === category) && `${t.title} ${t.subtitle} ${t.description} ${t.features.join(' ')}`.toLowerCase().includes(query.toLowerCase()));
      $('#home-grid').innerHTML = items.map(templateCard).join('');
    }
    $('#library-total').textContent = `${items.length} ${tab === 'projects' ? '个项目' : '个模板'}`;
    $('#library-empty').classList.toggle('hidden', items.length > 0);
  }
  function show(next = 'discover') {
    if (next !== tab) { query = ''; category = '全部'; $('#library-search').value = ''; }
    tab = next;
    render();
    if (tab === 'templates') $('.home-library').scrollIntoView({ block: 'start' });
    else $('#home-scroll').scrollTop = 0;
  }
  function setSelected(template) {
    selected = template;
    $('#selected-template').classList.toggle('hidden', !template);
    if (template) {
      $('#selected-template-image').src = picture(template.id);
      $('#selected-template-title').textContent = template.title;
      $('#home-prompt').placeholder = `基于 ${template.title}，描述你的品牌、内容或功能修改…`;
    } else $('#home-prompt').placeholder = '为我的咖啡品牌做一个网站，温暖、有质感，支持商品筛选…';
  }
  function updateConfig() {
    const config = getConfig();
    if (!config) return;
    $('#home-model').textContent = config.provider === 'demo' ? '离线模板引擎' : config.model.replace(/^claude-sonnet-/i, 'Claude Sonnet ');
    $('#home-usage').textContent = `今日剩余 ${config.remaining} 次`;
    $('#template-ai-note').textContent = config.provider === 'demo' ? '离线模式仅支持待办、记账、商店与主题色修改' : `基于模板代码修改 · 今日剩余 ${config.remaining} 次`;
    updateButtons();
  }
  function updateButtons() {
    $('#home-send').disabled = creating;
    $('#use-template').disabled = creating;
    $('#customize-template').disabled = creating || $('#template-custom-prompt').value.trim().length < 2;
    $('#use-template').innerHTML = creating ? '正在创建…' : `使用此模板<span class="icon">${icon('arrow-right')}</span>`;
  }
  function previewDevice(mobile) {
    $('#template-preview').classList.toggle('mobile', mobile);
    $('#template-mobile').classList.toggle('active', mobile);
    $('#template-desktop').classList.toggle('active', !mobile);
    $('#template-mobile').setAttribute('aria-pressed', String(mobile));
    $('#template-desktop').setAttribute('aria-pressed', String(!mobile));
  }
  function showTemplate(id) {
    detail = templates.find(t => t.id === id);
    if (!detail) return;
    $('#template-dialog-title').textContent = detail.title;
    $('#template-dialog-category').textContent = detail.category;
    $('#template-detail-name').textContent = detail.subtitle;
    $('#template-detail-description').textContent = detail.description;
    $('#template-features').innerHTML = detail.features.map(f => `<li>${escape(f)}</li>`).join('');
    $('#template-project-name').value = detail.title;
    $('#template-custom-prompt').value = '';
    $('#template-custom-prompt').placeholder = detail.prompt;
    $('#template-dialog-error').classList.add('hidden');
    $('#template-preview').src = `/api/templates/${detail.id}/preview`;
    previewDevice(false); updateConfig(); updateButtons();
    $('#template-dialog').showModal();
    $('.template-dialog-body').scrollTop = 0;
    $('.template-details').scrollTop = 0;
  }
  function validateCustomization(prompt, template) {
    const config = getConfig();
    if (prompt.length < 2 || prompt.length > 4000) throw new Error('请输入 2–4000 字的定制需求。');
    if (config?.remaining <= 0) throw new Error('今日生成次数已用完，仍然可以直接使用模板。');
    if (config?.provider === 'demo') {
      const supported = template ? template.kind && /主题|颜色|配色|绿色|蓝色|橙色|theme|blue|green/i.test(prompt) : /待办|任务|todo|task|记账|支出|expense|budget|商店|家居|选物|购物|shop|store/i.test(prompt);
      if (!supported) throw new Error('离线模式支持待办、记账、商店及其主题色修改；其他模板可直接使用，任意定制需求需要配置模型。');
    }
  }
  async function createProject({ template = null, prompt = '', title = '' } = {}) {
    if (creating) return;
    const errorBox = $('#template-dialog').open ? $('#template-dialog-error') : $('#home-prompt-error');
    errorBox.classList.add('hidden');
    if (prompt) {
      try { validateCustomization(prompt, template); }
      catch (error) { errorBox.textContent = error.message; errorBox.classList.remove('hidden'); return; }
    }
    creating = true; updateButtons();
    try {
      const input = template ? { templateId: template.id, title: title.trim() || template.title } : { ...(title.trim() ? { title: title.trim() } : {}) };
      const project = await post('/api/projects', input);
      $('#template-dialog').close();
      $('#home-prompt').value = '';
      setSelected(null);
      await openProject(project.id);
      if (prompt) await generate(prompt);
      else toast(template ? `已从 ${template.title} 创建项目，可以直接体验。` : '新项目已就绪，告诉团队你的想法。');
    } catch (error) {
      errorBox.textContent = error.message; errorBox.classList.remove('hidden');
      toast(error.message);
    } finally { creating = false; updateButtons(); }
  }

  $('#home-grid').onclick = event => {
    const template = event.target.closest('[data-template]'), project = event.target.closest('[data-open-project]');
    if (template) showTemplate(template.dataset.template);
    if (project) openProject(project.dataset.openProject).catch(error => toast(error.message));
  };
  $('#category-filters').onclick = event => { const button = event.target.closest('[data-category]'); if (button) { category = button.dataset.category; render(); } };
  $('#library-search').addEventListener('input', () => { query = $('#library-search').value.trim(); render(); });
  $('#project-sort').onchange = render;
  $('#clear-search').onclick = () => { query = ''; category = '全部'; $('#library-search').value = ''; render(); };
  document.querySelectorAll('[data-library-tab]').forEach(b => { b.onclick = () => navigate(b.dataset.libraryTab); });
  document.querySelectorAll('[data-home-tab]').forEach(b => { b.onclick = () => navigate(b.dataset.homeTab); });
  $('.library-tabs').addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    const tabs = [...document.querySelectorAll('[data-library-tab]')], index = tabs.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    navigate(tabs[next].dataset.libraryTab); tabs[next].focus();
  });
  function browseTemplates() { navigate('templates'); requestAnimationFrame(() => $('.home-library').scrollIntoView({ behavior: 'smooth', block: 'start' })); }
  $('#all-templates').onclick = browseTemplates;
  $('#pick-template').onclick = browseTemplates;
  $('#clear-template').onclick = () => setSelected(null);
  document.querySelectorAll('[data-idea]').forEach(button => { button.onclick = () => { setSelected(null); $('#home-prompt').value = button.dataset.idea; $('#home-prompt').focus(); }; });
  $('#home-prompt-form').onsubmit = event => {
    event.preventDefault();
    const prompt = $('#home-prompt').value.trim();
    if (prompt.length < 2) { $('#home-prompt-error').textContent = '再多描述一点吧，至少输入 2 个字。'; $('#home-prompt-error').classList.remove('hidden'); return; }
    createProject({ template: selected, prompt });
  };
  $('#home-prompt').onkeydown = event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.isComposing) { event.preventDefault(); $('#home-prompt-form').requestSubmit(); } };
  $('#start-blank').onclick = () => createProject();
  $('#use-template').onclick = () => createProject({ template: detail, title: $('#template-project-name').value });
  $('#template-to-composer').onclick = () => {
    setSelected(detail);
    $('#template-dialog').close();
    navigate('discover');
    $('#home-prompt').value = '';
    $('#home-scroll').scrollTo({ top: 0, behavior: 'smooth' });
    $('#home-prompt').focus({ preventScroll: true });
  };
  $('#template-custom-prompt').addEventListener('input', updateButtons);
  $('#customize-template').onclick = () => createProject({ template: detail, title: $('#template-project-name').value, prompt: $('#template-custom-prompt').value.trim() });
  $('#template-desktop').onclick = () => previewDevice(false);
  $('#template-mobile').onclick = () => previewDevice(true);
  $('#template-dialog').addEventListener('close', () => $('#template-preview').removeAttribute('src'));

  return {
    async init() { templates = await api('/api/templates'); render(); updateConfig(); },
    show, render, updateConfig,
    focusComposer() { $('#home-prompt').focus({ preventScroll: true }); $('#home-scroll').scrollTo({ top: 0, behavior: 'smooth' }); },
  };
}
