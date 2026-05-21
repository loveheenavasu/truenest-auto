"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Upload, Loader2, AlertCircle } from "lucide-react";

type InputMode = "default" | "url";

export function AnalyzeForm() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [submittedBy, setSubmittedBy] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlMode, setUrlMode] = useState<InputMode>("default");
  const [showUrlOptions, setShowUrlOptions] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isUrl = (v: string) => {
    try {
      new URL(v);
      return v.startsWith("http://") || v.startsWith("https://");
    } catch {
      return false;
    }
  };

  const handleInputChange = (v: string) => {
    setInput(v);
    setError(null);
    if (isUrl(v)) {
      setShowUrlOptions(true);
    } else {
      setShowUrlOptions(false);
    }
  };

  const buildPayload = () => {
    const by = submittedBy.trim() || "demo_user";
    const ts = new Date().toISOString();

    // Try to parse as JSON
    if (input.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(input);
        return { submitted_by: by, timestamp: ts, ...parsed };
      } catch {
        throw new Error("Invalid JSON — check your input and try again.");
      }
    }

    // Treat as VIN (17 chars) or make+model fallback
    const val = input.trim();
    if (val.length === 17 && /^[A-Z0-9]+$/i.test(val)) {
      return {
        submitted_by: by,
        timestamp: ts,
        vehicle: { vin: val.toUpperCase() },
      };
    }

    throw new Error(
      "Enter a 17-character VIN, paste a JSON payload, or upload a CSV."
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let payload: Record<string, unknown>;
    try {
      payload = buildPayload();
    } catch (err) {
      setError((err as Error).message);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/vehicle/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok && res.status !== 409) {
        const msg =
          data?.details?.[0]?.message ?? data?.error ?? "Submission failed.";
        setError(msg);
        return;
      }

      router.push(`/dashboard/${data.job_id}`);
    } catch {
      setError("Network error — is the server running?");
    } finally {
      setLoading(false);
    }
  };

  const handleRunDemo = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/vehicle/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submitted_by: submittedBy.trim() || "demo_user",
          timestamp: new Date().toISOString(),
          vehicle: {
            vin: "1HGCM82633A004352",
            year: 2018,
            make: "Honda",
            model: "Accord",
            trim: "EX-L",
            mileage: 45000,
            asking_price: 17995,
            location: { zip: "33060", lat: 26.12345, lng: -80.12345 },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok && res.status !== 409) {
        setError(data?.error ?? "Demo submission failed.");
        return;
      }
      router.push(`/dashboard/${data.job_id}`);
    } catch {
      setError("Network error — is the server running?");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setLoading(true);

    try {
      const text = await file.text();
      const lines = text.trim().split("\n");
      const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
      if (lines.length < 2) throw new Error("CSV has no data rows.");

      // Take first data row for Phase 1 demo
      const values = lines[1].split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
      const row: Record<string, string> = {};
      headers.forEach((h, i) => { row[h] = values[i] ?? ""; });

      const payload = {
        submitted_by: submittedBy.trim() || "csv_import",
        timestamp: new Date().toISOString(),
        vehicle: {
          vin: row.vin || undefined,
          year: row.year ? parseInt(row.year) : undefined,
          make: row.make || undefined,
          model: row.model || undefined,
          trim: row.trim || undefined,
          mileage: row.mileage ? parseInt(row.mileage) : undefined,
          asking_price: row.asking_price || row.price
            ? parseInt(row.asking_price ?? row.price)
            : undefined,
        },
      };

      const res = await fetch("/api/vehicle/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok && res.status !== 409) {
        setError(data?.details?.[0]?.message ?? data?.error ?? "CSV import failed.");
        return;
      }
      router.push(`/dashboard/${data.job_id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4">
      {/* Submitted by field */}
      <div>
        <label className="block text-sm font-medium text-foreground mb-1.5">
          Your name / user ID
        </label>
        <Input
          value={submittedBy}
          onChange={(e) => setSubmittedBy(e.target.value)}
          placeholder="e.g. dealer_123"
        />
      </div>

      {/* Main input */}
      <div>
        <label className="block text-sm font-medium text-foreground mb-1.5">
          VIN, JSON payload, or dealer URL
        </label>
        <Input
          value={input}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder="1HGCM82633A004352  ·  { … }  ·  https://dealer.example.com"
          className="font-mono text-sm"
        />
      </div>

      {/* URL mode — offer options */}
      {showUrlOptions && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 space-y-3">
          <p className="text-sm font-medium text-blue-800">
            URL detected — automatic scraping is not available in Phase 1.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5 mr-1.5" />
              Upload CSV/DMS feed
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRunDemo}
              disabled={loading}
            >
              Run demo simulation
            </Button>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <Button
          type="submit"
          className="flex-1"
          disabled={loading || !input.trim()}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting…
            </>
          ) : (
            "Analyze Inventory"
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={loading}
          title="Upload CSV"
        >
          <Upload className="h-4 w-4" />
        </Button>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* Demo link */}
      <p className="text-center text-xs text-muted-foreground">
        No data?{" "}
        <button
          type="button"
          onClick={handleRunDemo}
          disabled={loading}
          className="underline underline-offset-2 hover:text-foreground transition-colors"
        >
          Run a demo simulation
        </button>
      </p>
    </form>
  );
}
