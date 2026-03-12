"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  resolveExpandedKeysForTree,
  serializeExpandedKeys,
} from "@/lib/sidebar-state";

type TreeProjectItem = {
  id: number;
  owner: string;
  repo: string;
  path: string | null;
  status: {
    hasUpdateToday: boolean;
    todayCount: number;
    latestEventAt: string | null;
  };
};

type TreeResponse = {
  items: TreeProjectItem[];
  updatedTodayCount: number;
};

type TreeNode = {
  key: string;
  name: string;
  children: Map<string, TreeNode>;
  repos: TreeProjectItem[];
  updatedRepoCount: number;
};

type RepoContextMenu = {
  x: number;
  y: number;
  project: TreeProjectItem;
};

const NAV_ITEMS = [
  { href: "/monitor", label: "General" },
  { href: "/monitor/projects", label: "Projects" },
  { href: "/monitor/settings", label: "Settings" },
];

const EXPANDED_KEYS_STORAGE_KEY = "monitor.sidebar.expanded.keys.v1";

function createTreeNode(key: string, name: string): TreeNode {
  return { key, name, children: new Map(), repos: [], updatedRepoCount: 0 };
}

function buildRepoTree(items: TreeProjectItem[]): TreeNode {
  const root = createTreeNode("/", "root");

  for (const item of items) {
    const segments = (item.path || "uncategorized").split("/").map((segment) => segment.trim()).filter(Boolean);
    let cursor = root;
    if (item.status.hasUpdateToday) {
      cursor.updatedRepoCount += 1;
    }

    for (const segment of segments) {
      const nextKey = `${cursor.key}${segment}/`;
      if (!cursor.children.has(segment)) {
        cursor.children.set(segment, createTreeNode(nextKey, segment));
      }
      cursor = cursor.children.get(segment)!;
      if (item.status.hasUpdateToday) {
        cursor.updatedRepoCount += 1;
      }
    }

    cursor.repos.push(item);
  }

  return root;
}

function defaultExpandedKeys(root: TreeNode) {
  return new Set(Array.from(root.children.values()).map((node) => node.key));
}

function collectFolderKeys(root: TreeNode): Set<string> {
  const keys = new Set<string>();

  function walk(node: TreeNode) {
    for (const child of node.children.values()) {
      keys.add(child.key);
      walk(child);
    }
  }

  walk(root);
  return keys;
}

