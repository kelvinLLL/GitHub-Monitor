# Monitor Frontend Handoff (for AI Coding Agent)

> **For Claude/Codex:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在现有后端抓取能力基础上，按计划文档完成“可用前端”（Feed / Projects / Settings）并打通前后端闭环。

**Architecture:** 保留已有 `ingest + cron` 核心链路，新增统一数据读取与项目管理 API（兼容 `fs/db` 存储），前端使用 App Router 页面与可复用组件渲染时间线、项目管理和设置页。

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind CSS, Vitest, Drizzle/libSQL

---

## 1. Current Snapshot (as of 2026-03-12)

### 1.1 Branch & baseline
- Branch: `codex/phase1-foundation`
- Base commit: `82bc3f8`

### 1.2 Completed work
- Phase 1 backend chain is implemented:
  - `POST /api/cron/fetch` with `CRON_SECRET` auth
  - GitHub Release + merged PR fetch
  - Deduplication via `githubId`
  - `fs` / `db` backend support in `lib/ingest.ts`
- README switched to filesystem-first local usage.
- Existing tests green:
  - `tests/db/*`
  - `tests/github/*`
  - `tests/ingest/*`
  - `tests/api/cron-fetch-route.test.ts`

### 1.3 In-progress (RED tests already written)
The following test files are present but currently failing because routes are missing:
- `tests/api/events-route.test.ts`
- `tests/api/projects-routes.test.ts`
- `tests/api/refresh-route.test.ts`

Current failure mode:
- Module not found:
  - `@/app/api/events/route`
  - `@/app/api/projects/route`
  - `@/app/api/projects/[id]/route`
  - `@/app/api/refresh/route`

## 2. Hard Requirements

1. Keep both storage backends working:
   - `STORAGE_BACKEND=fs`
   - `STORAGE_BACKEND=db` (or default)
2. Do not break existing `/api/cron/fetch` behavior.
3. Frontend must be usable on desktop and mobile.
4. Frontend should reflect the design direction from plan:
   - `/monitor` feed timeline
   - `/monitor/projects` project management
   - `/monitor/settings` settings page
5. Keep TDD workflow:
   - RED (already written for APIs)
   - GREEN (implement minimal code)
   - run full verification

## 3. Execution Plan

### Task 1: Implement API data surface (make existing RED tests pass)

**Files to create:**
- `app/api/events/route.ts`
- `app/api/projects/route.ts`
- `app/api/projects/[id]/route.ts`
- `app/api/refresh/route.ts`
- `lib/store.ts` (or equivalent unified read/write layer)

**Expected API contracts (from tests):**
- `GET /api/events?type=pr` -> `{ events: [...] }` with `project` info embedded
- `POST /api/projects` -> `201` and `{ project: ... }`
- `GET /api/projects` -> `{ projects: [...] }`
- `DELETE /api/projects/[id]` -> `200` on success
- `POST /api/refresh` -> `{ ok: true, projectsScanned, newEventsInserted }`

**Run:**
```bash
npm run test -- tests/api/events-route.test.ts tests/api/projects-routes.test.ts tests/api/refresh-route.test.ts
```

---

### Task 2: Build frontend routes and layout shell

**Files to create/modify:**
- `app/page.tsx` (redirect to `/monitor`)
- `app/monitor/layout.tsx`
- `app/monitor/page.tsx`
- `app/monitor/projects/page.tsx`
- `app/monitor/settings/page.tsx`
- `components/Sidebar.tsx`

**Behavior:**
- Unified sidebar navigation (Feed / Projects / Settings)
- Mobile fallback layout (single-column, usable spacing)
- `/monitor` as default entry

---

### Task 3: Build feed & project interaction components

**Files to create:**
- `components/FilterBar.tsx`
- `components/EventCard.tsx`
- `components/ProjectCard.tsx`

**Behavior:**
- Feed list from `/api/events`
- Filters: event type + tag
- Event expand/collapse (body + stats)
- Manual refresh button calling `/api/refresh` then reload feed
- Project add/delete in `/monitor/projects` through API

---

### Task 4: Settings page (MVP usable version)

**Files to create/modify:**
- `app/monitor/settings/page.tsx`

**Behavior (MVP):**
- Show current backend mode (`fs`/`db`)
- Show operational notes (cron frequency / env requirements)
- Expose manual operational controls helpful for local use

---

### Task 5: Visual alignment to plan doc

**Files to modify:**
- `app/globals.css`
- Any page/component CSS classes

**Style requirements:**
- Dark devtool style
- Red accent (`#E94560` style direction)
- Clear typographic hierarchy
- No broken layout on mobile

---

### Task 6: Verification and delivery

**Run all:**
```bash
npm run test
npm run lint
npm run build
```

**Definition of done:**
1. All tests pass (including new API tests).
2. `/monitor` / `/monitor/projects` / `/monitor/settings` are functional.
3. Local FS mode can:
   - trigger refresh
   - read feed
   - add/delete projects
4. No regressions in existing backend tests.

## 4. Reference Files

- Current backend logic:
  - `lib/ingest.ts`
  - `lib/github.ts`
  - `app/api/cron/fetch/route.ts`
- Existing plans:
  - `docs/plans/2026-03-11-phase1-foundation.md`
  - `docs/plans/2026-03-12-frontend-phase3.md`
- RED tests to satisfy first:
  - `tests/api/events-route.test.ts`
  - `tests/api/projects-routes.test.ts`
  - `tests/api/refresh-route.test.ts`

## 5. Copy-Paste Prompt for AI Coding Agent

```text
You are continuing work in /Users/haojunliu/Easy/Projects/tools/github_monitor/monitor on branch codex/phase1-foundation.

Objective:
Implement the usable frontend per docs/plans/2026-03-12-frontend-phase3.md, starting with making existing API RED tests pass.

Mandatory sequence:
1) Make tests pass:
   - tests/api/events-route.test.ts
   - tests/api/projects-routes.test.ts
   - tests/api/refresh-route.test.ts
2) Build pages:
   - /monitor
   - /monitor/projects
   - /monitor/settings
3) Add components:
   - Sidebar, FilterBar, EventCard, ProjectCard
4) Ensure fs/db compatibility in new data access code.
5) Run and report:
   - npm run test
   - npm run lint
   - npm run build

Constraints:
- Keep existing /api/cron/fetch behavior unchanged.
- Keep STORAGE_BACKEND=fs flow first-class for local usage.
- Do not remove existing tests; extend only if needed.
- Use minimal, maintainable code.
```
