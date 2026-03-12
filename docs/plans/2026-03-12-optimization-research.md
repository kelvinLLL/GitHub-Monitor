# Monitor 优化项调研与设计评审清单（8 项）

> 基线日期：2026-03-12
> 当前版本：已具备 Feed / Projects / Settings，可 URL 添加 repo、支持 path 层级、左侧树状状态提示。
> 目标：把“能看更新”升级为“可持续处理更新、低噪声、可扩展”。

---

## 1. 文档用途

这份文档用于让你逐条决定：
- 哪些优化要纳入下一阶段
- 先做哪些（优先级）
- 每项做到什么程度就算“完成”

每条优化都按同一结构给出：
1. 要解决的痛点
2. 外部优秀实践（可核验来源）
3. 我们工具的可落地设计（MVP 版本）
4. 数据/API/UI 变更范围
5. 风险与成本
6. 结论建议（建议纳入 / 可选 / 暂缓）

---

## 2. 总览优先级（建议）

| # | 优化项 | 用户价值 | 实现复杂度 | 建议优先级 | 建议结论 |
|---|---|---|---|---|---|
| 1 | 通知处理状态（inbox/archived/starred） | 高 | 中 | P0 | 建议纳入 |
| 2 | 过滤体系升级（reason/repo/参与度/保存视图） | 高 | 中 | P0 | 建议纳入 |
| 3 | ETag 条件请求 + 304 | 高 | 中 | P0 | 建议纳入 |
| 4 | Rate limit + backoff 调度 | 高 | 中高 | P0 | 建议纳入 |
| 5 | Webhook + Polling 混合抓取 | 高 | 高 | P1 | 分阶段纳入 |
| 6 | 操作友好（批量+快捷键） | 中高 | 中 | P1 | 建议纳入 |
| 7 | 可观测性（health/diagnostics） | 中高 | 中低 | P1 | 建议纳入 |
| 8 | 多通道通知路由（Slack/Telegram/Email） | 中 | 中高 | P2 | 可选纳入 |

---

## 3. 逐条设计评审

## 3.1 优化项 1：通知处理状态（Inbox / Archived / Starred）

### 痛点
当前时间线只展示“发生了什么”，但没有“我处理到哪了”。随着项目数量上升，信息会堆积，用户会反复看同一条事件。

### 外部实践
- Octobox 的核心价值就是增加 `archived` 状态，并在有新活动时自动回到 inbox。
- GitHub 官方通知系统支持 Done/Saved 等 triage 行为。

### 我们的 MVP 设计
- 每条 event 增加用户侧处理状态：
  - `inbox`（默认）
  - `archived`（已处理）
  - `starred`（重点跟进）
- 当同 repo 出现新事件时：
  - 旧的 archived 事件不强制改变
  - 但 repo 在左侧树和 General 区进入“有新动态”高亮

### 变更范围
- 数据：新增 `event_states`（或 `events.state` + `events.starred`）
- API：
  - `PATCH /api/events/:id/state`
  - `PATCH /api/events/:id/star`
  - `POST /api/events/batch`
- UI：
  - EventCard 增加 Archive/Star
  - General 支持“仅看 inbox”

### 风险与成本
- 风险：未来多用户时状态归属要按 user 隔离
- 成本：中（约 1 个迭代）

### 建议
建议纳入（P0）。这是把“浏览器”升级为“工作台”的关键。

---

## 3.2 优化项 2：过滤体系升级（reason/repo/参与度/保存视图）

### 痛点
当前筛选仅 type/path，不足以降噪。用户无法快速复用“我常用的一组过滤条件”。

### 外部实践
- github-notifications-rss 支持 `participating_only`、reason 过滤、repo include/exclude。
- Octobox 支持多维筛选和前缀搜索。

### 我们的 MVP 设计
- 增加过滤维度：
  - `reason`（release/pr/mention/assign/ci_activity 等）
  - `repo include/exclude`
  - `participating_only`（后续若接 notifications API）
- 支持 Saved Views：
  - 例如 “AI 目录里今日更新 + PR only”

### 变更范围
- 数据：`saved_views`（name, query_json, created_at）
- API：
  - `GET/POST /api/views`
  - `DELETE /api/views/:id`
- UI：
  - FilterBar 增加 Advanced Filters
  - 可保存当前筛选为 View

### 风险与成本
- 风险：过滤表达式设计不当会复杂难维护
- 成本：中（1 个迭代）

### 建议
建议纳入（P0），直接改善日常可用性。

---

## 3.3 优化项 3：ETag 条件请求 + 304 降本

