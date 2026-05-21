import { SubmitBodySchema, EnvSchema } from "@/lib/schemas";

const VALID_VIN = "1HGCM82633A004352"; // 17 chars

const BASE_PAYLOAD = {
  submitted_by: "user_123",
  timestamp: "2026-05-19T12:00:00Z",
  vehicle: { vin: VALID_VIN },
};

describe("SubmitBodySchema", () => {
  // ── Happy paths ──────────────────────────────────────────────────────────

  it("accepts a valid payload with VIN", () => {
    const result = SubmitBodySchema.safeParse(BASE_PAYLOAD);
    expect(result.success).toBe(true);
  });

  it("accepts a valid payload with year + make + model instead of VIN", () => {
    const result = SubmitBodySchema.safeParse({
      submitted_by: "user_123",
      timestamp: "2026-05-19T12:00:00Z",
      vehicle: { year: 2018, make: "Honda", model: "Accord" },
    });
    expect(result.success).toBe(true);
  });

  it("accepts optional fields: location, notes, meta, idempotency_key", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      location: { zip: "90210", latitude: 34.09, longitude: -118.4 },
      notes: "Single owner",
      meta: { client_version: "1.0" },
      idempotency_key: "key-abc",
    });
    expect(result.success).toBe(true);
  });

  it("accepts payload with both VIN and year+make+model", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      vehicle: { vin: VALID_VIN, year: 2018, make: "Honda", model: "Accord" },
    });
    expect(result.success).toBe(true);
  });

  // ── submitted_by ─────────────────────────────────────────────────────────

  it("rejects missing submitted_by", () => {
    const { submitted_by: _, ...payload } = BASE_PAYLOAD;
    const result = SubmitBodySchema.safeParse(payload);
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((i) => i.path.join("."));
      expect(fields).toContain("submitted_by");
    }
  });

  it("rejects empty string submitted_by", () => {
    const result = SubmitBodySchema.safeParse({ ...BASE_PAYLOAD, submitted_by: "" });
    expect(result.success).toBe(false);
  });

  // ── timestamp ────────────────────────────────────────────────────────────

  it("rejects missing timestamp", () => {
    const { timestamp: _, ...payload } = BASE_PAYLOAD;
    const result = SubmitBodySchema.safeParse(payload);
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((i) => i.path.join("."));
      expect(fields).toContain("timestamp");
    }
  });

  it("rejects non-ISO timestamp", () => {
    const result = SubmitBodySchema.safeParse({ ...BASE_PAYLOAD, timestamp: "not-a-date" });
    expect(result.success).toBe(false);
  });

  it("accepts timestamp with timezone offset", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      timestamp: "2026-05-19T12:00:00+05:30",
    });
    expect(result.success).toBe(true);
  });

  // ── vehicle ──────────────────────────────────────────────────────────────

  it("rejects missing vehicle", () => {
    const { vehicle: _, ...payload } = BASE_PAYLOAD;
    const result = SubmitBodySchema.safeParse(payload);
    expect(result.success).toBe(false);
  });

  it("rejects vehicle with no VIN and no year+make+model", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      vehicle: { make: "Honda" }, // missing year and model
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const msgs = result.error.issues.map((i) => i.message);
      expect(msgs.some((m) => m.includes("vin") || m.includes("year"))).toBe(true);
    }
  });

  it("rejects VIN shorter than 17 chars", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      vehicle: { vin: "SHORT" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects VIN longer than 17 chars", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      vehicle: { vin: "1HGCM82633A004352EXTRA" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative mileage", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      vehicle: { vin: VALID_VIN, mileage: -1 },
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative asking_price", () => {
    const result = SubmitBodySchema.safeParse({
      ...BASE_PAYLOAD,
      vehicle: { vin: VALID_VIN, asking_price: -500 },
    });
    expect(result.success).toBe(false);
  });
});

// ── EnvSchema ──────────────────────────────────────────────────────────────

describe("EnvSchema", () => {
  it("accepts valid env", () => {
    const result = EnvSchema.safeParse({
      DATABASE_URL: "postgresql://localhost/truenest",
      NODE_ENV: "development",
      SERVICE_ROLE_KEY: "changeme",
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing DATABASE_URL", () => {
    const result = EnvSchema.safeParse({ NODE_ENV: "development" });
    expect(result.success).toBe(false);
  });

  it("rejects DATABASE_URL that does not start with postgresql", () => {
    const result = EnvSchema.safeParse({
      DATABASE_URL: "mysql://localhost/truenest",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid NODE_ENV", () => {
    const result = EnvSchema.safeParse({
      DATABASE_URL: "postgresql://localhost/truenest",
      NODE_ENV: "staging",
    });
    expect(result.success).toBe(false);
  });

  it("defaults NODE_ENV to development when omitted", () => {
    const result = EnvSchema.safeParse({
      DATABASE_URL: "postgresql://localhost/truenest",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.NODE_ENV).toBe("development");
  });
});
