import Link from "next/link";

type Props = {
  critical: number;
  high: number;
  medium: number;
  low: number;
  note: string;
};

export function StatusBar({ critical, high, medium, low, note }: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-nexus-border bg-[#080e1a] px-6 py-3">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <span className="text-xs uppercase tracking-[0.16em] text-slate-500">
          Security Intelligence
        </span>
        <Stat label="Critical" value={critical} tone="text-red-400" />
        <Stat label="High" value={high} tone="text-orange-400" />
        <Stat label="Medium" value={medium} tone="text-amber-300" />
        <Stat label="Low" value={low} tone="text-slate-300" />
        <span className="max-w-xl text-xs text-slate-500">{note}</span>
      </div>
      <Link
        href="/security"
        className="text-sm text-blue-300 transition hover:text-blue-200"
      >
        View Security Center →
      </Link>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className={`metric text-base font-semibold ${tone}`}>{value}</span>
      <span className="text-xs text-slate-500">{label}</span>
    </div>
  );
}
