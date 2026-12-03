# FORM · 让想法有形

一个通过自然语言生成、修改和预览网页应用的 AI 工作室。ROOT 全栈岗位笔试作品，作者：黄含。

在线 Demo：<https://form-agent-studio-production.up.railway.app/>（无需注册，已验证真实模型修改）。

源码：<https://github.com/hollowHire/form-agent-studio>。当前 Railway 使用未付费的 Limited Trial，已启用空闲休眠；试用到期或额度耗尽后需切换 Free 并重新部署，详见 [DEPLOYMENT.md](DEPLOYMENT.md)。

逐项完成情况见 [REQUIREMENTS.md](REQUIREMENTS.md)，五个评估维度与质量取舍见 [EVALUATION.md](EVALUATION.md)，部署步骤见 [DEPLOYMENT.md](DEPLOYMENT.md)，提交说明见 [SUBMISSION.md](SUBMISSION.md)。

**运行环境：Node.js 24+。无第三方 npm 运行依赖，无需安装 npm 包或构建前端。** Docker 镜像另安装 Alpine 的 `su-exec`，用于初始化持久卷后以普通用户启动服务。

![FORM 首页](docs/screenshots/homepage.jpg)

从首页描述需求，或在[模板库](docs/screenshots/templates.jpg)挑选起点。[工作区](docs/screenshots/workspace-dark.jpg)支持[浅色主题](docs/screenshots/workspace-light.jpg)和[手机布局](docs/screenshots/workspace-mobile.jpg)。

## 快速开始

```sh
node --env-file-if-exists=.env server.mjs
```

打开 <http://127.0.0.1:3210>。没有模型凭证时自动进入明确标注的离线模板模式，六个起始模板均可直接使用，仍可体验持久化、版本恢复和导出。离线模式的对话生成仅支持待办、记账、家居商店及其主题色修改，不具备任意需求的 AI 生成能力。

接入真实模型：复制 `.env.example` 为 `.env`，按自己的服务配置以下一种方式。凭证只在服务端读取，不会下发到浏览器、导出文件或提交包。

```dotenv
# Anthropic Messages API
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=填写你自己的密钥
ANTHROPIC_BASE_URL=https://api.anthropic.com
AI_MODEL=claude-sonnet-4-6
```

```dotenv
# 或 OpenAI Chat Completions 兼容接口
AI_PROVIDER=openai
OPENAI_API_KEY=填写你自己的密钥
OPENAI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4.1-mini
```

兼容服务的模型 ID 可能不同，以服务商提供的 ID 为准。`.env` 已被 Git 和 Docker 忽略。修改环境变量或服务端代码后需要重启；静态文件刷新即可生效。也可以用 `node --watch --env-file-if-exists=.env server.mjs` 开发。

如果同一接口的普通 JSON 请求正常、流式请求却停滞，可在 `.env` 设置 `AI_STREAM=false`。工作室仍通过 SSE 展示真实阶段，但模型结果在完整返回后一次性显示，不模拟逐字代码流；规划上限 45 秒，整页编码/修复上限 180 秒。此模式同时支持 Anthropic 与 OpenAI 兼容协议。

## 体验路线

1. 首页下方切换到「模板」，搜索或按分类筛选，打开任意模板预览真实交互。
2. 点击「使用此模板」立即创建独立项目 v1，不调用模型、不消耗生成次数；也可填写定制需求并点击「按需求生成」，以模板代码为基础生成 v2。还可以选中模板，回到首页继续描述。
3. 或直接在首页输入新应用需求，查看需求规划、代码流和检查进度；生成成功后，右侧会切换到新版本。
4. 继续输入修改需求。只有通过检查的完整 HTML 才会保存为新版本，失败或停止时保留原版本。
5. 在「版本」面板恢复旧版本，再继续修改；在「代码」面板查看实际源码。
6. 点击「导出应用」下载可独立运行的 HTML。导出的应用使用浏览器 localStorage，**不携带工作室内的应用数据**，也不再连接工作室后端。
7. 点击「分享」为当前保存版本创建快照。后续生成不会自动更新分享；可主动更新到当前版或停止分享。访客使用自己的浏览器存储，不会读写作者的业务数据。本地链接仅供本机体验，公网访问需要先部署服务。
8. 点击版本卡下的「对比变化」或预览底部「对比与检查」，并排体验修改前后页面。对比从空数据开始、不会影响项目数据；查看原需求、实际构建起点和源码变化，核对模型是否完成要求。

