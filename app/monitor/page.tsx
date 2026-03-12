"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";

import { EventCard } from "@/components/EventCard";
import { FeedToolbar } from "@/components/FeedToolbar";
import { FilterBar } from "@/components/FilterBar";
import { ShortcutHelp } from "@/components/ShortcutHelp";
import {
  buildEventsSearchParams,
  type FeedFilterState,
  savedViewQueryToFilters,
} from "@/lib/feed-query";
import type { EventBatchAction } from "@/lib/types";

type FeedEvent = {
  id: number;
  eventType: "release" | "pr";
  title: string;
  body: string | null;
  author: string | null;
  url: string;
  changedFiles: number | null;
  additions: number | null;
  deletions: number | null;
  publishedAt: string | null;
  fetchedAt: string;
  state: "inbox" | "archived";
  starred: boolean;
  project: {
    owner: string;
    repo: string;
    tag: string | null;
  };
  summary: {
    content: string;
    model: string;
    createdAt: string;
  } | null;
};

type EventsResponse = {
  events: FeedEvent[];
  tags?: string[];
};

type SavedView = {
  id: number;
  name: string;
  query: Record<string, unknown>;
  createdAt: string;
};

type ViewsResponse = {
  views: SavedView[];
};

type TreeMetaResponse = {
  updatedTodayCount: number;
  items: Array<{
    owner: string;
    repo: string;
    status: {
      hasUpdateToday: boolean;
      todayCount: number;
    };
  }>;
};

const DEFAULT_FILTERS: FeedFilterState = {
  type: "all",
  tag: "all",
  state: "all",
  starred: "all",
  keyword: "",
  projectInclude: "",
  projectExclude: "",
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const element = target as HTMLElement;
  return (
    element.tagName === "INPUT" ||
    element.tagName === "TEXTAREA" ||
    element.tagName === "SELECT" ||
    element.isContentEditable
  );
}

