import { AppShell } from "@/components/layout/AppShell";

export default function Loading() {
  return (
    <AppShell>
      <div className="space-y-6">
        <div className="h-8 w-72 rounded bg-slate-800/70" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="panel h-40 bg-slate-800/40" />
          ))}
        </div>
      </div>
    </AppShell>
  );
}
