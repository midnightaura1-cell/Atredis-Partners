"use client";

import { useEffect, useState } from "react";

export function Header() {
  const [now, setNow] = useState<string>("");

  useEffect(() => {
    const tick = () => {
      setNow(
        new Date().toLocaleString("en-US", {
          timeZone: "UTC",
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        }) + " UTC",
      );
    };
    tick();
    const id = window.setInterval(tick, 5000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <header className="flex items-center justify-between border-b border-nexus-border bg-[#0a1220]/90 px-6 py-4 backdrop-blur">
      <div>
        <h1 className="font-display text-lg font-semibold tracking-wide text-white md:text-xl">
          Multi-Chain Blockchain Intelligence &amp; Security Platform
        </h1>
        <p className="mt-0.5 text-xs tracking-[0.2em] text-nexus-muted">
          MONITOR · ANALYZE · AUDIT · SECURE
        </p>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
          <span className="h-2 w-2 animate-pulseDot rounded-full bg-emerald-400" />
          Live
        </div>
        <div className="hidden font-mono text-xs text-slate-400 sm:block">
          {now || "—"}
        </div>
      </div>
    </header>
  );
}
