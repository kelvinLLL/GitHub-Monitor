# Monitor Frontend (Phase 3) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 完成可用前端（Feed / Projects / Settings），实现从抓取到页面可视化的闭环。

**Architecture:** 通过统一数据访问层屏蔽 `fs/db` 差异，API Route 提供前端读写接口，前端页面采用 App Router + 客户端组件交互。

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Vitest

---

### Task 1: 数据访问层与 API（TDD）
- 新增读取层：统一 list events/projects、add/delete project
- 新增 API：
  - `GET /api/events`
  - `GET/POST /api/projects`
  - `DELETE /api/projects/[id]`
  - `POST /api/refresh`

### Task 2: 前端页面结构
- `app/page.tsx` 重定向到 `/monitor`
- `app/monitor/layout.tsx` + `components/Sidebar.tsx`
- `/monitor`、`/monitor/projects`、`/monitor/settings`

### Task 3: 组件与交互
- `EventCard`, `ProjectCard`, `FilterBar`
- Feed 筛选、展开/收起
- 项目新增/删除
- 手动刷新并回流页面

### Task 4: 样式对齐与响应式
- 深色开发者风格 + 红色强调
- 移动端单栏、桌面端侧边栏布局

### Task 5: 验证
- `npm run test`
- `npm run lint`
- `npm run build`
