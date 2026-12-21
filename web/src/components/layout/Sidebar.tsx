"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "./nav";

function groupItems() {
  const groups: Record<string, typeof NAV_ITEMS> = {};
  for (const item of NAV_ITEMS) {
    const g = item.group || "Other";
    groups[g] ??= [];
    groups[g].push(item);
  }
  return groups;
}

export function Sidebar() {
  const pathname = usePathname();
  const groups = groupItems();

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-nexus-border bg-[#080e1a]">
      <div className="flex items-center gap-3 border-b border-nexus-border px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 font-display text-lg font-bold text-white shadow-[0_0_24px_rgba(59,130,246,0.35)]">
          N
        </div>
        <div>
          <div className="font-display text-sm font-semibold tracking-wide text-white">
            NEXUS SECURITY LAB
          </div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-nexus-muted">
            Multichain Intel
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {Object.entries(groups).map(([group, items]) => (
          <div key={group}>
            <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              {group}
            </div>
            <ul className="space-y-1">
              {items.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`block rounded-lg px-3 py-2 text-sm transition ${
                        active
                          ? "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/40"
                          : "text-slate-300 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-nexus-border p-4">
        <div className="rounded-xl bg-gradient-to-br from-blue-500/10 to-cyan-400/5 p-3 ring-1 ring-blue-500/20">
          <div className="text-xs font-medium text-blue-200">
            Building a Safer Blockchain Ecosystem
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Independent monitoring. No invented chain data. Separate consensus
            models per network.
          </p>
        </div>
      </div>
    </aside>
  );
}
