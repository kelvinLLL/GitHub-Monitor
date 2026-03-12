"use client";

import type { FeedFilterState, FeedStarredFilter, FeedStateFilter, FeedTypeFilter } from "@/lib/feed-query";

type FilterBarProps = {
  filters: FeedFilterState;
  onFilterChange: (patch: Partial<FeedFilterState>) => void;
  tags: string[];
  onResetFilters: () => void;
  onRefresh: () => void;
  refreshing: boolean;
};

export function FilterBar({
  filters,
  onFilterChange,
  tags,
  onResetFilters,
  onRefresh,
  refreshing,
}: FilterBarProps) {
  const onTypeChange = (value: string) => {
    onFilterChange({ type: value as FeedTypeFilter });
  };

  const onStateChange = (value: string) => {
    onFilterChange({ state: value as FeedStateFilter });
  };

  const onStarredChange = (value: string) => {
    onFilterChange({ starred: value as FeedStarredFilter });
  };

  return (
    <section className="panel space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex items-center gap-2 text-sm text-slate-700">
          <span>Type</span>
          <select
            value={filters.type}
            onChange={(event) => onTypeChange(event.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
          >
            <option value="all">All</option>
            <option value="release">Release</option>
            <option value="pr">PR</option>
          </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span>Path</span>
            <select
              value={filters.tag}
              onChange={(event) => onFilterChange({ tag: event.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
            >
              <option value="all">All</option>
              {tags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span>State</span>
            <select
              value={filters.state}
              onChange={(event) => onStateChange(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
            >
              <option value="all">All</option>
              <option value="inbox">Inbox</option>
              <option value="archived">Archived</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span>Star</span>
            <select
              value={filters.starred}
              onChange={(event) => onStarredChange(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
            >
              <option value="all">All</option>
              <option value="starred">Starred</option>
              <option value="unstarred">Unstarred</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetFilters}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Reset Filters
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {refreshing ? "Refreshing..." : "Refresh Now"}
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm text-slate-700 md:col-span-2">
          <span className="block">Keyword</span>
          <input
            value={filters.keyword}
            onChange={(event) => onFilterChange({ keyword: event.target.value })}
            placeholder="Search title/body/repo/path (e.g. claude, agentic, release)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
          />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span className="block">Project Include</span>
          <input
            value={filters.projectInclude}
            onChange={(event) => onFilterChange({ projectInclude: event.target.value })}
            placeholder="owner/repo; owner2/repo2"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
          />
        </label>
        <label className="space-y-1 text-sm text-slate-700">
          <span className="block">Project Exclude</span>
          <input
            value={filters.projectExclude}
            onChange={(event) => onFilterChange({ projectExclude: event.target.value })}
            placeholder="owner/repo; owner2/repo2"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
          />
        </label>
      </div>
    </section>
  );
}
