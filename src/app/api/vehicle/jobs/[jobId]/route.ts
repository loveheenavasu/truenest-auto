import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await params;

  if (!UUID_RE.test(jobId)) {
    return NextResponse.json(
      { status: 400, error: "invalid_job_id" },
      { status: 400 }
    );
  }

  const result = await db.query(
    `SELECT id, submission_id, status, progress, error, created_at, updated_at
     FROM vehicle_jobs
     WHERE id = $1`,
    [jobId]
  );

  if (result.rows.length === 0) {
    return NextResponse.json(
      { status: 404, error: "not_found" },
      { status: 404 }
    );
  }

  return NextResponse.json(result.rows[0]);
}