function MonitorFeedContent() {
  const searchParams = useSearchParams();
  const projectFilter = searchParams.get("project")?.trim() || "all";

  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [updatedTodayRepos, setUpdatedTodayRepos] = useState<string[]>([]);
  const [filters, setFilters] = useState<FeedFilterState>(DEFAULT_FILTERS);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [shortcutOpen, setShortcutOpen] = useState(false);
  const [newViewName, setNewViewName] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [mutatingEventIds, setMutatingEventIds] = useState<Set<number>>(new Set());
  const [savingView, setSavingView] = useState(false);
  const [deletingViewId, setDeletingViewId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string>("");
  const [error, setError] = useState<string>("");

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const loadEvents = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setLoading(true);
    }
    setError("");

    try {
      const params = buildEventsSearchParams(filters, projectFilter);
      const query = params.toString();
      const response = await fetch(`/api/events${query ? `?${query}` : ""}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`Failed to load events: ${response.status}`);
      }

      const payload = (await response.json()) as EventsResponse;
      setEvents(payload.events ?? []);
      setTags(
        payload.tags ??
          [...new Set((payload.events ?? []).map((event) => event.project.tag).filter(Boolean) as string[])],
      );
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, [filters, projectFilter]);

  const loadProjectMeta = useCallback(async () => {
    try {
      const response = await fetch("/api/projects/tree", {
        cache: "no-store",
      });
      if (!response.ok) {
        return;
      }

      const payload = (await response.json()) as TreeMetaResponse;
      const updated = (payload.items ?? [])
        .filter((item) => item.status.hasUpdateToday)
        .map((item) => `${item.owner}/${item.repo}`);
      setUpdatedTodayRepos(updated);
    } catch {
      // ignore sidebar meta fetch failure
    }
  }, []);

  const loadViews = useCallback(async () => {
    try {
      const response = await fetch("/api/views", { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as ViewsResponse;
      setSavedViews(payload.views ?? []);
    } catch {
      // ignore saved views fetch failure
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    void loadProjectMeta();
  }, [loadProjectMeta]);

  useEffect(() => {
    void loadViews();
  }, [loadViews]);

  useEffect(() => {
    setSelectedIds((current) => {
      if (current.length === 0) {
        return current;
      }

      const visible = new Set(events.map((event) => event.id));
      const next = current.filter((id) => visible.has(id));
      return next.length === current.length ? current : next;
    });
  }, [events]);

  useEffect(() => {
    if (events.length === 0) {
      setFocusedIndex(-1);
      return;
    }

    setFocusedIndex((current) => {
      if (current < 0) {
        return 0;
      }
      if (current >= events.length) {
        return events.length - 1;
      }
      return current;
    });
  }, [events.length]);

  const onFilterChange = useCallback((patch: Partial<FeedFilterState>) => {
    setFilters((current) => ({
      ...current,
      ...patch,
    }));
  }, []);

  const onResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setNotice("");
    setError("");

    try {
      const response = await fetch("/api/refresh", {
        method: "POST",
      });
      const body = (await response.json()) as {
        ok: boolean;
        projectsScanned?: number;
        newEventsInserted?: number;
        error?: string;
      };

      if (!response.ok || !body.ok) {
        throw new Error(body.error || "Refresh failed");
      }

      setNotice(
        `Refresh completed: scanned ${body.projectsScanned ?? 0} projects, inserted ${body.newEventsInserted ?? 0} events.`,
      );
      await loadEvents({ silent: true });
      await loadProjectMeta();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
    } finally {
      setRefreshing(false);
    }
  }, [loadEvents, loadProjectMeta]);

  const runBatchAction = useCallback(
    async (action: EventBatchAction, targetIds?: number[]) => {
      const ids = (targetIds && targetIds.length > 0 ? targetIds : selectedIds).filter((id) =>
        Number.isInteger(id),
      );
      if (ids.length === 0) {
        return;
      }

      setBatchBusy(true);
      setError("");
      setNotice("");
      try {
        const response = await fetch("/api/events/batch", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ids, action }),
        });
        const body = (await response.json()) as { ok: boolean; updated?: number; error?: string };
        if (!response.ok || !body.ok) {
          throw new Error(body.error || `Batch action failed (${response.status})`);
        }

        setNotice(`Batch ${action}: updated ${body.updated ?? ids.length} events.`);
        await loadEvents({ silent: true });
        await loadProjectMeta();
        setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      } finally {
        setBatchBusy(false);
      }
    },
    [selectedIds, loadEvents, loadProjectMeta],
  );

  const toggleSelect = useCallback((eventId: number) => {
    setSelectedIds((current) => {
      if (current.includes(eventId)) {
        return current.filter((id) => id !== eventId);
      }
      return [...current, eventId];
    });
  }, []);

  const toggleSelectAllVisible = useCallback(() => {
    const visibleIds = events.map((event) => event.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIdSet.has(id));

    setSelectedIds((current) => {
      if (allSelected) {
        const visibleSet = new Set(visibleIds);
        return current.filter((id) => !visibleSet.has(id));
      }

      const next = new Set(current);
      for (const id of visibleIds) {
        next.add(id);
      }
      return [...next];
    });
  }, [events, selectedIdSet]);

  const setEventState = useCallback(
    async (eventId: number, state: "inbox" | "archived") => {
      setMutatingEventIds((current) => new Set(current).add(eventId));
      setError("");

      try {
        const response = await fetch(`/api/events/${eventId}/state`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ state }),
        });
        const body = (await response.json()) as { ok?: boolean; error?: string };
        if (!response.ok || !body.ok) {
          throw new Error(body.error || `Update failed (${response.status})`);
        }
        await loadEvents({ silent: true });
        await loadProjectMeta();
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      } finally {
        setMutatingEventIds((current) => {
          const next = new Set(current);
          next.delete(eventId);
          return next;
        });
      }
    },
    [loadEvents, loadProjectMeta],
  );

  const setEventStarred = useCallback(
    async (eventId: number, starred: boolean) => {
      setMutatingEventIds((current) => new Set(current).add(eventId));
      setError("");

      try {
        const response = await fetch(`/api/events/${eventId}/star`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ starred }),
        });
        const body = (await response.json()) as { ok?: boolean; error?: string };
        if (!response.ok || !body.ok) {
          throw new Error(body.error || `Update failed (${response.status})`);
        }
        await loadEvents({ silent: true });
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      } finally {
        setMutatingEventIds((current) => {
          const next = new Set(current);
          next.delete(eventId);
          return next;
        });
      }
    },
    [loadEvents],
  );

  const saveView = useCallback(async () => {
    const name = newViewName.trim();
    if (!name) {
      setError("View name is required.");
      return;
    }

    setSavingView(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/views", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          query: filters,
        }),
      });
      const body = (await response.json()) as { view?: SavedView; error?: string };
      if (!response.ok) {
        throw new Error(body.error || `Save view failed (${response.status})`);
      }

      setNotice(`Saved view: ${name}`);
      setNewViewName("");
      await loadViews();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
    } finally {
      setSavingView(false);
    }
  }, [filters, loadViews, newViewName]);

  const applyView = useCallback((view: SavedView) => {
    setFilters({
      ...DEFAULT_FILTERS,
      ...savedViewQueryToFilters(view.query),
    });
    setNotice(`Applied view: ${view.name}`);
    setError("");
  }, []);

  const deleteView = useCallback(
    async (viewId: number) => {
      setDeletingViewId(viewId);
      setError("");
      setNotice("");
      try {
        const response = await fetch(`/api/views/${viewId}`, { method: "DELETE" });
        const body = (await response.json()) as { ok?: boolean; error?: string };
        if (!response.ok || !body.ok) {
          throw new Error(body.error || `Delete view failed (${response.status})`);
        }
        setNotice("Saved view deleted.");
        await loadViews();
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      } finally {
        setDeletingViewId(null);
      }
    },
    [loadViews],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }

      if (event.key === "?") {
        event.preventDefault();
        setShortcutOpen(true);
        return;
      }

      if (shortcutOpen) {
        return;
      }

      if (event.key === "r") {
        event.preventDefault();
        void handleRefresh();
        return;
      }

      if (events.length === 0) {
        return;
      }

      if (event.key === "j") {
        event.preventDefault();
        setFocusedIndex((current) => Math.min(events.length - 1, Math.max(current + 1, 0)));
        return;
      }
      if (event.key === "k") {
        event.preventDefault();
        setFocusedIndex((current) => Math.max(current - 1, 0));
        return;
      }
      if (event.key === "x") {
        event.preventDefault();
        const focused = events[focusedIndex];
        if (focused) {
          toggleSelect(focused.id);
        }
        return;
      }
      if (event.key === "y") {
        event.preventDefault();
        void runBatchAction("archive");
        return;
      }
      if (event.key === "s") {
        event.preventDefault();
        void runBatchAction("star");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [events, focusedIndex, handleRefresh, runBatchAction, shortcutOpen, toggleSelect]);

  const allVisibleSelected =
    events.length > 0 && events.every((event) => selectedIdSet.has(event.id));

  const title = useMemo(() => {
    if (
      filters.type === "all" &&
      filters.tag === "all" &&
      filters.state === "all" &&
      filters.starred === "all" &&
      !filters.keyword &&
      !filters.projectInclude &&
      !filters.projectExclude
    ) {
      return projectFilter === "all" ? "Recent Updates" : `Recent Updates (${projectFilter})`;
    }

    return `Filtered Updates (${projectFilter !== "all" ? projectFilter : "all projects"})`;
  }, [filters, projectFilter]);

  return (
    <div className="space-y-4">
      <header className="panel">
        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Timeline</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-900">{title}</h2>
        <p className="mt-2 text-sm text-slate-600">集中查看 Release 与 Merged PR 的更新摘要。</p>
        {projectFilter !== "all" ? (
          <div className="mt-3 flex items-center gap-3 text-sm">
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-1 text-indigo-700">
              Repo: {projectFilter}
            </span>
            <Link href="/monitor" className="text-sky-700 underline decoration-sky-400/60 underline-offset-4">
              Clear
            </Link>
          </div>
        ) : null}
      </header>

      <section className="panel space-y-2">
        <p className="text-xs uppercase tracking-[0.16em] text-slate-500">General</p>
        <p className="text-sm text-slate-700">
          Repositories updated today: <span className="font-semibold">{updatedTodayRepos.length}</span>
        </p>
        {updatedTodayRepos.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {updatedTodayRepos.slice(0, 10).map((repo) => (
              <Link
                key={repo}
                href={`/monitor?project=${encodeURIComponent(repo)}`}
                className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-xs text-rose-700"
              >
                {repo}
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No repo has new updates today.</p>
        )}
      </section>

      <FilterBar
        filters={filters}
        onFilterChange={onFilterChange}
        tags={tags}
        onResetFilters={onResetFilters}
        onRefresh={handleRefresh}
        refreshing={refreshing}
      />

      <section className="panel space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs uppercase tracking-[0.16em] text-slate-500">Saved Views</p>
        </div>
        <div className="flex flex-col gap-2 md:flex-row">
          <input
            value={newViewName}
            onChange={(event) => setNewViewName(event.target.value)}
            placeholder="view name (e.g. Today Hot Repos)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
          />
          <button
            type="button"
            onClick={() => void saveView()}
            disabled={savingView}
            className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {savingView ? "Saving..." : "Save Current Filters"}
          </button>
        </div>
        {savedViews.length === 0 ? (
          <p className="text-sm text-slate-500">No saved views yet.</p>
        ) : (
          <ul className="space-y-2">
            {savedViews.map((view) => (
              <li key={view.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <span className="text-sm font-medium text-slate-900">{view.name}</span>
                <span className="text-xs text-slate-500">{new Date(view.createdAt).toLocaleString("zh-CN", { hour12: false })}</span>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyView(view)}
                    className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-700 transition hover:bg-sky-100"
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteView(view.id)}
                    disabled={deletingViewId === view.id}
                    className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {deletingViewId === view.id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <FeedToolbar
        visibleCount={events.length}
        selectedCount={selectedIds.length}
        allVisibleSelected={allVisibleSelected}
        busy={batchBusy}
        onToggleSelectAllVisible={toggleSelectAllVisible}
        onClearSelection={() => setSelectedIds([])}
        onBatchAction={(action) => void runBatchAction(action)}
      />

      {notice ? <p className="panel border border-emerald-300 bg-emerald-50 text-sm text-emerald-700">{notice}</p> : null}
      {error ? <p className="panel border border-rose-300 bg-rose-50 text-sm text-rose-700">{error}</p> : null}

      {loading ? <p className="panel text-sm text-slate-600">Loading feed...</p> : null}

      {!loading && events.length === 0 ? (
        <p className="panel text-sm text-slate-600">No events found for current filters.</p>
      ) : null}

      <div className="space-y-3">
        {events.map((event, index) => (
          <EventCard
            key={event.id}
            event={event}
            selected={selectedIdSet.has(event.id)}
            focused={focusedIndex === index}
            busy={batchBusy || mutatingEventIds.has(event.id)}
            onFocus={() => setFocusedIndex(index)}
            onToggleSelect={toggleSelect}
            onSetState={(eventId, state) => void setEventState(eventId, state)}
            onSetStarred={(eventId, starred) => void setEventStarred(eventId, starred)}
          />
        ))}
      </div>

      <ShortcutHelp open={shortcutOpen} onClose={() => setShortcutOpen(false)} />
    </div>
  );
}

export default function MonitorFeedPage() {
  return (
    <Suspense fallback={<p className="panel text-sm text-slate-600">Loading feed...</p>}>
      <MonitorFeedContent />
    </Suspense>
  );
}
