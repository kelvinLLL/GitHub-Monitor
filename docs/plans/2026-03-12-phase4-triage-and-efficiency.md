# Monitor Triage + Fetch Efficiency Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现你确认的优化项 `1/2/3/4/6`：通知处理状态、高级过滤与保存视图、ETag 条件请求、Rate Limit/Backoff、批量操作与快捷键。

**Architecture:** 在现有 `fs/db` 双后端基础上扩展三层能力：`数据模型`（event triage state、saved views、fetch cursors）、`抓取层`（ETag + rate/backoff manager）、`前端交互层`（批量 triage + keyboard）。抓取主链路继续保留 polling，不引入 webhook（明确排除优化项 5）。

**Tech Stack:** Next.js 16 App Router, TypeScript, Drizzle/libSQL, Vitest

---

## Scope Guardrails (严格范围)

本计划只实现：
1. 优化项 1：Inbox/Archived/Starred
2. 优化项 2：高级过滤 + Saved Views
3. 优化项 3：ETag 条件请求
4. 优化项 4：Rate limit + Backoff
5. 优化项 6：批量操作 + 快捷键

本计划明确不实现：
1. 优化项 5：Webhook + Polling 混合
2. 优化项 7：Health/Diagnostics
3. 优化项 8：多通道通知

---

### Task 1: Data Model Baseline (fs/db) + RED tests

**Files:**
- Modify: `lib/db/schema.ts`
- Modify: `lib/store.ts`
- Modify: `lib/types.ts`
- Create: `tests/db/schema-phase4.test.ts`
- Modify: `tests/ingest/fs-storage.test.ts`

**Step 1: Write failing schema tests (RED)**
- Add tests for:
  1. `event_states` table (`event_id`, `state`, `starred`, `updated_at`)
  2. `saved_views` table (`name`, `query_json`, `created_at`)
  3. `fetch_cursors` table (`project_id`, `endpoint`, `etag`, `last_modified`, `last_status`, `last_checked_at`)
- Run: `npm run test -- tests/db/schema-phase4.test.ts`
- Expected: FAIL (missing tables/exports)

**Step 2: Implement minimal schema**
- Extend `lib/db/schema.ts` with tables + indexes + unique constraints
- Keep names stable for manual SQL compatibility

**Step 3: Run schema tests (GREEN)**
- Run: `npm run test -- tests/db/schema-phase4.test.ts`
- Expected: PASS

**Step 4: Extend fs storage shape**
- Add optional arrays in fs storage file:
  - `eventStates`
  - `savedViews`
  - `fetchCursors`
- Ensure backward-compatible read for old files without these keys

**Step 5: Verify fs compatibility**
- Run: `npm run test -- tests/ingest/fs-storage.test.ts`
- Expected: PASS

---

### Task 2: Event Triage APIs (state/star/batch) with TDD

**Files:**
- Create: `app/api/events/[id]/state/route.ts`
- Create: `app/api/events/[id]/star/route.ts`
- Create: `app/api/events/batch/route.ts`
- Modify: `lib/store.ts`
- Create: `tests/api/event-triage-routes.test.ts`

**Step 1: Write failing API tests (RED)**
- Cases:
  1. `PATCH /api/events/:id/state` sets `inbox|archived`
  2. `PATCH /api/events/:id/star` sets true/false
  3. `POST /api/events/batch` applies one action to many ids
  4. invalid id/action returns 400
- Run: `npm run test -- tests/api/event-triage-routes.test.ts`
- Expected: FAIL (routes/functions missing)

**Step 2: Implement minimal store operations**
- Add store funcs:
  - `setEventState(eventId, state)`
  - `setEventStarred(eventId, starred)`
  - `batchUpdateEvents(ids, action)`
- Support both `fs` and `db`

**Step 3: Implement routes**
- Add zod body validation
- Return normalized payload with `ok` and updated count/item

**Step 4: Verify GREEN**
- Run: `npm run test -- tests/api/event-triage-routes.test.ts`
- Expected: PASS

---

### Task 3: Advanced Filters + Saved Views API

**Files:**
- Create: `app/api/views/route.ts`
- Create: `app/api/views/[id]/route.ts`
- Modify: `app/api/events/route.ts`
- Modify: `lib/store.ts`
- Create: `tests/api/views-routes.test.ts`
- Modify: `tests/api/events-route.test.ts`

**Step 1: Write failing tests for views routes (RED)**
- Cases:
  1. `POST /api/views` creates a view with query JSON
  2. `GET /api/views` returns latest views
  3. `DELETE /api/views/:id` removes a view
- Run: `npm run test -- tests/api/views-routes.test.ts`
- Expected: FAIL

**Step 2: Write failing filter tests (RED)**
- Extend events route test for new query keys:
  - `projectInclude`, `projectExclude`, `state`, `starred`
- Run: `npm run test -- tests/api/events-route.test.ts`
- Expected: FAIL on new assertions

**Step 3: Implement minimal view storage + events filtering**
- Add store funcs:
  - `listSavedViews`, `createSavedView`, `deleteSavedView`
- Extend `listEvents` filter input (add triage-aware fields)

**Step 4: Implement views routes + events route query parsing**
- Validate filter schema with zod
- Keep backward-compatible `type/tag/project` behavior

