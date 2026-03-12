# Monitor Phase 1 Foundation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 完成 MVP Phase 1：初始化可运行的 Next.js 工程基础、数据库模型、GitHub 拉取封装与 `/api/cron/fetch` 拉取入口。

**Architecture:** 采用 App Router + API Route，核心逻辑放在 `lib/*`，路由层只做鉴权与调用。数据持久化使用 Turso + Drizzle，抓取流程先覆盖 Release/PR 拉取与去重入库，LLM 摘要留给 Phase 2。

**Tech Stack:** Next.js 16, TypeScript, Drizzle ORM, @libsql/client, Vitest

---

### Task 1: Testing + Dependency Baseline

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `tests/setup.ts`

**Step 1: Add test dependencies**

Install:
```bash
npm install drizzle-orm @libsql/client zod
npm install -D vitest @vitest/coverage-v8
```

**Step 2: Wire test script**

`package.json` scripts include:
```json
{
  "test": "vitest run"
}
```

**Step 3: Add vitest config**

`vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
    },
  },
});
```

**Step 4: Verify baseline**

Run: `npm run test`  
Expected: 0 test files (or PASS with empty suite)

### Task 2: Database Schema + Env Loader (TDD)

**Files:**
- Create: `lib/types.ts`
- Create: `lib/db/schema.ts`
- Create: `lib/db/client.ts`
- Create: `tests/db/client.test.ts`
- Create: `tests/db/schema.test.ts`

**Step 1: Write failing tests**

Test cases:
1. `projects` 表字段与唯一约束存在
2. `events` 表 `githubId` 唯一，`projectId` 外键存在
3. 缺少 `TURSO_URL` 或 `TURSO_AUTH_TOKEN` 时抛错

**Step 2: Run to confirm RED**

Run: `npm run test -- tests/db`  
Expected: FAIL，提示模块/导出不存在

**Step 3: Minimal implementation**

- `schema.ts` 定义 `projects/events/summaries` 三表与索引
- `client.ts` 暴露 `getDb()`，内部使用环境变量创建 `createClient` + `drizzle`

**Step 4: Verify GREEN**

Run: `npm run test -- tests/db`  
Expected: PASS

### Task 3: GitHub API Client (TDD)

**Files:**
- Create: `lib/github.ts`
- Create: `tests/github/client.test.ts`

**Step 1: Write failing tests**

Test cases:
1. `fetchRecentReleases` 调用正确 endpoint 并映射字段
2. `fetchRecentClosedPulls` 调用正确 endpoint 并映射字段
3. 非 2xx 响应抛出包含仓库信息的错误

**Step 2: Run RED**

Run: `npm run test -- tests/github/client.test.ts`  
Expected: FAIL

**Step 3: Implement minimal client**

- 封装 `fetchGitHubJson`（带 token header）
- 导出 `fetchRecentReleases`、`fetchRecentClosedPulls`
- 统一返回 `GitHubRelease` / `GitHubPullRequest` 结构

**Step 4: Run GREEN**

Run: `npm run test -- tests/github/client.test.ts`  
Expected: PASS

### Task 4: Cron Fetch Route + Ingestion Service (TDD)

**Files:**
- Create: `lib/ingest.ts`
- Modify: `lib/types.ts`
- Create: `app/api/cron/fetch/route.ts`
- Create: `tests/ingest/ingest.test.ts`
- Create: `tests/api/cron-fetch-route.test.ts`

**Step 1: Write failing tests**

Test cases:
1. 只对未存在 `githubId` 的事件入库
2. `CRON_SECRET` 校验失败时返回 401
3. 成功时返回新增事件数量与项目数量

**Step 2: Run RED**

Run: `npm run test -- tests/ingest tests/api`  
Expected: FAIL

**Step 3: Implement minimal code**

- `ingest.ts`：项目遍历、release/pr 拉取、去重判断、写入
- `route.ts`：header 校验 + 调用 `runFetchCycle`

**Step 4: Run GREEN**

Run: `npm run test -- tests/ingest tests/api`  
Expected: PASS

### Task 5: Phase 1 Verification

**Files:**
- Modify: `README.md`

**Step 1: Update docs**

补充：
1. 环境变量清单
2. 本地运行与测试命令
3. `/api/cron/fetch` 手动触发示例

**Step 2: Full verification**

Run:
```bash
npm run lint
npm run test
npm run build
```

Expected: 全部通过
