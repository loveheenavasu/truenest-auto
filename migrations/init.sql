CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS vehicle_submissions (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          TEXT,
  payload          JSONB       NOT NULL,
  idempotency_key  TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- Partial unique index: only enforces uniqueness when key is non-NULL
CREATE UNIQUE INDEX IF NOT EXISTS idx_vehicle_submissions_idempotency_key
  ON vehicle_submissions(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS vehicle_jobs (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id  UUID        NOT NULL REFERENCES vehicle_submissions(id) ON DELETE CASCADE,
  status         TEXT        NOT NULL DEFAULT 'pending',
  progress       JSONB       DEFAULT '{}'::jsonb,
  error          TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- Optional normalized vehicle store
CREATE TABLE IF NOT EXISTS vehicles (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  vin             TEXT,
  normalized_data JSONB,
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vehicles_vin
  ON vehicles(vin);

CREATE INDEX IF NOT EXISTS idx_vehicle_submissions_user_id
  ON vehicle_submissions(user_id);

-- Auto-update updated_at on vehicle_jobs rows
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_vehicle_jobs_updated_at
  BEFORE UPDATE ON vehicle_jobs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
