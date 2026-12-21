"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { buildOverview } from "@/lib/adapters";
import type { AuditReport } from "@/lib/audits";
import { OverviewDashboard } from "./OverviewDashboard";

type Overview = Awaited<ReturnType<typeof buildOverview>>;

type Payload = {
  overview: Overview;
  audits: AuditReport[];
};

function alertCountsFrom(audits: AuditReport[]) {
  return audits.reduce(
    (acc, a) =>
      a.verified
        ? {
            critical: acc.critical + a.critical_count,
            high: acc.high + a.high_count,
            medium: acc.medium + a.medium_count,
            low: acc.low + a.low_count,
          }
        : acc,
    { critical: 0, high: 0, medium: 0, low: 0 },
  );
}

export function OverviewClient() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = useCallback((force = false) => {
    startTransition(async () => {
      setError(null);
      try {
        const res = await fetch("/api/overview", {
          cache: force ? "reload" : "default",
        });
        if (!res.ok) throw new Error(`Overview HTTP ${res.status}`);
        const json = (await res.json()) as Payload;
        setData(json);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Overview load failed");
      }
    });
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const alerts = data
    ? alertCountsFrom(data.audits)
    : { critical: 0, high: 0, medium: 0, low: 0 };

  return (
    <AppShell
      alertCounts={alerts}
      alertNote="Alert totals are from verified audit archive findings only."
    >
      {!data ? (
        <div className="space-y-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">
                Unified Multichain Overview
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Shell ready — fetching verified public feeds…
              </p>
            </div>
            <button
              type="button"
              onClick={() => load(true)}
              className="rounded-lg border border-nexus-border px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5"
            >
              Retry
            </button>
          </div>
          {error ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              {error}
            </div>
          ) : null}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="panel h-40 animate-pulse bg-slate-800/50" />
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-5">
            <div className="panel h-52 animate-pulse bg-slate-800/50 xl:col-span-3" />
            <div className="panel h-52 animate-pulse bg-slate-800/50 xl:col-span-2" />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => load(true)}
              disabled={pending}
              className="rounded-lg border border-nexus-border px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-50"
            >
              {pending ? "Refreshing…" : "Refresh feeds"}
            </button>
          </div>
          <OverviewDashboard overview={data.overview} audits={data.audits} />
        </div>
      )}
    </AppShell>
  );
}
