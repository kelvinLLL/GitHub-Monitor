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

type EventCardProps = {
  event: FeedEvent;
  selected: boolean;
  focused: boolean;
  busy?: boolean;
  onFocus: () => void;
  onToggleSelect: (eventId: number) => void;
  onSetState: (eventId: number, state: "inbox" | "archived") => void;
  onSetStarred: (eventId: number, starred: boolean) => void;
};

function formatDate(input: string | null) {
  if (!input) {
    return "Unknown";
  }

  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    return input;
  }

  return date.toLocaleString("zh-CN", { hour12: false });
}

export function EventCard({
  event,
  selected,
  focused,
  busy = false,
  onFocus,
  onToggleSelect,
  onSetState,
  onSetStarred,
}: EventCardProps) {
  const badgeClass =
    event.eventType === "release"
      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
      : "border-sky-300 bg-sky-50 text-sky-700";

  const stateClass =
    event.state === "archived"
      ? "border-amber-300 bg-amber-50 text-amber-800"
      : "border-emerald-300 bg-emerald-50 text-emerald-700";

  return (
    <article
      className={[
        "panel border transition",
        focused ? "border-sky-300 ring-2 ring-sky-200/70" : "border-slate-200",
        selected ? "bg-sky-50/60" : "bg-white",
      ].join(" ")}
      onClick={onFocus}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-2 py-1 text-slate-700"
          onClick={(event_) => event_.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(event.id)}
            aria-label={`Select event ${event.id}`}
          />
          <span>select</span>
        </label>
        <span className={`rounded-full border px-2 py-1 ${badgeClass}`}>{event.eventType}</span>
        <span className="rounded-full border border-slate-200 px-2 py-1 text-slate-700">
          {event.project.owner}/{event.project.repo}
        </span>
        <span className={`rounded-full border px-2 py-1 ${stateClass}`}>{event.state}</span>
        {event.starred ? (
          <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-1 text-amber-700">starred</span>
        ) : null}
        {event.project.tag ? (
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-1 text-indigo-700">
            {event.project.tag}
          </span>
        ) : null}
      </div>

      <h3 className="mt-3 text-lg font-semibold text-slate-900">{event.title}</h3>
      <p className="mt-2 text-sm text-slate-500">
        Published: {formatDate(event.publishedAt)} | Fetched: {formatDate(event.fetchedAt)}
      </p>
      <section className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        <p className="text-xs uppercase tracking-wide text-slate-500">Summary</p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
          {event.summary?.content || event.body || "No summary yet"}
        </p>
        {event.summary ? (
          <p className="mt-2 text-xs text-slate-500">
            model: {event.summary.model} · generated: {formatDate(event.summary.createdAt)}
          </p>
        ) : null}
      </section>

      {event.eventType === "pr" ? (
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-700">
          <span className="rounded border border-slate-200 bg-white px-2 py-1">
            files: {event.changedFiles ?? "-"}
          </span>
          <span className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-emerald-700">
            +{event.additions ?? "-"}
          </span>
          <span className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-rose-700">
            -{event.deletions ?? "-"}
          </span>
        </div>
      ) : null}

      <details className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
        <summary className="cursor-pointer text-sm text-slate-700">Details</summary>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
          {event.body || "No description"}
        </p>
      </details>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={(event_) => {
            event_.stopPropagation();
            onSetStarred(event.id, !event.starred);
          }}
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {event.starred ? "Unstar" : "Star"}
        </button>
        {event.state === "archived" ? (
          <button
            type="button"
            disabled={busy}
            onClick={(event_) => {
              event_.stopPropagation();
              onSetState(event.id, "inbox");
            }}
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Restore Inbox
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={(event_) => {
              event_.stopPropagation();
              onSetState(event.id, "archived");
            }}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Archive
          </button>
        )}

        <a
          href={event.url}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-sky-700 underline decoration-sky-400/60 underline-offset-4 hover:text-sky-800"
          onClick={(event_) => event_.stopPropagation()}
        >
          Open on GitHub
        </a>
      </div>
    </article>
  );
}
