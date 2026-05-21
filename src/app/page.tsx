import { AnalyzeForm } from "@/components/AnalyzeForm";
import { Car } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex flex-col">
      {/* Nav */}
      <header className="border-b bg-white/80 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-2">
          <Car className="h-5 w-5 text-blue-600" />
          <span className="font-semibold text-sm">TrueNestAuto</span>
          <span className="ml-auto text-xs font-medium px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
            Phase 1
          </span>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-lg space-y-8">
          {/* Heading */}
          <div className="text-center space-y-3">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600 shadow-lg mb-2">
              <Car className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">
              TrueNestAuto
            </h1>
            <p className="text-muted-foreground text-base leading-relaxed">
              Analyze dealer inventory in real time. Submit a VIN, JSON payload,
              or CSV — watch the processing stream live.
            </p>
          </div>

          {/* Form card */}
          <div className="bg-white rounded-2xl border shadow-sm p-6">
            <AnalyzeForm />
          </div>

          {/* Capability chips */}
          <div className="flex flex-wrap justify-center gap-2">
            {[
              "VIN lookup",
              "JSON payload",
              "CSV / DMS upload",
              "Live SSE stream",
              "Rule-based analysis",
            ].map((label) => (
              <span
                key={label}
                className="px-2.5 py-1 rounded-full bg-white border text-xs text-muted-foreground"
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t bg-white/60 py-4">
        <p className="text-center text-xs text-muted-foreground">
          TrueNestAuto Phase 1 · MarketCheck &amp; AI integrations coming in Phase 2
        </p>
      </footer>
    </div>
  );
}
