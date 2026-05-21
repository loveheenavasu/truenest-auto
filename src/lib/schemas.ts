import { z } from "zod";

// ── Environment variables ────────────────────────────────────────────────────

export const EnvSchema = z.object({
  DATABASE_URL: z
    .string()
    .url("DATABASE_URL must be a valid URL")
    .startsWith("postgresql", "DATABASE_URL must start with 'postgresql'"),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  SERVICE_ROLE_KEY: z.string().min(1).default("changeme"),
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * Call once at process start to fail fast on missing/malformed env vars.
 * Throws with a human-readable message listing every invalid field.
 */
export function validateEnv(): Env {
  const result = EnvSchema.safeParse(process.env);
  if (!result.success) {
    const lines = result.error.issues.map(
      (i) => `  ${i.path.join(".")}: ${i.message}`
    );
    throw new Error(`Invalid environment variables:\n${lines.join("\n")}`);
  }
  return result.data;
}

// ── Vehicle submission ───────────────────────────────────────────────────────

const VehicleSchema = z
  .object({
    vin: z.string().length(17, "VIN must be exactly 17 characters").optional(),
    year: z.number().int().min(1900).max(2100).optional(),
    make: z.string().min(1).optional(),
    model: z.string().min(1).optional(),
    trim: z.string().optional(),
    mileage: z.number().int().nonnegative().optional(),
    asking_price: z.number().nonnegative().optional(),
  })
  .refine(
    (v) => {
      const hasVin = typeof v.vin === "string" && v.vin.length === 17;
      const hasYMM =
        v.year !== undefined &&
        typeof v.make === "string" &&
        v.make.length > 0 &&
        typeof v.model === "string" &&
        v.model.length > 0;
      return hasVin || hasYMM;
    },
    {
      message:
        "Provide either vehicle.vin (17 chars) or vehicle.year + vehicle.make + vehicle.model",
      path: ["vehicle"],
    }
  );

export const SubmitBodySchema = z.object({
  submitted_by: z.string().min(1, "submitted_by is required"),
  timestamp: z.string().datetime({ offset: true, message: "timestamp must be a valid ISO 8601 datetime" }),
  vehicle: VehicleSchema,
  location: z
    .object({
      zip: z.string().optional(),
      latitude: z.number().optional(),
      longitude: z.number().optional(),
    })
    .optional(),
  notes: z.string().optional(),
  meta: z.record(z.unknown()).optional(),
  idempotency_key: z.string().optional(),
});

export type SubmitBody = z.infer<typeof SubmitBodySchema>;
