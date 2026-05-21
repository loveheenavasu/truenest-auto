import { NextRequest } from "next/server";
import { POST } from "@/app/api/vehicle/submit/route";
import { db } from "@/lib/db";

// ── Shared mock client for transactions ───────────────────────────────────────
const mockClient = {
  query: jest.fn(),
  release: jest.fn(),
};

// ── Spies — set up in beforeEach so they apply before each test ──────────────
let querySpy: jest.SpyInstance;
let connectSpy: jest.SpyInstance;

// ── Constants ─────────────────────────────────────────────────────────────────
const SUBMISSION_ID = "aaaaaaaa-0000-0000-0000-000000000001";
const JOB_ID = "bbbbbbbb-0000-0000-0000-000000000002";

const VALID_BODY = {
  submitted_by: "user_123",
  timestamp: "2026-05-19T12:00:00Z",
  vehicle: { vin: "1HGCM82633A004352" },
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function makeRequest(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000/api/vehicle/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────
beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://localhost/truenest";
});

beforeEach(() => {
  jest.clearAllMocks();

  // Default: idempotency pre-check returns no existing row (allow write)
  querySpy = jest
    .spyOn(db, "query")
    .mockResolvedValue({ rows: [], rowCount: 0 } as never);

  // db.connect() returns the shared mock client
  connectSpy = jest
    .spyOn(db, "connect")
    .mockResolvedValue(mockClient as never);
});

afterEach(() => {
  querySpy.mockRestore();
  connectSpy.mockRestore();
});

// ── Tests ─────────────────────────────────────────────────────────────────────
describe("POST /api/vehicle/submit", () => {
  // ── Success ──────────────────────────────────────────────────────────────

  it("returns 200 with submission_id, job_id, status on valid payload", async () => {
    mockClient.query
      .mockResolvedValueOnce(undefined) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: SUBMISSION_ID }] }) // INSERT submissions
      .mockResolvedValueOnce({ rows: [{ id: JOB_ID, status: "pending" }] }) // INSERT jobs
      .mockResolvedValueOnce(undefined); // COMMIT

    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      submission_id: SUBMISSION_ID,
      job_id: JOB_ID,
      status: "pending",
    });
  });

  it("returns 200 when vehicle uses year+make+model instead of VIN", async () => {
    mockClient.query
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: [{ id: SUBMISSION_ID }] })
      .mockResolvedValueOnce({ rows: [{ id: JOB_ID, status: "pending" }] })
      .mockResolvedValueOnce(undefined);

    const res = await POST(
      makeRequest({ ...VALID_BODY, vehicle: { year: 2020, make: "Toyota", model: "Camry" } })
    );
    expect(res.status).toBe(200);
  });

  // ── Idempotency ──────────────────────────────────────────────────────────

  it("returns 409 when Idempotency-Key header matches an existing submission", async () => {
    querySpy.mockResolvedValueOnce({
      rows: [{ submission_id: SUBMISSION_ID, job_id: JOB_ID, status: "pending" }],
      rowCount: 1,
    } as never);

    const res = await POST(
      makeRequest(VALID_BODY, { "Idempotency-Key": "existing-key" })
    );
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json).toMatchObject({ submission_id: SUBMISSION_ID, job_id: JOB_ID });
  });

  it("returns 409 when idempotency_key body field matches an existing submission", async () => {
    querySpy.mockResolvedValueOnce({
      rows: [{ submission_id: SUBMISSION_ID, job_id: JOB_ID, status: "pending" }],
      rowCount: 1,
    } as never);

    const res = await POST(
      makeRequest({ ...VALID_BODY, idempotency_key: "existing-key" })
    );
    expect(res.status).toBe(409);
  });

  it("header Idempotency-Key takes precedence over body idempotency_key", async () => {
    querySpy.mockResolvedValueOnce({
      rows: [{ submission_id: SUBMISSION_ID, job_id: JOB_ID, status: "pending" }],
      rowCount: 1,
    } as never);

    await POST(
      makeRequest(
        { ...VALID_BODY, idempotency_key: "body-key" },
        { "Idempotency-Key": "header-key" }
      )
    );
    // First arg array should contain header-key, not body-key
    expect(querySpy).toHaveBeenCalledWith(
      expect.stringContaining("idempotency_key"),
      ["header-key"]
    );
  });

  it("skips idempotency DB check when no key is provided", async () => {
    mockClient.query
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: [{ id: SUBMISSION_ID }] })
      .mockResolvedValueOnce({ rows: [{ id: JOB_ID, status: "pending" }] })
      .mockResolvedValueOnce(undefined);

    await POST(makeRequest(VALID_BODY)); // no key in headers or body
    // db.query (idempotency pre-check) should NOT be called
    expect(querySpy).not.toHaveBeenCalled();
  });

  // ── Validation errors ────────────────────────────────────────────────────

  it("returns 400 when submitted_by is missing", async () => {
    const { submitted_by: _, ...body } = VALID_BODY;
    const res = await POST(makeRequest(body));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("validation_error");
    expect(json.details.some((d: { field: string }) => d.field === "submitted_by")).toBe(true);
  });

  it("returns 400 when timestamp is missing", async () => {
    const { timestamp: _, ...body } = VALID_BODY;
    const res = await POST(makeRequest(body));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("validation_error");
    expect(json.details.some((d: { field: string }) => d.field === "timestamp")).toBe(true);
  });

  it("returns 400 when vehicle has neither VIN nor year+make+model", async () => {
    const res = await POST(makeRequest({ ...VALID_BODY, vehicle: { make: "Honda" } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("validation_error");
  });

  it("returns 400 for invalid JSON body", async () => {
    const req = new NextRequest("http://localhost:3000/api/vehicle/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ not valid json",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("invalid_json");
  });

  // ── DB transaction ───────────────────────────────────────────────────────

  it("stores raw payload (including extra fields) in vehicle_submissions", async () => {
    mockClient.query
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: [{ id: SUBMISSION_ID }] })
      .mockResolvedValueOnce({ rows: [{ id: JOB_ID, status: "pending" }] })
      .mockResolvedValueOnce(undefined);

    const extraField = { ...VALID_BODY, extra_field: "should_be_stored" };
    await POST(makeRequest(extraField));

    // 2nd client.query call is the INSERT — params[1] is the JSONB payload
    const insertCall = mockClient.query.mock.calls[1];
    const storedPayload = JSON.parse(insertCall[1][1]);
    expect(storedPayload.extra_field).toBe("should_be_stored");
  });

  it("rolls back and returns 500 on unexpected DB error", async () => {
    mockClient.query
      .mockResolvedValueOnce(undefined) // BEGIN
      .mockRejectedValueOnce(new Error("DB connection lost")); // INSERT fails

    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(500);
    expect(mockClient.query).toHaveBeenCalledWith("ROLLBACK");
  });
});
