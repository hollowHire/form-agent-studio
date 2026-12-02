(() => {
  const frame = document.querySelector('#public-app');
  const token = location.pathname.split('/')[2];
  const prefix = `form-shared:${token}:`;
  const errorBox = document.querySelector('#viewer-error');
  document.querySelector('#reload-app').onclick = () => { frame.src = `/p/${token}/app`; };
  window.addEventListener('message', event => {
    const data = event.data;
    if (event.source !== frame.contentWindow || !data?.formBridge || data.token !== token) return;
    if (data.op === 'error') { errorBox.textContent = `页面运行提示：${String(data.message).slice(0, 180)}`; return; }
    if (!['get', 'set'].includes(data.op) || typeof data.key !== 'string' || !/^[\w.-]{1,64}$/.test(data.key)) return;
    const reply = { formBridge: true, token, id: data.id };
    try {
      const key = prefix + data.key;
      if (data.op === 'set') {
        const encoded = JSON.stringify(data.value);
        if (encoded === undefined || new TextEncoder().encode(encoded).length > 64_000) throw new Error('保存内容超过大小限制。');
        const keys = Object.keys(localStorage).filter(k => k.startsWith(prefix));
        if (keys.length >= 40 && !keys.includes(key)) throw new Error('应用数据键已达上限。');
        localStorage.setItem(key, encoded);
        reply.value = data.value;
      } else {
        const saved = localStorage.getItem(key);
        reply.value = saved === null ? null : JSON.parse(saved);
      }
    } catch (error) {
      reply.error = `当前浏览器无法保存数据：${error.message}`;
      errorBox.textContent = reply.error;
    }
    frame.contentWindow.postMessage(reply, '*');
  });
})();
