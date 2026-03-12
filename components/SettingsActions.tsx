"use client";

import { FormEvent, useState } from "react";

type RefreshResult = {
  ok: boolean;
  projectsScanned?: number;
  newEventsInserted?: number;
  error?: string;
};

export function SettingsActions() {
  const [cronSecret, setCronSecret] = useState("");
  const [runningRefresh, setRunningRefresh] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function handleRefreshNow() {
    setRunningRefresh(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/refresh", { method: "POST" });
      const body = (await response.json()) as RefreshResult;
      if (!response.ok || !body.ok) {
        throw new Error(body.error || "Refresh failed");
      }

      setNotice(
        `Refresh completed: scanned ${body.projectsScanned ?? 0} projects, inserted ${body.newEventsInserted ?? 0} events.`,
      );
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
    } finally {
      setRunningRefresh(false);
    }
  }

  async function handleCronFetch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunningCron(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/cron/fetch", {
        method: "POST",
        headers: {
          "x-cron-secret": cronSecret,
        },
      });
      const body = (await response.json()) as RefreshResult;
      if (!response.ok || !body.ok) {
        throw new Error(body.error || "Cron fetch failed");
      }

      setNotice(
        `Cron fetch completed: scanned ${body.projectsScanned ?? 0} projects, inserted ${body.newEventsInserted ?? 0} events.`,
      );
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Unknown error");
    } finally {
      setRunningCron(false);
    }
  }

  return (
    <section className="panel space-y-3">
      <h3 className="text-lg font-medium text-slate-900">Operations</h3>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => void handleRefreshNow()}
          disabled={runningRefresh || runningCron}
          className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-700 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {runningRefresh ? "Refreshing..." : "Refresh Now"}
        </button>
      </div>

      <form onSubmit={handleCronFetch} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={cronSecret}
          onChange={(event) => setCronSecret(event.target.value)}
          placeholder="x-cron-secret"
          required
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-400 sm:max-w-sm"
        />
        <button
          type="submit"
          disabled={runningRefresh || runningCron}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-sky-400 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {runningCron ? "Running..." : "Run Cron Fetch"}
        </button>
      </form>

      {notice ? <p className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">{notice}</p> : null}
      {error ? <p className="rounded-lg border border-rose-400/40 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p> : null}
    </section>
  );
}