「我的项目」支持搜索、排序和继续构建；项目地址带有 `#project/<id>`，可刷新恢复。首页的「发现」是本地精选模板，不是公开社区项目流。模板功能对照、实现边界和本次真实模型验收见 [HOME-TEMPLATES.md](HOME-TEMPLATES.md)。

建议真实模型试用需求：

> 做一个个人阅读清单，支持添加书名和作者、标记已读、筛选阅读状态，显示已读数量。奶油色与森林绿，数据自动保存。

连续修改示例：

> 保留现有功能，增加搜索框，并把卡片布局调整成适合手机的单列。

## 做了什么

| 能力 | 实现 |
| --- | --- |
| 首页与项目库 | 需求输入、精选模板、项目搜索排序、项目深链接和继续构建 |
| 模板生成 | 六个可交互模板、分类搜索、桌面/手机预览、直接创建与真实模型定制 |
| 自然语言生成 | 真实模型依次完成结构化需求规划与完整 HTML 编码 |
| 透明生成过程 | SSE 推送实际阶段与需求清单；模型流式模式展示真实代码增量，非流式模式一次性展示完整结果 |
| 可视化体验 | 隔离 iframe，支持桌面和 390px 手机宽度预览 |
| 工作区布局 | 可收起项目栏、可调整聊天宽度、预览全屏、深浅主题切换 |
| 连续修改 | 将当前活动版本的源码和需求交给模型，生成下一个版本 |
| 数据持久化 | SQLite 保存项目、消息、版本、任务事件和预览应用数据 |
| 延展能力 | 版本恢复、代码复制、独立 HTML 导出、运行错误反馈与修复入口 |
| 分享快照 | 固定已保存版本、稳定链接、显式更新/撤回、访客数据与作者隔离 |
| 可核对修改 | 保存实际构建起点与需求、并排临时试用、代码变化类别、拒绝保存原样输出 |
| 失败恢复 | 幂等请求、任务取消、SSE 事件重放、服务重启标记中断任务 |
| 无注册体验 | 随机 HttpOnly Cookie 标识工作室，所有项目接口验证归属 |
| 无密钥试用 | 六个模板直接创建；对话生成仅支持三类离线模板与主题色修改 |

生成流程是**单个服务端编排器管理不同职责的模型调用**。规划与编码是两次真实调用；质量检查是确定性代码，发现静态问题时再发起一次模型修复。这并非独立智能体的自治协商系统。

## 架构与取舍

```mermaid
flowchart LR
  U[浏览器工作室] -->|REST| S[Node HTTP 服务]
  S --> D[(SQLite)]
  S --> R[任务编排器]
  R --> P[需求规划 / 模型]
  P --> E[应用编码 / 模型]
  E --> Q[HTML 与脚本语法检查]
  Q -->|失败时修复一次| E
  Q -->|成功| V[保存新版本]
  R -->|可重放的 SSE| U
  U --> F[受限 iframe 预览]
  F -->|受来源和令牌校验的消息桥| U
  U -->|读写当前项目数据| S
```

