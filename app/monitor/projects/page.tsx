"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { ProjectCard } from "@/components/ProjectCard";

type Project = {
  id: number;
  owner: string;
  repo: string;
  path: string | null;
  stars: number;
  lastFetchedAt: string | null;
};

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [repoInput, setRepoInput] = useState("");
  const [path, setPath] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/projects", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Failed to load projects: ${response.status}`);
      }

      const body = (await response.json()) as { projects: Project[] };
      setProjects(body.projects ?? []);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSubmitting(true);
      setNotice("");
      setError("");

      try {
        const response = await fetch("/api/projects", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            url: repoInput,
            path: path || undefined,
          }),
        });
        const body = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(body.error || `Create failed (${response.status})`);
        }

        setRepoInput("");
        setPath("");
        setNotice("Project added.");
        await loadProjects();
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      } finally {
        setSubmitting(false);
      }
    },
    [loadProjects, path, repoInput],
  );

  const handleDelete = useCallback(
    async (projectId: number) => {
      setDeletingId(projectId);
      setNotice("");
      setError("");
      try {
        const response = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
        const body = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(body.error || `Delete failed (${response.status})`);
        }

        setNotice("Project deleted.");
        await loadProjects();
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      } finally {
        setDeletingId(null);
      }
    },
    [loadProjects],
  );

  return (
    <div className="space-y-4">
      <header className="panel">
        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Projects</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-900">Manage Watchlist</h2>
        <p className="mt-2 text-sm text-slate-600">支持 GitHub URL 添加，并用层级路径组织仓库。</p>
      </header>

      <form onSubmit={handleSubmit} className="panel grid gap-3 md:grid-cols-[1.6fr_1fr_auto]">
        <input
          value={repoInput}
          onChange={(event) => setRepoInput(event.target.value)}
          placeholder="GitHub URL or owner/repo (e.g. https://github.com/anthropics/claude-code)"
          required
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
        />
        <input
          value={path}
          onChange={(event) => setPath(event.target.value)}
          placeholder="path (optional, e.g. ai/agentic/coding)"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Adding..." : "Add"}
        </button>
      </form>

      {notice ? <p className="panel border border-emerald-300 bg-emerald-50 text-sm text-emerald-700">{notice}</p> : null}
      {error ? <p className="panel border border-rose-300 bg-rose-50 text-sm text-rose-700">{error}</p> : null}

      {loading ? <p className="panel text-sm text-slate-600">Loading projects...</p> : null}

      {!loading && projects.length === 0 ? (
        <p className="panel text-sm text-slate-600">No projects configured yet.</p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            deleting={deletingId === project.id}
            onDelete={handleDelete}
          />
        ))}
      </div>
    </div>
  );
}
