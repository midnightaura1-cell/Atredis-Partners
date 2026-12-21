import { Header } from "./Header";
import { Sidebar } from "./Sidebar";
import { StatusBar } from "./StatusBar";

type Props = {
  children: React.ReactNode;
  alertCounts?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  alertNote?: string;
};

export function AppShell({
  children,
  alertCounts = { critical: 0, high: 0, medium: 0, low: 0 },
  alertNote = "Counts reflect verified audit findings in the archive only — not invented alerts.",
}: Props) {
  return (
    <div className="flex min-h-screen bg-nexus-grid text-slate-100">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 overflow-y-auto p-6 animate-fadeUp">
          {children}
        </main>
        <StatusBar
          critical={alertCounts.critical}
          high={alertCounts.high}
          medium={alertCounts.medium}
          low={alertCounts.low}
          note={alertNote}
        />
      </div>
    </div>
  );
}