- **原生 Node + 浏览器模块**：原型规模下减少安装、构建和部署故障面，前后端仍通过清晰 API 分层。接口和存储可独立替换。
- **完整 HTML 应用**：不安装模型生成的依赖，不执行任意服务端命令。牺牲多文件框架项目能力，换取可靠预览和可移植导出。
- **SQLite + 单进程编排**：足够支撑小规模笔试体验；版本写入、任务创建使用事务。需要持久化磁盘，不支持无状态函数平台和多副本共享此运行状态。
- **先保存成功版本**：生成中可以查看代码流，但在完整文档通过检查前不会替换预览。
- **恢复代码不恢复业务数据**：同一项目的应用数据跨版本共享，避免恢复页面时丢失用户输入。若版本改变数据结构，需由生成代码做兼容迁移。

## 隔离、配额和边界

- 预览 iframe 开放 `allow-scripts allow-forms`，支持 JavaScript 表单的 submit 事件；不开放同源权限、弹窗或顶层导航。实际表单联网提交仍由 CSP `form-action 'none'` 阻止。
- 预览响应设置 CSP，禁止联网、外部脚本、外部图片和嵌套对象。UI 由内联 CSS、SVG 与 JS 构成。
- 页面通过 `window.atomStore.get(key, fallback)` / `set(key, value)` 异步保存 JSON 数据。父页面验证 iframe 来源窗口和随机令牌，再调用有项目归属校验的 API。每个项目最多 40 个键，每次请求最多 64KB。
- 会话 Cookie 为 HttpOnly、SameSite=Lax；外部 HTTPS 部署时根据 `PUBLIC_ORIGIN` 或 Render 提供的外部 URL 启用 Secure。写接口检查 Origin，拒绝跨站请求。
- 代码默认每会话每天 8 次、全站每天 40 次、最多 2 个并行任务；当前线上保留 8/40 次额度，并发设为 1。额度按 UTC 日期计算。每次任务包含规划、编码及最多一次自动静态修复。额度包含失败和取消的任务，不等同于精确费用上限。
- 同一连接来源地址最多 240 个 API 请求/分钟；反向代理后的用户可能共享此限制。匿名会话可重建，不能代替生产级账户与风控；全站额度用于兜底。
- 静态检查覆盖文档结构和普通内联脚本语法，**不能证明业务逻辑正确**。运行错误通过消息桥反馈，用户可以将错误发给智能体修复。没有自动浏览器验收闭环。
- 预览的“页面已加载”来自实际 load 事件，不代表异步初始化或业务功能通过验收。版本对比依据源码类别判断是否变化，不将代码变化等同于满足需求；旧版没有构建起点记录时明确按相邻保存版本对比。
- 目前支持纯前端单页应用。不包含真实支付、邮件、第三方数据连接、账户系统或多人协作。分享链接只展示页面快照，不能打开或操作作者的工作室；代码中原本写入的内容会随页面分享。
- 生成中的 SSE 支持重连；刷新页面可重新接入运行任务。服务进程重启后，未完成任务标记为中断，已有版本与数据保留，不会自动继续耗费模型额度。
- 等待连接、已连接等待内容和实际文本输出分别显示。规划请求最多 45 秒；流式编码/修复 60 秒无首段文本或 30 秒无新增文本时失败，单次编码/修复总时限为 180 秒。非流式模式使用请求总时限，不把等待完整 JSON 误判为断流。可通过 `.env.example` 中的 `AI_*_TIMEOUT_MS` 调整。心跳不算模型正文。前端每 5 秒核对任务状态，避免事件流中断后一直转圈。
- 无注册意味着没有跨设备找回功能；清除 Cookie 后无法恢复该匿名工作室。应先导出重要代码。

## 测试

```sh
node --test tests/*.test.mjs
```

自动测试使用内存 SQLite、临时磁盘和本地假模型流，不访问付费模型。覆盖会话隔离、生成幂等、版本恢复分支、SSE 重放、重启持久化、任务中断与取消、生成失败保留版本、请求校验、配额、CSP 和流式响应解析。真实模型与界面验收记录见 [VALIDATION.md](VALIDATION.md)。

