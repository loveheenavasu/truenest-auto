import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { SubmitBodySchema } from "@/lib/schemas";
import { db } from "@/lib/db";

type ExistingRow = {
  submission_id: string;
  job_id: string;
  status: string;
};

function formatZodErrors(error: ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join("."),
    message: issue.message,
  }));
}

export async function POST(req: NextRequest) {
  // Parse body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { status: 400, error: "invalid_json", details: [] },
      { status: 400 }
    );
  }

  // Validate
  const parsed = SubmitBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        status: 400,
        error: "validation_error",
        details: formatZodErrors(parsed.error),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Resolve idempotency key — header takes precedence over body field
  const idempotencyKey =
    req.headers.get("Idempotency-Key") ?? data.idempotency_key ?? null;

  // Check for existing submission with this key before writing
  if (idempotencyKey) {
    const existing = await db.query<ExistingRow>(
      `SELECT vs.id AS submission_id, vj.id AS job_id, vj.status
       FROM vehicle_submissions vs
       JOIN vehicle_jobs vj ON vj.submission_id = vs.id
       WHERE vs.idempotency_key = $1
       LIMIT 1`,
      [idempotencyKey]
    );
    if (existing.rows.length > 0) {
      return NextResponse.json(existing.rows[0], { status: 409 });
    }
  }

  // Insert submission + job inside a transaction
  const client = await db.connect();
  try {
    await client.query("BEGIN");

    const subResult = await client.query<{ id: string }>(
      `INSERT INTO vehicle_submissions (user_id, payload, idempotency_key)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [data.submitted_by, JSON.stringify(body), idempotencyKey]
    );
    const submissionId = subResult.rows[0].id;

    const jobResult = await client.query<{ id: string; status: string }>(
      `INSERT INTO vehicle_jobs (submission_id, status)
       VALUES ($1, 'pending')
       RETURNING id, status`,
      [submissionId]
    );
    const { id: jobId, status } = jobResult.rows[0];

    await client.query("COMMIT");

    return NextResponse.json({ submission_id: submissionId, job_id: jobId, status });
  } catch (err: unknown) {
    await client.query("ROLLBACK");

    // Unique constraint violation — concurrent request with same idempotency key won the race
    if ((err as { code?: string })?.code === "23505") {
      const existing = await db.query<ExistingRow>(
        `SELECT vs.id AS submission_id, vj.id AS job_id, vj.status
         FROM vehicle_submissions vs
         JOIN vehicle_jobs vj ON vj.submission_id = vs.id
         WHERE vs.idempotency_key = $1
         LIMIT 1`,
        [idempotencyKey]
      );
      return NextResponse.json(existing.rows[0], { status: 409 });
    }

    console.error("[submit] transaction error:", err);
    return NextResponse.json(
      { status: 500, error: "internal_error" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
