# Monitor

GitHub 项目更新监测面板（Release + Merged PR）。
当前已实现完整本地闭环：`抓取 -> 存储 -> API -> 前端页面展示与操作`。

## 1. 快速开始（推荐：本地文件存储）

### 1.1 安装依赖

```bash
npm install
```

### 1.2 配置环境变量

创建 `.env.local`：

```bash
STORAGE_BACKEND=fs
STORAGE_FILE_PATH=./data/monitor-storage.json
MONITOR_PROJECTS=vercel/next.js,openai/openai-cookbook

GITHUB_TOKEN=ghp_xxx
CRON_SECRET=your_cron_secret
```

说明：
- `STORAGE_BACKEND=fs`：使用本地 JSON 存储
- `STORAGE_FILE_PATH`：本地数据文件路径
- `MONITOR_PROJECTS`：首次初始化时写入的监控项目列表

### 1.3 启动

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)，会自动跳转到 `/monitor`。

## 2. 如何使用前端

### 2.1 Feed 页面（`/monitor`）
- 查看 Release / PR 时间线
- 顶部筛选：按类型、路径 tag、状态（Inbox/Archived）、Starred/Unstarred
- 支持关键词搜索（匹配标题、正文、作者、repo、path/tag、摘要）
- 支持 `project include / exclude`（支持 `,`、`;`、`；`、换行分隔）
- 支持保存/应用/删除 Saved Views（保存当前筛选组合）
- 支持批量操作：Archive / Restore Inbox / Star / Unstar
- 点击 `Refresh Now` 触发一次抓取并自动刷新列表
- 单条事件支持直接 Archive/Restore 和 Star/Unstar
- 卡片支持展开查看详情（原始描述、变更统计、GitHub 链接）
- 如果事件存在摘要，会优先显示摘要内容
- 内置快捷键：
  - `j/k`：移动焦点
  - `x`：选择当前焦点事件
  - `y`：归档选中事件
  - `s`：星标选中事件
  - `r`：刷新
  - `?`：打开快捷键帮助

### 2.2 Projects 页面（`/monitor/projects`）
- 添加监控项目（支持 GitHub URL 或 owner/repo）
- 用 `path` 建立层级分类（例如 `ai/agentic/coding`）
- 删除已有项目
- 查看项目最近抓取时间和 stars

### 2.3 Settings 页面（`/monitor/settings`）
- 查看当前后端模式（`fs` 或 `db`）
- 在页面内直接操作：
  - `Refresh Now`：调用 `/api/refresh`
  - `Run Cron Fetch`：填写 `CRON_SECRET` 后调用 `/api/cron/fetch`
- 查看 cron 调用示例命令

### 2.4 左侧 Repo Tree
- 像文件系统一样按 `path` 展开目录
- 自动记住你展开/折叠过的目录（本地浏览器持久化）
- 每个 repo 会显示“今日更新”状态（红点 + 数量）
- 点击 repo 会跳到 `General` 并自动按该仓库筛选
- 右键 repo 可直接移动到新的目录路径（`Move to folder...`）

## 3. API 一览

- `POST /api/cron/fetch`：带 `x-cron-secret` 的抓取入口
- `POST /api/refresh`：前端手动刷新入口（无 secret）
- `GET /api/events`：事件列表（支持 `type`、`tag`、`state`、`starred`、`projectInclude`、`projectExclude`、`project`）
- `PATCH /api/events/[id]/state`：设置事件状态（`inbox|archived`）
- `PATCH /api/events/[id]/star`：设置事件星标（`true|false`）
- `POST /api/events/batch`：批量更新事件（`archive|restoreInbox|star|unstar`）
- `GET /api/views`：读取 Saved Views
- `POST /api/views`：保存当前筛选视图
- `DELETE /api/views/[id]`：删除 Saved View
- `GET /api/projects`：项目列表
- `POST /api/projects`：新增项目
- `DELETE /api/projects/[id]`：删除项目

## 4. 数据存储模式

### 4.1 fs 模式（默认推荐）
- 使用 `STORAGE_FILE_PATH` 指向的 JSON 文件持久化
- 自动维护 `projects / events / summaries / eventStates / savedViews / fetchCursors`
- 适合本地开发和轻量部署

### 4.2 db 模式（Turso/libSQL）
配置：

```bash
STORAGE_BACKEND=db
TURSO_URL=libsql://your-db.turso.io
TURSO_AUTH_TOKEN=your_turso_token
GITHUB_TOKEN=ghp_xxx
CRON_SECRET=your_cron_secret
```

说明：当前仓库仍以手动建表为主（未集成迁移命令）。

## 5. 整体实现细节

### 5.1 抓取链路
1. `POST /api/cron/fetch`（或 `/api/refresh`）触发 `runFetchCycle()`
2. 读取监控项目列表
3. 读取每个项目的 `fetch cursor`（ETag/Last-Modified）
4. 调用 GitHub API 拉取 Releases + Closed PR（条件请求）
5. 处理 304（未变更）并更新 cursor 检查时间
6. 处理 200 并写入新 cursor（etag/last-modified/status）
7. 过滤 merged PR、按 `githubId` 去重写入存储
8. 通过 `RateLimitManager` 处理 `retry-after`、`x-ratelimit-reset`、次级限流退避
9. 返回 `projectsScanned/newEventsInserted`

### 5.2 前端架构
- 路由：
  - `app/monitor/page.tsx`（Feed）
  - `app/monitor/projects/page.tsx`（项目管理）
  - `app/monitor/settings/page.tsx`（设置与运维）
- 组件：
  - `Sidebar`、`FilterBar`、`FeedToolbar`、`EventCard`、`ShortcutHelp`、`ProjectCard`、`SettingsActions`
- API 适配：
  - `lib/store.ts` 统一封装 fs/db 读写差异

### 5.3 样式
- 轻色信息面板风格
- 以蓝/灰为主，红色仅用于“今日更新”与风险提示
- 响应式布局：移动端单栏、桌面端侧栏

## 6. 验证命令

```bash
npm run test
npm run lint
npm run build
```

## 7. 当前边界

已实现：
- 抓取主链路（Release + Merged PR）
- fs/db 双后端
- Feed/Projects/Settings 可用前端
- Triage（Inbox/Archived/Starred）与批量操作
- Saved Views 与高级过滤
- ETag 条件抓取与限流退避
- 前端内手动刷新与 cron 调用

未实现（后续迭代）：
- 自动数据库 migration
- LLM 摘要生成接口（`/api/analyze`）
- Webhook + Polling 混合抓取
- Health/Diagnostics 观测页
- 多通道通知（Slack/邮件等）