export function Sidebar() {
  const pathname = usePathname();
  const [selectedRepo, setSelectedRepo] = useState("");
  const [items, setItems] = useState<TreeProjectItem[]>([]);
  const [updatedTodayCount, setUpdatedTodayCount] = useState(0);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [expansionInitialized, setExpansionInitialized] = useState(false);
  const [repoContextMenu, setRepoContextMenu] = useState<RepoContextMenu | null>(null);
  const [movingProjectId, setMovingProjectId] = useState<number | null>(null);

  const loadTree = useCallback(async () => {
    try {
      const response = await fetch("/api/projects/tree", { cache: "no-store" });
      if (!response.ok) {
        return;
      }

      const payload = (await response.json()) as TreeResponse;
      setItems(payload.items ?? []);
      setUpdatedTodayCount(payload.updatedTodayCount ?? 0);
    } catch {
      // ignore sidebar tree fetch failure
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      await loadTree();
      if (cancelled) {
        return;
      }
    })();

    const timer = setInterval(() => {
      void loadTree();
    }, 15000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [loadTree, pathname]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const value = new URLSearchParams(window.location.search).get("project") || "";
    setSelectedRepo(value.toLowerCase());
  }, [pathname]);

  const tree = useMemo(() => buildRepoTree(items), [items]);
  const validFolderKeys = useMemo(() => collectFolderKeys(tree), [tree]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (!expansionInitialized) {
      const storedRaw = window.localStorage.getItem(EXPANDED_KEYS_STORAGE_KEY);
      setExpandedKeys(
        resolveExpandedKeysForTree({
          storedRaw,
          defaultKeys: defaultExpandedKeys(tree),
          validKeys: validFolderKeys,
        }),
      );
      setExpansionInitialized(true);
      return;
    }

    setExpandedKeys((current) => {
      const next = new Set([...current].filter((key) => validFolderKeys.has(key)));
      return next;
    });
  }, [expansionInitialized, tree, validFolderKeys]);

  useEffect(() => {
    if (typeof window === "undefined" || !expansionInitialized) {
      return;
    }

    window.localStorage.setItem(EXPANDED_KEYS_STORAGE_KEY, serializeExpandedKeys(expandedKeys));
  }, [expandedKeys, expansionInitialized]);

  useEffect(() => {
    if (!repoContextMenu) {
      return;
    }

    const close = () => setRepoContextMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
    };
  }, [repoContextMenu]);

  const toggleFolder = useCallback((key: string) => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const moveProjectPath = useCallback(
    async (project: TreeProjectItem) => {
      if (typeof window === "undefined") {
        return;
      }

      const initialPath = project.path ?? "";
      const input = window.prompt(`Move ${project.owner}/${project.repo} to folder path`, initialPath);
      if (input === null) {
        setRepoContextMenu(null);
        return;
      }

      setMovingProjectId(project.id);
      try {
        const response = await fetch(`/api/projects/${project.id}`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify({ path: input }),
        });

        if (!response.ok) {
          return;
        }

        await loadTree();
      } finally {
        setMovingProjectId(null);
        setRepoContextMenu(null);
      }
    },
    [loadTree],
  );

  function renderNode(node: TreeNode, depth: number) {
    const directories = Array.from(node.children.values()).sort((a, b) => a.name.localeCompare(b.name));
    const repos = [...node.repos].sort((a, b) => `${a.owner}/${a.repo}`.localeCompare(`${b.owner}/${b.repo}`));

    return (
      <ul className="space-y-1" style={{ marginLeft: depth === 0 ? 0 : 14 }} key={node.key}>
        {directories.map((child) => {
          const isOpen = expandedKeys.has(child.key);
          return (
            <li key={child.key} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleFolder(child.key)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-slate-700 transition hover:bg-slate-100"
              >
                <span className="w-4 text-xs text-slate-500">{isOpen ? "▾" : "▸"}</span>
                <span className="truncate">{child.name}</span>
                {child.updatedRepoCount > 0 ? (
                  <span className="ml-auto rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-xs text-rose-700">
                    {child.updatedRepoCount}
                  </span>
                ) : null}
              </button>
              {isOpen ? renderNode(child, depth + 1) : null}
            </li>
          );
        })}

        {repos.map((repo) => {
          const repoSlug = `${repo.owner}/${repo.repo}`;
          const active = pathname === "/monitor" && selectedRepo === repoSlug.toLowerCase();
          return (
            <li key={repo.id}>
              <Link
                href={`/monitor?project=${encodeURIComponent(repoSlug)}`}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setRepoContextMenu({
                    x: event.clientX,
                    y: event.clientY,
                    project: repo,
                  });
                }}
                className={[
                  "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition",
                  active ? "bg-sky-100 text-sky-800" : "text-slate-700 hover:bg-slate-100",
                ].join(" ")}
              >
                <span
                  className={[
                    "h-2.5 w-2.5 rounded-full",
                    repo.status.hasUpdateToday ? "bg-rose-500" : "bg-slate-300",
                  ].join(" ")}
                />
                <span className="truncate">{repo.repo}</span>
                {repo.status.todayCount > 0 ? (
                  <span className="ml-auto rounded-full border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-xs text-rose-700">
                    {repo.status.todayCount}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <aside className="border-b border-slate-200 bg-[#f8fafc] md:h-screen md:border-r md:border-b-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 md:h-full md:px-5 md:py-6">
        <div className="hidden md:block">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Monitor</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">GitHub Radar</h1>
          <p className="mt-2 text-sm text-slate-600">File-system style repo watcher</p>
        </div>

        <nav className="flex gap-2 overflow-x-auto md:flex-col md:overflow-visible">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href || (item.href !== "/monitor" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  "rounded-xl border px-3 py-2 text-sm transition",
                  active
                    ? "border-sky-300 bg-sky-50 text-sky-700"
                    : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:text-sky-700",
                ].join(" ")}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <section className="hidden min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 md:block">
          <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-[0.16em] text-slate-500">
            <span>Repo Tree</span>
            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] text-rose-700">
              today {updatedTodayCount}
            </span>
          </div>
          <p className="mb-2 text-xs text-slate-500">Right-click repo to move folder path.</p>
          {items.length === 0 ? (
            <p className="text-sm text-slate-500">No projects yet.</p>
          ) : (
            renderNode(tree, 0)
          )}
        </section>
      </div>

      {repoContextMenu ? (
        <div
          className="fixed z-50 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl"
          style={{
            left: Math.max(repoContextMenu.x, 8),
            top: Math.max(repoContextMenu.y, 8),
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <p className="px-2 pb-2 text-xs text-slate-500">
            {repoContextMenu.project.owner}/{repoContextMenu.project.repo}
          </p>
          <button
            type="button"
            disabled={movingProjectId === repoContextMenu.project.id}
            onClick={() => void moveProjectPath(repoContextMenu.project)}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {movingProjectId === repoContextMenu.project.id ? "Moving..." : "Move to folder..."}
          </button>
        </div>
      ) : null}
    </aside>
  );
}
