import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export class Store {
  constructor(path) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL,
        active_version TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS versions (
        id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        number INTEGER NOT NULL, html TEXT NOT NULL, summary TEXT NOT NULL,
        plan TEXT NOT NULL, provider TEXT NOT NULL, created_at TEXT NOT NULL,
        UNIQUE(project_id, number)
      );
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        owner TEXT NOT NULL, request_id TEXT NOT NULL, prompt TEXT NOT NULL,
        status TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL,
        UNIQUE(project_id, request_id)
      );
      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
        type TEXT NOT NULL, data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_data (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(project_id, key)
      );
      CREATE TABLE IF NOT EXISTS publications (
        id TEXT PRIMARY KEY, project_id TEXT NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
        version_id TEXT NOT NULL REFERENCES versions(id), title TEXT NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS project_owner ON projects(owner, updated_at);
      CREATE INDEX IF NOT EXISTS events_run ON events(run_id, seq);
      CREATE INDEX IF NOT EXISTS runs_owner_date ON runs(owner, created_at);
    `);
    const interrupted = this.db.prepare("SELECT id FROM runs WHERE status = 'running'").all();
    for (const run of interrupted) {
      this.finishRun(run.id, 'interrupted', '服务已重启。已保存之前的版本，可以重新生成。');
      this.event(run.id, 'failed', { message: '服务已重启。已保存之前的版本，可以重新生成。' });
    }
  }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  list(owner) {
    return this.db.prepare(`SELECT p.*, (SELECT count(*) FROM versions WHERE project_id=p.id) AS version_count,
      (SELECT json_extract(plan,'$.templateId') FROM versions WHERE project_id=p.id ORDER BY number LIMIT 1) AS template_id,
      (SELECT number FROM versions WHERE id=p.active_version) AS active_number
      FROM projects p WHERE owner=? ORDER BY updated_at DESC`).all(owner);
  }
  create(owner, title = '未命名作品') {
    const now = new Date().toISOString();
    const id = randomUUID();
    this.db.prepare('INSERT INTO projects VALUES (?,?,?,?,?,?)').run(id, owner, title, null, now, now);
    return this.project(id, owner);
  }
  createFromTemplate(owner, title, version) {
    return this.transaction(() => {
      const project = this.create(owner, title);
      this.writeVersion(project.id, version);
      return this.project(project.id, owner);
    });
  }
  project(id, owner) {
    const project = this.db.prepare('SELECT * FROM projects WHERE id=? AND owner=?').get(id, owner);
    if (!project) return null;
    const messages = this.db.prepare('SELECT * FROM messages WHERE project_id=? ORDER BY rowid').all(id);
    const versions = this.db.prepare('SELECT id,number,summary,plan,provider,created_at FROM versions WHERE project_id=? ORDER BY number DESC').all(id);
    const active = project.active_version ? this.version(id, project.active_version) : null;
    const run = this.db.prepare("SELECT id,status,prompt,error,created_at FROM runs WHERE project_id=? ORDER BY rowid DESC LIMIT 1").get(id);
    return { ...project, messages, versions: versions.map(v => ({ ...v, plan: JSON.parse(v.plan) })), active, run: run || null };
  }
  owns(id, owner) { return !!this.db.prepare('SELECT 1 FROM projects WHERE id=? AND owner=?').get(id, owner); }
  message(projectId, role, content) {
    const id = randomUUID();
    this.db.prepare('INSERT INTO messages VALUES (?,?,?,?,?)').run(id, projectId, role, content, new Date().toISOString());
    return id;
  }
  version(projectId, id) {
    const v = this.db.prepare('SELECT * FROM versions WHERE project_id=? AND id=?').get(projectId, id);
    return v ? { ...v, plan: JSON.parse(v.plan) } : null;
  }
  saveVersion(projectId, { html, summary, plan, provider }) {
    return this.transaction(() => this.writeVersion(projectId, { html, summary, plan, provider }));
  }
  writeVersion(projectId, { html, summary, plan, provider }) {
      const number = this.db.prepare('SELECT coalesce(max(number),0)+1 AS n FROM versions WHERE project_id=?').get(projectId).n;
      const id = randomUUID();
      const now = new Date().toISOString();
      this.db.prepare('INSERT INTO versions VALUES (?,?,?,?,?,?,?,?)').run(id, projectId, number, html, summary, JSON.stringify(plan), provider, now);
      this.db.prepare('UPDATE projects SET active_version=?, title=?, updated_at=? WHERE id=?').run(id, String(plan.title || '未命名作品').slice(0, 80), now, projectId);
      this.message(projectId, 'assistant', summary);
      return this.version(projectId, id);
  }
  restore(projectId, versionId) {
    const version = this.version(projectId, versionId);
    if (!version) return null;
    this.db.prepare('UPDATE projects SET active_version=?, updated_at=? WHERE id=?').run(versionId, new Date().toISOString(), projectId);
    this.message(projectId, 'system', `已切换到 v${version.number}。后续生成将基于此版本，其他版本仍然保留。`);
    return version;
  }
  publicationInfo(projectId) {
    return this.db.prepare(`SELECT p.id,p.version_id,p.title,p.created_at,p.updated_at,v.number
      FROM publications p JOIN versions v ON v.id=p.version_id WHERE p.project_id=?`).get(projectId) || null;
  }
  publish(projectId, versionId, id) {
    return this.transaction(() => {
      const version = this.version(projectId, versionId);
      if (!version) return null;
      const now = new Date().toISOString();
      this.db.prepare(`INSERT INTO publications VALUES (?,?,?,?,?,?)
        ON CONFLICT(project_id) DO UPDATE SET version_id=excluded.version_id,title=excluded.title,updated_at=excluded.updated_at`)
        .run(id, projectId, version.id, version.plan.title, now, now);
      return this.publicationInfo(projectId);
    });
  }
  published(id) {
    return this.db.prepare(`SELECT p.id,p.title,p.version_id,v.number,v.html
      FROM publications p JOIN versions v ON v.id=p.version_id WHERE p.id=?`).get(id) || null;
  }
  unpublish(projectId) { this.db.prepare('DELETE FROM publications WHERE project_id=?').run(projectId); }
  priorRequest(projectId, requestId) { return this.db.prepare('SELECT * FROM runs WHERE project_id=? AND request_id=?').get(projectId, requestId); }
  createRun(projectId, owner, prompt, requestId) {
    return this.transaction(() => {
      const id = randomUUID();
      this.db.prepare('INSERT INTO runs VALUES (?,?,?,?,?,?,?,?)').run(id, projectId, owner, requestId, prompt, 'running', null, new Date().toISOString());
      this.message(projectId, 'user', prompt);
      return id;
    });
  }
  run(id, owner) { return this.db.prepare('SELECT * FROM runs WHERE id=? AND owner=?').get(id, owner); }
  finishRun(id, status, error = null) {
    this.transaction(() => {
      const run = this.db.prepare('SELECT project_id,status FROM runs WHERE id=?').get(id);
      this.db.prepare('UPDATE runs SET status=?,error=? WHERE id=?').run(status, error, id);
      if (run?.status === 'running' && error && ['failed', 'cancelled', 'interrupted'].includes(status)) this.message(run.project_id, 'system', `本次构建未完成：${error}`);
    });
  }
  event(runId, type, data) {
    const result = this.db.prepare('INSERT INTO events(run_id,type,data) VALUES (?,?,?)').run(runId, type, JSON.stringify(data));
    return { seq: Number(result.lastInsertRowid), type, data };
  }
  events(runId, after = 0) {
    return this.db.prepare('SELECT seq,type,data FROM events WHERE run_id=? AND seq>? ORDER BY seq').all(runId, after).map(e => ({ ...e, data: JSON.parse(e.data) }));
  }
  usage(owner) {
    const since = new Date().toISOString().slice(0, 10);
    return {
      session: this.db.prepare('SELECT count(*) AS n FROM runs WHERE owner=? AND created_at>=?').get(owner, since).n,
      global: this.db.prepare('SELECT count(*) AS n FROM runs WHERE created_at>=?').get(since).n,
    };
  }
  getData(projectId, key) {
    const row = this.db.prepare('SELECT value FROM app_data WHERE project_id=? AND key=?').get(projectId, key);
    return row ? JSON.parse(row.value) : null;
  }
  setData(projectId, key, value) {
    const count = this.db.prepare('SELECT count(*) AS n FROM app_data WHERE project_id=?').get(projectId).n;
    if (count >= 40 && !this.db.prepare('SELECT 1 FROM app_data WHERE project_id=? AND key=?').get(projectId, key)) throw new Error('应用数据键已达上限');
    this.db.prepare('INSERT INTO app_data VALUES (?,?,?) ON CONFLICT(project_id,key) DO UPDATE SET value=excluded.value').run(projectId, key, JSON.stringify(value));
  }
  close() { this.db.close(); }
}
