"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { VehicleCard } from "@/components/VehicleCard";
import { VehicleModal, type VehicleData } from "@/components/VehicleModal";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

type StreamStatus = "connecting" | "streaming" | "completed" | "failed" | "timeout";

export default function DashboardPage() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const jobId = params.jobId;

  const [vehicle, setVehicle] = useState<VehicleData | null>(null);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>("connecting");
  const [modalVehicle, setModalVehicle] = useState<VehicleData | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!jobId) return;

    const es = new EventSource(`/api/vehicle/jobs/${jobId}/stream`);
    esRef.current = es;
    setStreamStatus("connecting");

    es.addEventListener("progress", (e) => {
      try {
        const data = JSON.parse(e.data) as VehicleData;
        setStreamStatus("streaming");
        setVehicle((prev) => mergeVehicleData(prev, data));
      } catch { /* ignore parse errors */ }
    });

    es.addEventListener("completed", (e) => {
      try {
        const data = JSON.parse(e.data) as VehicleData;
        setStreamStatus("completed");
        setVehicle((prev) => mergeVehicleData(prev, data));
      } catch { /* ignore */ }
      es.close();
    });

    es.addEventListener("failed", (e) => {
      try {
        const data = JSON.parse(e.data) as VehicleData;
        setStreamStatus("failed");
        setVehicle((prev) => mergeVehicleData(prev, data));
      } catch { /* ignore */ }
      es.close();
    });

    es.addEventListener("timeout", () => {
      setStreamStatus("timeout");
      es.close();
    });

    es.addEventListener("error", () => {
      if (streamStatus !== "completed") {
        setErrorMsg("Connection lost. The job may still be processing.");
        setStreamStatus("failed");
      }
      es.close();
    });

    return () => {
      es.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  const handleViewSummary = (v: VehicleData) => {
    setModalVehicle(v);
    setModalOpen(true);
  };

  const percent = vehicle?.progress?.percent ?? 0;
  const isTerminal = streamStatus === "completed" || streamStatus === "failed";

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/")}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <div className="flex-1">
            <h1 className="text-base font-semibold">Processing Dashboard</h1>
            <p className="text-xs font-mono text-muted-foreground truncate max-w-xs">
              {jobId}
            </p>
          </div>
          <StreamStatusBadge status={streamStatus} />
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-8">
        {/* Overall progress */}
        <section className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {streamStatus === "connecting" && "Connecting to stream…"}
              {streamStatus === "streaming" && `Processing — ${vehicle?.progress?.step ?? "starting"}…`}
              {streamStatus === "completed" && "Processing complete"}
              {streamStatus === "failed" && "Processing failed"}
              {streamStatus === "timeout" && "Stream timed out"}
            </span>
            <span className="text-muted-foreground tabular-nums">{percent}%</span>
          </div>
          <Progress value={percent} className="h-2" />
        </section>

        {/* Error banner */}
        {errorMsg && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            {errorMsg}
          </div>
        )}

        {/* Connecting spinner */}
        {streamStatus === "connecting" && !vehicle && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-muted-foreground">
            <Loader2 className="h-10 w-10 animate-spin" />
            <p className="text-sm">Connecting to job stream…</p>
          </div>
        )}

        {/* Vehicle card grid */}
        {vehicle && (
          <section>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <VehicleCard
                vehicle={vehicle}
                onViewSummary={handleViewSummary}
              />
            </div>
          </section>
        )}

        {/* Completion message */}
        {streamStatus === "completed" && vehicle && (
          <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3">
            <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />
            <div>
              <p className="text-sm font-medium text-green-800">
                Processing complete!
              </p>
              <p className="text-xs text-green-700">
                Click <strong>View Summary</strong> on the card for a full
                rule-based analysis.
              </p>
            </div>
          </div>
        )}

        {/* Submit another */}
        {isTerminal && (
          <div className="text-center">
            <Button variant="outline" onClick={() => router.push("/")}>
              Submit another vehicle
            </Button>
          </div>
        )}
      </main>

      {/* Modal */}
      <VehicleModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        vehicle={modalVehicle}
      />
    </div>
  );
}

/** Merge SSE job row with vehicle payload data already stored on state */
function mergeVehicleData(
  prev: VehicleData | null,
  next: VehicleData
): VehicleData {
  // Keep any payload fields that were extracted earlier
  return { ...prev, ...next };
}

function StreamStatusBadge({ status }: { status: StreamStatus }) {
  const map: Record<StreamStatus, { label: string; variant: "secondary" | "processing" | "success" | "destructive" | "warning" }> = {
    connecting: { label: "Connecting", variant: "secondary" },
    streaming: { label: "Live", variant: "processing" },
    completed: { label: "Done", variant: "success" },
    failed: { label: "Failed", variant: "destructive" },
    timeout: { label: "Timed out", variant: "warning" },
  };
  const { label, variant } = map[status];
  return <Badge variant={variant}>{label}</Badge>;
}
