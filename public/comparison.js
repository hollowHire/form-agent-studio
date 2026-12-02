export function createComparison({ api, getProject, toast }) {
  const $ = selector => document.querySelector(selector);
  let project, request = 0;
  function options(select, versions, selected) {
    select.replaceChildren(...versions.map(version => new Option(`v${version.number} · ${version.plan.title}`, version.id)));
    select.value = selected;
  }
  async function load(versionId, beforeId = '') {
    const currentRequest = ++request;
    $('#comparison-state').textContent = '正在读取版本记录…';
    try {
      const review = await api(`/api/projects/${project.id}/review?version=${versionId}${beforeId ? `&before=${beforeId}` : ''}`);
      if (request !== currentRequest || !$('#comparison-dialog').open) return;
      $('#comparison-state').textContent = review.comparisonBasis === 'build-base' ? `本次构建基于 v${review.baseNumber}，结果为 v${review.number}` : review.comparisonBasis === 'adjacent' ? '历史版本未记录构建起点，当前按相邻保存版本对比' : review.baseNumber ? `对比 v${review.baseNumber} 与 v${review.number}` : '这是第一个保存版本';
      options($('#comparison-before-select'), project.versions, review.baseVersionId || versionId);
      $('#comparison-before-select').disabled = !review.baseVersionId;
      $('#comparison-before').classList.toggle('hidden', !review.baseVersionId);
      $('#comparison-initial').classList.toggle('hidden', !!review.baseVersionId);
      if (review.baseVersionId) $('#comparison-before').src = `/api/projects/${project.id}/comparison-preview?version=${review.baseVersionId}`;
      else $('#comparison-before').removeAttribute('src');
      $('#comparison-after').src = `/api/projects/${project.id}/comparison-preview?version=${versionId}`;
      $('#comparison-request').textContent = review.request || review.summary;
      $('#comparison-request-label').textContent = review.request ? '当时提出的需求' : '该版本的说明';
      const changed = review.changes ? Object.entries(review.changes).filter(([, value]) => value).map(([key]) => ({ markup: '页面内容或结构', styles: '样式代码', scripts: '交互脚本' })[key]) : [];
      $('#comparison-changes').textContent = !review.baseVersionId ? '首次保存完整页面' : changed.length ? `检测到变化：${changed.join('、')}` : review.changed ? '源文件有变化，主要代码块未检测到差异' : '两份源码相同';
      const delta = review.bytesAfter - review.bytesBefore;
      $('#comparison-size').textContent = `${(review.bytesAfter / 1024).toFixed(1)} KB${review.baseVersionId ? ` · 较对比版本${delta >= 0 ? '+' : ''}${delta} 字节` : ''}`;
      $('#comparison-checks').textContent = review.staticErrors.length ? `静态检查发现：${review.staticErrors.join('；')}` : '文档结构与脚本语法检查通过；需求是否满足、交互是否正确仍需体验核对。';
    } catch (error) {
      if (request === currentRequest) { $('#comparison-state').textContent = error.message; toast(error.message); }
    }
  }
  $('#comparison-after-select').onchange = () => load($('#comparison-after-select').value);
  $('#comparison-before-select').onchange = () => load($('#comparison-after-select').value, $('#comparison-before-select').value);
  $('#comparison-dialog').addEventListener('close', () => {
    request++;
    for (const id of ['comparison-before', 'comparison-after']) $('#' + id).removeAttribute('src');
  });
  return {
    open(versionId) {
      project = getProject();
      if (!project?.versions.length) return toast('先完成一次构建，再查看变更。');
      const selected = versionId || project.active.id;
      options($('#comparison-after-select'), project.versions, selected);
      $('#comparison-request').textContent = '';
      $('#comparison-changes').textContent = '';
      $('#comparison-size').textContent = '';
      $('#comparison-checks').textContent = '';
      if (!$('#comparison-dialog').open) $('#comparison-dialog').showModal();
      load(selected);
    },
  };
}
