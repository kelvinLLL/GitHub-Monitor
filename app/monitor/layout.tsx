import type { ReactNode } from "react";

import { Sidebar } from "@/components/Sidebar";

export default function MonitorLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f3f5f8] md:grid md:grid-cols-[320px_1fr]">
      <Sidebar />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
