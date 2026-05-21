import { NextRequest } from "next/server";
import { db } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const POLL_INTERVAL_MS = 1_500;
const STREAM_TIMEOUT_MS = 60_000;
const TERMINAL = new Set(["completed", "failed", "cancelled"]);

type JobRow = {
  id: string;
  submission_id: string;
  status: string;
  progress: Record<string, unknown>;
  error: string | null;
  created_at: string;
  updated_at: string;
  // Flattened from vehicle_submissions.payload
  vin?: string;
  year?: number;
  make?: string;
  model?: string;
  trim?: string;
  mileage?: number;
  asking_price?: number;
  submitted_by?: string;
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await params;

  if (!UUID_RE.test(jobId)) {
    return new Response(
      JSON.stringify({ status: 400, error: "invalid_job_id" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Verify job exists before opening the stream (join payload for UI enrichment)
  const initial = await db.query<JobRow>(
    `SELECT j.id, j.submission_id, j.status, j.progress, j.error, j.created_at, j.updated_at,
            s.payload->>'submitted_by' AS submitted_by,
            s.payload->'vehicle'->>'vin'  AS vin,
            (s.payload->'vehicle'->>'year')::int AS year,
            s.payload->'vehicle'->>'make' AS make,
            s.payload->'vehicle'->>'model' AS model,
            s.payload->'vehicle'->>'trim' AS trim,
            (s.payload->'vehicle'->>'mileage')::int AS mileage,
            (s.payload->'vehicle'->>'asking_price')::int AS asking_price
     FROM vehicle_jobs j
     JOIN vehicle_submissions s ON s.id = j.submission_id
     WHERE j.id = $1`,
    [jobId]
  );

  if (initial.rows.length === 0) {
    return new Response(
      JSON.stringify({ status: 404, error: "not_found" }),
      { status: 404, headers: { "Content-Type": "application/json" } }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;

      const send = (event: string, data: object) => {
        if (closed) return;
        try {
          const chunk = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      // Send initial snapshot immediately
      send("progress", initial.rows[0]);

      if (TERMINAL.has(initial.rows[0].status)) {
        send("completed", initial.rows[0]);
        close();
        return;
      }

      // Kick off simulated worker (fire-and-forget)
      simulateWorker(jobId).catch((err) =>
        console.error("[worker] error:", err)
      );

      const deadline = Date.now() + STREAM_TIMEOUT_MS;

      const poll = async () => {
        if (closed) return;

        if (Date.now() > deadline) {
          send("timeout", { message: "stream timed out", job_id: jobId });
          close();
          return;
        }

        // Stop if the client has disconnected
        if (req.signal.aborted) {
          close();
          return;
        }

        try {
          const result = await db.query<JobRow>(
            `SELECT j.id, j.submission_id, j.status, j.progress, j.error, j.created_at, j.updated_at,
                    s.payload->>'submitted_by' AS submitted_by,
                    s.payload->'vehicle'->>'vin'  AS vin,
                    (s.payload->'vehicle'->>'year')::int AS year,
                    s.payload->'vehicle'->>'make' AS make,
                    s.payload->'vehicle'->>'model' AS model,
                    s.payload->'vehicle'->>'trim' AS trim,
                    (s.payload->'vehicle'->>'mileage')::int AS mileage,
                    (s.payload->'vehicle'->>'asking_price')::int AS asking_price
             FROM vehicle_jobs j
             JOIN vehicle_submissions s ON s.id = j.submission_id
             WHERE j.id = $1`,
            [jobId]
          );

          if (result.rows.length === 0) {
            send("error", { message: "job not found", job_id: jobId });
            close();
            return;
          }

          const job = result.rows[0];

          if (job.status === "completed") {
            send("completed", job);
            close();
            return;
          }

          if (job.status === "failed") {
            send("failed", job);
            close();
            return;
          }

          send("progress", job);

          if (TERMINAL.has(job.status)) {
            close();
            return;
          }

          setTimeout(poll, POLL_INTERVAL_MS);
        } catch (err) {
          console.error("[stream] poll error:", err);
          send("error", { message: "polling error", job_id: jobId });
          close();
        }
      };

      setTimeout(poll, POLL_INTERVAL_MS);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

/**
 * Simulates a background worker progressing the job through its lifecycle.
 * In production this is replaced by a real worker process writing to vehicle_jobs.
 */
async function simulateWorker(jobId: string) {
  const update = (status: string, progress: object) =>
    db.query(
      `UPDATE vehicle_jobs SET status = $2, progress = $3 WHERE id = $1`,
      [jobId, status, JSON.stringify(progress)]
    );

  await sleep(2_000);
  await update("processing", { step: "normalizing", percent: 25 });

  await sleep(3_000);
  await update("processing", { step: "fetching_market_data", percent: 60 });

  await sleep(3_000);
  await update("processing", { step: "generating_summary", percent: 85 });

  await sleep(2_000);
  await update("completed", { step: "done", percent: 100 });
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
