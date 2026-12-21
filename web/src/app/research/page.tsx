import { AppShell } from "@/components/layout/AppShell";
import { listResearchNotes } from "@/lib/audits";

export const dynamic = "force-dynamic";

export default async function ResearchPage() {
  const notes = await listResearchNotes();
  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-3xl font-semibold text-white">
            Security Research Library
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            Reference material that keeps each ecosystem&apos;s consensus and
            verification model separate. Operational exploits and bridge
            construction are out of scope.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {notes.map((n) => (
            <article key={n.id} className="panel p-5">
              <div className="text-[11px] uppercase tracking-[0.16em] text-blue-300">
                {n.ecosystem}
              </div>
              <h3 className="mt-2 font-display text-lg text-white">
                {n.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {n.summary}
              </p>
              <div className="mt-3 text-xs text-slate-500">{n.status}</div>
            </article>
          ))}
          {notes.length === 0 ? (
            <p className="text-sm text-slate-400">
              Research notes will appear after the local database migration
              seeds.
            </p>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
