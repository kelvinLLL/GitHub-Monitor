"use client";

import type { EventBatchAction } from "@/lib/types";

type FeedToolbarProps = {
  visibleCount: number;
  selectedCount: number;
  allVisibleSelected: boolean;
  busy: boolean;
  onToggleSelectAllVisible: () => void;
  onClearSelection: () => void;
  onBatchAction: (action: EventBatchAction) => void;
};

export function FeedToolbar({
  visibleCount,
  selectedCount,
  allVisibleSelected,
  busy,
  onToggleSelectAllVisible,
  onClearSelection,
  onBatchAction,
}: FeedToolbarProps) {
  return (
    <section className="panel flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleSelectAllVisible}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100"
        >
          {allVisibleSelected ? "Unselect Visible" : "Select Visible"}
        </button>
        <button
          type="button"
          onClick={onClearSelection}
          disabled={selectedCount === 0}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Clear Selection
        </button>
        <span className="text-sm text-slate-600">
          selected <span className="font-semibold text-slate-900">{selectedCount}</span> / {visibleCount}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={selectedCount === 0 || busy}
          onClick={() => onBatchAction("archive")}
          className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-800 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Archive
        </button>
        <button
          type="button"
          disabled={selectedCount === 0 || busy}
          onClick={() => onBatchAction("restoreInbox")}
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Restore Inbox
        </button>
        <button
          type="button"
          disabled={selectedCount === 0 || busy}
          onClick={() => onBatchAction("star")}
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Star
        </button>
        <button
          type="button"
          disabled={selectedCount === 0 || busy}
          onClick={() => onBatchAction("unstar")}
          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-700 transition hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Unstar
        </button>
      </div>
    </section>
  );
}
