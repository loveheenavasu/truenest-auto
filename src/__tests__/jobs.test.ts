import { NextRequest } from "next/server";
import { GET } from "@/app/api/vehicle/jobs/[jobId]/route";
import { db } from "@/lib/db";

let querySpy: jest.SpyInstance;

const VALID_JOB_ID = "d9b3bd7c-3994-4361-b4c8-f0d3a60a658c";

const JOB_ROW = {
  id: VALID_JOB_ID,
  submission_id: "aaaaaaaa-0000-0000-0000-000000000001",
  status: "pending",
  progress: {},
  error: null,
  created_at: "2026-05-19T12:00:00Z",
  updated_at: "2026-05-19T12:00:00Z",
};

function makeRequest(jobId: string) {
  return new NextRequest(`http://localhost:3000/api/vehicle/jobs/${jobId}`);
}

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://localhost/truenest";
});

beforeEach(() => {
  jest.clearAllMocks();
  querySpy = jest
    .spyOn(db, "query")
    .mockResolvedValue({ rows: [], rowCount: 0 } as never);
});

afterEach(() => {
  querySpy.mockRestore();
});

describe("GET /api/vehicle/jobs/:jobId", () => {
  it("returns 200 with job data for a valid job ID", async () => {
    querySpy.mockResolvedValueOnce({ rows: [JOB_ROW], rowCount: 1 } as never);

    const res = await GET(makeRequest(VALID_JOB_ID), {
      params: Promise.resolve({ jobId: VALID_JOB_ID }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.id).toBe(VALID_JOB_ID);
    expect(json.status).toBe("pending");
  });

  it("returns 404 when job does not exist", async () => {
    // querySpy already returns { rows: [] } by default
    const res = await GET(makeRequest(VALID_JOB_ID), {
      params: Promise.resolve({ jobId: VALID_JOB_ID }),
    });
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("not_found");
  });

  it("returns 400 for a non-UUID job ID", async () => {
    const res = await GET(makeRequest("not-a-uuid"), {
      params: Promise.resolve({ jobId: "not-a-uuid" }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("invalid_job_id");
  });

  it("does not query the DB when jobId fails UUID check", async () => {
    await GET(makeRequest("bad-id"), {
      params: Promise.resolve({ jobId: "bad-id" }),
    });
    expect(querySpy).not.toHaveBeenCalled();
  });
});