### 痛点
目前每次抓取都完整请求 release/pr 列表，重复数据多，浪费限额和时间。

### 外部实践
- GitHub REST 最佳实践明确建议使用 `ETag`/`If-None-Match` 与 `Last-Modified` 条件请求。
- 命中 `304 Not Modified` 时，不消耗 primary rate limit（在正确授权条件下）。

### 我们的 MVP 设计
- 针对每个 repo + endpoint 保存：
  - `etag`
  - `last_modified`
  - `last_status`
  - `last_checked_at`
- 下次请求带条件头：
  - `If-None-Match`
  - `If-Modified-Since`
- 收到 304：跳过解析与写库，仅更新 check 元数据

### 变更范围
- 数据：`fetch_cursors` 表（repo_id, endpoint, etag, last_modified...）
- 抓取层：`lib/github.ts` + `lib/ingest.ts`
- 监控：Settings 显示 200/304 比例

### 风险与成本
- 风险：不同 endpoint 的缓存语义不同，需要按 endpoint 粒度管理
- 成本：中

### 建议
建议纳入（P0）。这是最稳妥的性能与配额优化。

---

## 3.4 优化项 4：Rate limit + Backoff 调度

### 痛点
遇到 403/429 时，如果没有统一退避策略，会出现连续失败甚至触发封禁风险。

### 外部实践
- GitHub rate limit 文档要求按 `retry-after` / `x-ratelimit-reset` 处理，secondary limit 用指数退避。
- GitHub best practices 建议串行/队列化请求，避免并发打爆。

### 我们的 MVP 设计
- 引入统一 `RateLimitManager`：
  - 解析响应头
  - 计算 next-allowed-time
  - 对每个抓取任务排队
- 失败重试策略：
  - 首次 1 分钟
  - 后续指数退避（1m, 2m, 4m, 8m）
  - 达上限后落告警

### 变更范围
- 代码：抓取调度器抽象（请求队列 + 全局节流）
- Settings：显示当前 limit/remaining/reset
- 日志：记录每次 limit 命中与恢复点

### 风险与成本
- 风险：队列模型写不好会拖慢正常抓取
- 成本：中高

### 建议
建议纳入（P0），与 ETag 一起做效果最好。

---

## 3.5 优化项 5：Webhook + Polling 混合抓取

### 痛点
纯轮询有延迟，且会产生无效请求。只做 webhook 又有丢事件风险。

### 外部实践
- GitHub API best practices：避免纯 polling，优先 webhook。
- Webhook best practices：10 秒内 ACK、异步处理、签名校验、可重放。

### 我们的 MVP 设计
- 新增 webhook 接入（仓库级或 app 级）：
  - `POST /api/webhooks/github`
  - 校验 `X-Hub-Signature-256`
  - 记录 `X-GitHub-Delivery` 去重
- 处理策略：
  - 先快速 ACK（<10s）
  - 将 payload 入队异步处理
- Polling 继续保留，作为兜底同步（例如每 3h）

### 变更范围
- 数据：`webhook_deliveries`（delivery_id, event, status）
- API：webhook route + replay protection
- 运维：Webhook secret、重投递面板

### 风险与成本
- 风险：公网可用性、签名校验、重放攻击处理
- 成本：高

### 建议
分阶段纳入（P1）。先保持 polling 稳定，再接 webhook。

---

## 3.6 优化项 6：操作友好（批量操作 + 快捷键）

### 痛点
当事件多时，鼠标逐条处理效率很低。

### 外部实践
- Octobox 提供 Gmail 风格快捷键和批量 triage。

### 我们的 MVP 设计
- 列表支持多选 + 批量：
  - 批量 archive
  - 批量 star
  - 批量恢复 inbox
- 快捷键：
  - `j/k` 上下
  - `x` 选择
  - `y` archive
  - `s` star
  - `r` refresh

### 变更范围
- UI：Feed 列表增加 selection 状态管理
- API：`POST /api/events/batch`
- 可访问性：快捷键帮助浮层 `?`

### 风险与成本
- 风险：快捷键与输入框冲突，需要 focus 边界
- 成本：中

### 建议
建议纳入（P1）。用户体感提升明显。

---

## 3.7 优化项 7：可观测性（Health + Diagnostics）

### 痛点
抓取失败时当前反馈不够结构化，难定位“token、网络、配额、配置”哪一层出问题。

### 外部实践
- github-notifications-rss 提供 `/health`（ok/degraded/error）。
- github-release-monitor 提供系统诊断页（连接与通知配置测试）。