**Step 5: Verify GREEN**
- Run:
  - `npm run test -- tests/api/views-routes.test.ts`
  - `npm run test -- tests/api/events-route.test.ts`
- Expected: PASS

---

### Task 4: ETag Conditional Fetch (Release/PR)

**Files:**
- Modify: `lib/github.ts`
- Modify: `lib/ingest.ts`
- Modify: `lib/store.ts`
- Create: `tests/github/conditional-fetch.test.ts`
- Modify: `tests/ingest/ingest.test.ts`

**Step 1: Write failing conditional-fetch tests (RED)**
- Cases:
  1. When cursor has etag, request sends `If-None-Match`
  2. 304 response returns `notModified=true`
  3. 200 response updates etag/last-modified metadata
- Run: `npm run test -- tests/github/conditional-fetch.test.ts`
- Expected: FAIL

**Step 2: Implement typed fetch result envelope**
- Wrap release/pr results with metadata:
  - `status`, `etag`, `lastModified`, `notModified`, `items`

**Step 3: Wire ingest to cursor storage**
- For each project endpoint (`releases`, `pulls`):
  - read cursor
  - perform conditional fetch
  - on 304: skip parse/write, update check metadata
  - on 200: normal ingest + persist cursor

**Step 4: Verify GREEN**
- Run:
  - `npm run test -- tests/github/conditional-fetch.test.ts`
  - `npm run test -- tests/ingest/ingest.test.ts`
- Expected: PASS

---

### Task 5: Rate Limit + Backoff Manager

**Files:**
- Create: `lib/rate-limit.ts`
- Modify: `lib/ingest.ts`
- Create: `tests/ingest/rate-limit-manager.test.ts`

**Step 1: Write failing rate-limit tests (RED)**
- Cases:
  1. Parses `retry-after` and blocks until allowed
  2. Uses `x-ratelimit-reset` when remaining=0
  3. Secondary-limit fallback uses exponential backoff
  4. Hard-stop after max retries
- Run: `npm run test -- tests/ingest/rate-limit-manager.test.ts`
- Expected: FAIL

**Step 2: Implement `RateLimitManager` minimal API**
- Methods:
  - `onResponse(headers, status)`
  - `onError(err)`
  - `waitIfNeeded()`
- Keep pure utility (no framework deps)

**Step 3: Integrate into fetch cycle**
- Serialize outbound GitHub calls through manager checks
- Preserve current fetch-cycle return shape

**Step 4: Verify GREEN**
- Run: `npm run test -- tests/ingest/rate-limit-manager.test.ts`
- Expected: PASS

---

### Task 6: Frontend Triage UX (batch + keyboard + saved views)

**Files:**
- Modify: `app/monitor/page.tsx`
- Modify: `components/EventCard.tsx`
- Modify: `components/FilterBar.tsx`
- Create: `components/FeedToolbar.tsx`
- Create: `components/ShortcutHelp.tsx`
- Create: `tests/api/events-batch-integration.test.ts` (API-level safety net)

**Step 1: Write failing integration test for batch behavior (RED)**
- Verify archive/star batch API changes are reflected in events query filters
- Run: `npm run test -- tests/api/events-batch-integration.test.ts`
- Expected: FAIL

**Step 2: Implement feed selection model**
- Multi-select with checkbox and “select all visible”
- Batch actions: archive / star / restore inbox

**Step 3: Implement keyboard shortcuts**
- `j/k`: focus move
- `x`: toggle select current
- `y`: archive selected
- `s`: star selected
- `r`: refresh
- `?`: open shortcut help

**Step 4: Implement saved views panel (MVP)**
- Save current filters
- Apply/delete saved view

**Step 5: Verify GREEN**
- Run:
  - `npm run test -- tests/api/events-batch-integration.test.ts`
  - `npm run test`
- Expected: PASS

---

### Task 7: Docs + End-to-End Verification

**Files:**
- Modify: `README.md`
- Modify: `docs/plans/2026-03-12-optimization-research.md` (append decision snapshot)

**Step 1: Update README with new usage**
- Add:
  - triage states
  - advanced filters + saved views
  - keyboard shortcuts
  - note: webhook/diagnostics/notifications not included in this phase

**Step 2: Full verification**
- Run:
```bash
npm run test
npm run lint
npm run build
```
- Expected: all pass

**Step 3: Deliverable checklist**
- [ ] Can archive/star/restore single and batch events
- [ ] Can save/apply/delete filter views
- [ ] Ingest uses conditional fetch and handles 304
- [ ] Ingest obeys rate-limit/backoff rules
- [ ] Keyboard shortcuts work on Feed

---

## Suggested Commit Strategy (small and reviewable)

1. `feat(data): add phase4 schema and fs model scaffolding`
2. `feat(api): add event triage routes`
3. `feat(api): add saved views and advanced filters`
4. `feat(fetch): add conditional request cursor support`
5. `feat(fetch): add rate-limit backoff manager`
6. `feat(ui): add feed batch triage and keyboard shortcuts`
7. `docs: update readme and phase decision snapshot`

---

## Execution Notes

- Keep DB + FS parity for all new behaviors.
- Preserve existing `/api/cron/fetch` contract.
- Do not introduce webhook routes in this phase.
- Do not add diagnostics or external notification providers in this phase.
