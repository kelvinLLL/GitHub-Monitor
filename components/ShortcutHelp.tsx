"use client";

import { useEffect } from "react";

type ShortcutHelpProps = {
  open: boolean;
  onClose: () => void;
};

const SHORTCUTS: Array<{ keycap: string; action: string }> = [
  { keycap: "j / k", action: "Move focus down / up" },
  { keycap: "x", action: "Toggle select focused event" },
  { keycap: "y", action: "Archive selected events" },
  { keycap: "s", action: "Star selected events" },
  { keycap: "r", action: "Refresh feed" },
  { keycap: "?", action: "Open shortcut help" },
  { keycap: "Esc", action: "Close this panel" },
];

export function ShortcutHelp({ open, onClose }: ShortcutHelpProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4" onClick={onClose}>
      <section
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Keyboard Shortcuts</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 transition hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        <ul className="space-y-2">
          {SHORTCUTS.map((item) => (
            <li key={item.keycap} className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <kbd className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800">
                {item.keycap}
              </kbd>
              <span className="text-sm text-slate-700">{item.action}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