### 我们的 MVP 设计
- 新增健康接口：`GET /api/health`
  - overall: ok/degraded/error
  - 最近抓取时间、失败项目数、最近错误摘要
  - rate-limit 快照
- Settings 增加 Diagnostics 区：
  - GitHub API 测试
  - 存储读写测试
  - Cron 配置检查

### 变更范围
- 数据：`fetch_runs`/`fetch_errors` 聚合查询
- API：`/api/health`, `/api/diagnostics/test-*`
- UI：settings 诊断面板

### 风险与成本
- 风险：诊断接口泄露内部信息，需鉴权或本地限定
- 成本：中低

### 建议
建议纳入（P1）。有助于稳定运营与排障。

---

## 3.8 优化项 8：多通道通知路由（Slack / Telegram / Email）

### 痛点
目前通知只在页面内可见，用户离开页面后容易错过重要更新。

### 外部实践
- Argus：支持 WebHook/Slack/Gotify 等下游通知。
- github-release-monitor：SMTP + Apprise 多平台通知。

### 我们的 MVP 设计
- 先做 Rule-based 通知：
  - 触发条件：`path/type/repo/keyword`
  - 动作：Slack webhook / Telegram bot / Email（三选一先落地）
- 去重与防打扰：
  - 同 repo 同版本在 24h 内仅通知一次
  - 支持静默时段

### 变更范围
- 数据：`notification_rules`, `notification_deliveries`
- Worker：异步发送队列
- UI：Settings 的通知规则管理

### 风险与成本
- 风险：渠道配置复杂、失败重试策略需要设计
- 成本：中高

### 建议
可选纳入（P2）。建议在核心信息流稳定后再做。

---

## 4. 推荐路线图（3 个迭代）

## 迭代 A（稳定与降噪，建议立即开始）
- 优化项 1：通知状态
- 优化项 2：高级过滤 + 保存视图
- 优化项 3：ETag 条件请求
- 优化项 4：Rate limit/backoff

---

## 5. 决策快照（2026-03-12）

已确认本阶段执行：
- `1` 通知处理状态（Inbox/Archived/Starred）
- `2` 过滤体系升级 + Saved Views
- `3` ETag 条件请求 + 304
- `4` Rate limit + Backoff
- `6` 批量操作 + 快捷键

暂不执行：
- `5` Webhook + Polling 混合抓取
- `7` Health/Diagnostics
- `8` 多通道通知

交付目标：
- 用户可以“处理完一批更新且不会反复被打扰”
- 抓取成本显著下降，失败率可控

## 迭代 B（时效与体验）
- 优化项 5：Webhook 混合模式（先接 release 事件）
- 优化项 6：批量与快捷键
- 优化项 7：Health/Diagnostics

交付目标：
- 更新更及时
- 日常操作效率提升
- 故障可快速定位

## 迭代 C（通知扩展）
- 优化项 8：多通道通知路由

交付目标：
- 形成“页面内工作台 + 外部提醒”的完整闭环

---

## 5. 你的评审清单（可直接打勾）

请你逐项给出：`纳入 / 观察 / 暂缓`。

- [ ] 1. 通知处理状态（Inbox/Archived/Starred）
- [ ] 2. 高级过滤与保存视图
- [ ] 3. ETag 条件请求
- [ ] 4. Rate limit + backoff
- [ ] 5. Webhook + Polling 混合抓取
- [ ] 6. 批量操作与快捷键
- [ ] 7. Health + Diagnostics
- [ ] 8. 多通道通知路由

如果你愿意，我下一步会基于你的勾选结果输出一份**可直接执行的实现计划**（任务粒度到文件级、接口级、测试级）。

---

## 6. 参考资料（调研来源）

- Octobox README（archived/starred/filter/keyboard）  
  https://github.com/octobox/octobox
- GitHub Notifications RSS（reason/repo/participating/health）  
  https://github.com/timkicker/github-notifications-rss
- Argus README（interval monitor + webhook/notify）  
  https://github.com/release-argus/Argus
- GitHub Release Monitor README（过滤、通知、诊断）  
  https://github.com/iamspido/github-release-monitor
- GitHub REST Best Practices（avoid polling、conditional requests）  
  https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api
- GitHub REST Rate Limits  
  https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
- GitHub Webhook events & headers  
  https://docs.github.com/en/webhooks/webhook-events-and-payloads
- GitHub Webhook Best Practices  
  https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks
- GitHub Notifications 配置与 triage 能力  
  https://docs.github.com/en/subscriptions-and-notifications/get-started/configuring-notifications
