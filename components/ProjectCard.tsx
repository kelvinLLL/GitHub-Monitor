"use client";

type Project = {
  id: number;
  owner: string;
  repo: string;
  path: string | null;
  stars: number;
  lastFetchedAt: string | null;
};

type ProjectCardProps = {
  project: Project;
  deleting: boolean;
  onDelete: (id: number) => void;
};

function formatDate(input: string | null) {
  if (!input) {
    return "Never";
  }

  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    return input;
  }

  return date.toLocaleString("zh-CN", { hour12: false });
}

export function ProjectCard({ project, deleting, onDelete }: ProjectCardProps) {
  return (
    <article className="panel flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {project.owner}/{project.repo}
          </h3>
          <p className="mt-1 text-xs text-slate-500">Last fetched: {formatDate(project.lastFetchedAt)}</p>
        </div>
        <button
          type="button"
          onClick={() => onDelete(project.id)}
          disabled={deleting}
          className="rounded-md border border-rose-300 bg-rose-50 px-3 py-1 text-xs text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {deleting ? "Deleting..." : "Delete"}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {project.path ? (
          <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-1 text-sky-700">{project.path}</span>
        ) : (
          <span className="rounded-full border border-slate-200 px-2 py-1 text-slate-500">uncategorized</span>
        )}
        <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-slate-700">
          stars: {project.stars}
        </span>
      </div>
    </article>
  );
}