启动冒烟检查：`node scripts/smoke.mjs` 会启动独立的内存服务，检查页面、静态资源、健康接口和模板目录；`node scripts/smoke.mjs https://你的域名` 可对已部署服务做相同的只读检查。GitHub Actions 使用 Node 24 自动运行测试和冒烟检查，不需要任何模型密钥。

## 部署

### Docker / 自有服务器

```sh
cp .env.example .env
# 在 .env 中填好模型配置和 PUBLIC_ORIGIN=https://你的域名
docker compose up --build -d
```

`compose.yaml` 挂载 `form-data` 持久卷。通过支持 SSE 的反向代理转发到 3210 端口，关闭响应缓冲并把代理超时设置为至少 240 秒。公网服务必须使用 HTTPS。健康检查：`GET /healthz`。

容器入口会初始化挂载数据目录的权限，再通过 `su-exec` 以 `node` 普通用户运行应用，兼容平台新建的 root 所有持久卷。

### Railway

连接 GitHub 仓库，使用 Dockerfile 构建，挂载 500MB 持久卷到 `/app/data`。设置 `DATA_DIR=/app/data`、`HOST=0.0.0.0`、`PORT=3210`、`PUBLIC_ORIGIN=https://你的域名`，再在平台中配置服务端模型变量。当前线上使用 `AI_STREAM=false`、单任务并发，已封存模型密钥。

2026-12-02 已验证公网模板创建、数据写入与刷新恢复、重新部署后数据保留、真实模型生成 v2、分享隔离和撤回。10 路由公网冒烟检查通过，详见 [VALIDATION.md](VALIDATION.md)。免费资源有额度和休眠限制，不能视为永久在线保证。

### Render

仓库根目录提供 `render.yaml`，可从 GitHub 仓库创建 Blueprint。默认离线模式；完成部署后在服务环境变量中设置模型配置并将 `AI_PROVIDER` 改为 `anthropic` 或 `openai`。Render 的 `RENDER_EXTERNAL_URL` 自动用于来源校验，绑定自定义域名时设置 `PUBLIC_ORIGIN`。

此配置使用持久化磁盘，需选择支持磁盘的计划，可能产生平台费用，创建前核对定价。没有磁盘的免费实例或 Vercel 无状态函数会丢失 SQLite 数据，不适合当前架构。Docker 镜像已在 Railway 构建并运行；Render 配置尚未实际部署验收。

## 目录

```text
server.mjs           服务启动与退出
lib/server.mjs       HTTP API、会话、配额与 SSE
lib/store.mjs        SQLite 表与事务
lib/runner.mjs       生成编排、取消与事件分发
lib/provider.mjs     Anthropic / OpenAI 兼容流适配
lib/sandbox.mjs      静态检查、预览消息桥与导出运行时
lib/demo.mjs         明确标注的离线模板与初始示例
lib/templates.mjs    六个起始模板、目录、交互预览与缩略图
lib/publication.mjs  分享快照页面与隔离应用响应
lib/review.mjs       版本变化证据与临时对比预览
public/             工作室界面
scripts/smoke.mjs    本地/部署后启动检查
tests/              Node 原生测试
SUBMISSION.md       笔试说明与在线提交链接
VALIDATION.md       测试与真实模型验收记录
HOME-TEMPLATES.md    首页与模板流程对照及验收
REQUIREMENTS.md      需求完成情况与验收入口
DEPLOYMENT.md        部署操作与提交前检查
EVALUATION.md        五个评估维度、证据与质量边界
```

后续优先级：P0 加入浏览器业务验收与自动修复，记录成功率、耗时和费用；P1 改善模板局部修改、用量计量与持久任务队列；P2 扩展多文件工程、隔离构建和多人协作。

2026-12-02 根据实际 Atoms 体验调整了工作区，新增生成版本提示并修复预览表单交互，随后补齐首页、模板库和模板定制流程。变更与验收详见 [UI-UPDATE-2026-12-02.md](UI-UPDATE-2026-12-02.md)、[HOME-TEMPLATES.md](HOME-TEMPLATES.md)。
