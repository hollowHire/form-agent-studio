import { demoPlan, renderDemo } from './demo.mjs';
import { validateHTML } from './sandbox.mjs';
import { reviewVersion } from './review.mjs';

export class Runner {
  constructor(store, provider) {
    this.store = store;
    this.provider = provider;
    this.active = new Map();
    this.listeners = new Map();
  }
  busy(projectId) { return [...this.active.values()].some(x => x.projectId === projectId); }
  emit(runId, type, data) {
    const event = this.store.event(runId, type, data);
    for (const listener of this.listeners.get(runId) || []) listener(event);
  }
  subscribe(runId, listener) {
    if (!this.listeners.has(runId)) this.listeners.set(runId, new Set());
    this.listeners.get(runId).add(listener);
    return () => {
      this.listeners.get(runId)?.delete(listener);
      if (!this.listeners.get(runId)?.size) this.listeners.delete(runId);
    };
  }
  start(runId, project, prompt) {
    const controller = new AbortController();
    this.active.set(runId, { projectId: project.id, controller });
    const task = this.execute(runId, project, prompt, controller.signal).finally(() => this.active.delete(runId));
    this.active.get(runId).task = task;
  }
  async execute(runId, project, prompt, signal) {
    const isDemo = this.provider.mode === 'demo';
    const check = () => { if (signal.aborted) throw new Error('生成已停止，之前的版本已保留。'); };
    try {
      this.emit(runId, 'stage', { stage: 'plan', label: isDemo ? '模板引擎 · 解析需求' : '产品智能体 · 拆解需求' });
      const progress = phase => data => this.emit(runId, 'progress', { phase, at: Date.now(), ...data });
      const plan = isDemo ? demoPlan(prompt, project.active) : await this.provider.plan(prompt, project.active, signal, progress('plan'));
      check();
      this.emit(runId, 'plan', plan);
      this.emit(runId, 'stage', { stage: 'build', label: isDemo ? '模板引擎 · 生成应用' : '工程智能体 · 编写应用' });
      const delta = text => this.emit(runId, 'delta', { text });
      let html = isDemo ? renderDemo(plan) : await this.provider.build(prompt, plan, project.active, signal, delta, progress('build'));
      check();
      this.emit(runId, 'stage', { stage: 'review', label: '质量检查 · 检查结构与脚本语法' });
      let errors = validateHTML(html);
      if (errors.length && !isDemo) {
        this.emit(runId, 'stage', { stage: 'repair', label: '工程智能体 · 修复检查发现的问题', diagnostics: errors });
        html = await this.provider.repair(html, errors, signal, delta, progress('repair'));
        errors = validateHTML(html);
      }
      check();
      if (errors.length) throw new Error(`页面未通过检查：${errors.join('；')}`);
      const review = reviewVersion(html, project.active, prompt);
      if (!review.changed) throw new Error('模型返回的页面与当前版本相同，未保存重复版本。请补充具体修改位置后重试。');
      const version = this.store.saveVersion(project.id, { html, summary: plan.summary, plan: { ...plan, buildReview: review }, provider: this.provider.mode });
      this.store.finishRun(runId, 'completed');
      this.emit(runId, 'complete', { versionId: version.id, number: version.number, summary: version.summary });
    } catch (error) {
      const message = signal.aborted ? '生成已停止，之前的版本已保留。' : String(error.message || '生成失败，请重试。').slice(0, 700);
      this.store.finishRun(runId, signal.aborted ? 'cancelled' : 'failed', message);
      this.emit(runId, 'failed', { message });
    }
  }
  cancel(runId) { this.active.get(runId)?.controller.abort(); }
  async close() {
    const tasks = [...this.active.values()];
    tasks.forEach(x => x.controller.abort());
    await Promise.allSettled(tasks.map(x => x.task));
  }
}
