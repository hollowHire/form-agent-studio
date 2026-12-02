# 部署与交付

当前应用需要 Node.js 24+、一个常驻服务进程和持久化磁盘。数据库不能放在会随实例重建而消失的临时目录。GitHub Pages 只能展示静态文件，不能作为这个 Demo 的完整部署平台。

## 发布源码前

确认以下文件没有进入 Git：`.env`、`data/`、日志、密钥和原始笔试题目。仓库只包含应用实现、测试与说明。使用 `.env.example` 作为配置清单，真实凭证在部署平台的环境变量中设置。

```sh
node --test tests/*.test.mjs
node scripts/smoke.mjs
```

GitHub Actions 的 `Checks` 工作流会执行相同检查，不访问付费模型。无需运行 `npm install`；没有第三方运行依赖。

## Render

仓库提供 `render.yaml` 和 `Dockerfile`。选择从仓库创建 Blueprint，核对服务名称、区域和费用后创建。当前配置为带 1GB 持久磁盘的 Starter 服务，可能产生费用，不能在未确认平台与费用前视为已部署。

模型相关环境变量需要在服务配置中填写：

```dotenv
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=你自己的凭证
ANTHROPIC_BASE_URL=https://你的兼容服务地址
AI_MODEL=服务商给出的准确模型ID
AI_STREAM=false
SESSION_DAILY_LIMIT=8
GLOBAL_DAILY_LIMIT=40
MAX_CONCURRENT_RUNS=2
```

若使用 OpenAI 兼容服务，则设置 `AI_PROVIDER=openai`、`OPENAI_API_KEY`、`OPENAI_BASE_URL`。流式可用的服务可以设置 `AI_STREAM=true`。当前本地使用的网关在非流式模式实测可用，部署时仍需独立验证。

Render 提供的 `RENDER_EXTERNAL_URL` 自动用于 Origin 与 Secure Cookie。绑定自定义域名后设置 `PUBLIC_ORIGIN=https://你的域名` 并重新部署。默认 Blueprint 是离线模式，**没有配置模型时不能作为任意 AI 生成能力已完成的验收证据**。

## Docker / 自有服务器

```sh
cp .env.example .env
# 在 .env 中填写模型配置和 PUBLIC_ORIGIN
docker compose up --build -d
```

Compose 使用 `form-data` 持久卷，容器以非 root 的 node 用户运行。反向代理需转发到 3210 端口，关闭 SSE 响应缓冲，读取超时至少 240 秒。对外使用 HTTPS，不要把 `.env` 当静态文件提供下载。

没有 Docker 时，可在 Node 24 环境直接运行：

```sh
HOST=0.0.0.0 DATA_DIR=/var/lib/form-studio node --env-file-if-exists=.env server.mjs
```

确保运行用户可写 `DATA_DIR`，并使用进程管理器在退出后重启。备份 SQLite 时需同时考虑 WAL；优先停服务后备份数据库，或用 SQLite 自带备份机制。当前只有单进程调度，不要直接部署多副本共享一个 SQLite 文件。

## 部署后验收

1. `node scripts/smoke.mjs https://你的域名`：检查健康接口、主页、静态资源、模板目录和配置响应。
2. 无痕窗口访问首页，无需注册即可选择模板并保存交互数据。
3. 执行一次小规模真实 AI 修改，确认新版本实际改变页面；发生错误时旧版仍可用。
4. 刷新工作室和重启实例，确认项目与应用数据保留。
5. 分享一个版本，在另一个浏览器访问，验证访客数据独立；停止分享后旧链接失效。
6. 把工作室首页公网 URL、GitHub 仓库 URL 填入署名飞书副本，检查文档访问权限后再提交。

分享快照链接用于展示某个生成应用，不能替代工作室首页的 AI 构建流程验收。localhost 分享链接也不能替代公网 Demo。
