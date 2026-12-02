export function createSharing({ api, post, getProject, toast }) {
  const $ = selector => document.querySelector(selector);
  let project, published, working = false;
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  function render() {
    const active = project?.active;
    $('#share-project').textContent = project?.title || '';
    $('#share-version').textContent = active ? `将分享当前保存的 v${active.number}` : '请先生成一个版本。';
    $('#share-address').classList.toggle('hidden', !published);
    $('#share-empty').classList.toggle('hidden', !!published);
    $('#share-link').value = published ? location.origin + published.path : '';
    $('#share-open').href = published ? location.origin + published.path : '#';
    $('#share-status').textContent = published ? `已分享 v${published.number}${published.version_id !== active?.id ? `，当前工作区为 v${active?.number}。点击下方更新快照。` : '，后续修改不会自动改变这个快照。'}` : '创建一个固定链接，让别人直接体验这个版本。';
    $('#share-scope').textContent = local ? '当前服务仅运行在本机。链接可在本机其他浏览器测试；部署到公网后才能分享给他人。' : '知道链接的人可以体验该页面。工作室对话和项目数据不会随快照分享。';
    $('#share-save').textContent = working ? '正在保存…' : published ? '更新为当前版本' : '创建分享链接';
    $('#share-save').disabled = working || !active;
    $('#share-revoke').classList.toggle('hidden', !published);
    $('#share-revoke').disabled = working;
    $('#share-copy').disabled = working || !published;
  }
  async function mutate(action) {
    if (working) return;
    working = true; render();
    $('#share-error').classList.add('hidden');
    try { await action(); }
    catch (error) { $('#share-error').textContent = error.message; $('#share-error').classList.remove('hidden'); }
    finally { working = false; render(); }
  }
  $('#share-save').onclick = () => mutate(async () => {
    published = await post(`/api/projects/${project.id}/publication`, { versionId: project.active.id });
    toast(local ? '本机分享快照已创建。部署后才能通过公网访问。' : '分享快照已保存。');
  });
  $('#share-revoke').onclick = () => mutate(async () => {
    await api(`/api/projects/${project.id}/publication`, { method: 'DELETE', body: '{}' });
    published = null;
    toast('已停止分享，原链接失效。项目和版本仍保留。');
  });
  $('#share-copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('#share-link').value); toast('分享链接已复制。'); }
    catch { $('#share-link').select(); toast('请手动复制已选中的链接。'); }
  };
  return {
    async open() {
      project = getProject();
      if (!project?.active) return toast('请先生成一个可分享的版本。');
      published = null;
      working = true;
      $('#share-error').classList.add('hidden');
      render(); $('#share-dialog').showModal();
      try { published = await api(`/api/projects/${project.id}/publication`); }
      catch (error) { $('#share-error').textContent = error.message; $('#share-error').classList.remove('hidden'); }
      finally { working = false; render(); }
    },
  };
}
