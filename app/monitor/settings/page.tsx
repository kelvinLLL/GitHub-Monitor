import { SettingsActions } from "@/components/SettingsActions";

const backend = process.env.STORAGE_BACKEND?.toLowerCase() === "fs" ? "fs" : "db";
const storageFilePath = process.env.STORAGE_FILE_PATH?.trim() || "./data/monitor-storage.json";
const monitorProjects = process.env.MONITOR_PROJECTS?.trim() || "(not set)";

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <header className="panel">
        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Settings</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-900">Runtime Configuration</h2>
        <p className="mt-2 text-sm text-slate-600">显示当前运行模式与运维提示。</p>
      </header>

      <section className="panel space-y-3">
        <h3 className="text-lg font-medium text-slate-900">Storage Backend</h3>
        <p className="text-sm text-slate-700">
          Current backend: <span className="font-semibold text-sky-700">{backend}</span>
        </p>
        {backend === "fs" ? (
          <>
            <p className="text-sm text-slate-700">
              Storage file: <span className="font-mono text-xs">{storageFilePath}</span>
            </p>
            <p className="text-sm text-slate-700">
              Seed projects: <span className="font-mono text-xs">{monitorProjects}</span>
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-700">
            Database mode requires `TURSO_URL` and `TURSO_AUTH_TOKEN`.
          </p>
        )}
      </section>

      <SettingsActions />

      <section className="panel space-y-3">
        <h3 className="text-lg font-medium text-slate-900">Cron Invocation</h3>
        <p className="text-sm text-slate-700">推荐每 1-3 小时调用一次 `/api/cron/fetch`。本地调试可直接用上方操作按钮。</p>
        <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
{`curl -X POST "http://localhost:3000/api/cron/fetch" \\
  -H "x-cron-secret: <CRON_SECRET>"`}
        </pre>
      </section>
    </div>
  );
}
