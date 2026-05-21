#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://localhost:3000}"
SAMPLE="${2:-sample_vehicle.json}"
IDEM_KEY="smoke-test-$(date +%s)"

pass() { echo "  OK: $1"; }
fail() { echo "  FAIL: $1"; exit 1; }

echo ""
echo "=== TrueNestAuto smoke tests ==="
echo "    Base URL : $BASE_URL"
echo "    Payload  : $SAMPLE"
echo ""

# ── 1. POST /api/vehicle/submit ──────────────────────────────────────────────
echo "1. POST /api/vehicle/submit"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/api/vehicle/submit" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $IDEM_KEY" \
  -d @"$SAMPLE")
HTTP_CODE=$(printf '%s' "$RESPONSE" | tail -1)
BODY=$(printf '%s' "$RESPONSE" | sed '$d')

[ "$HTTP_CODE" = "200" ] || fail "Expected 200, got $HTTP_CODE — $BODY"
pass "HTTP 200  $BODY"

JOB_ID=$(echo "$BODY" | grep -o '"job_id":"[^"]*"' | cut -d'"' -f4)
[ -n "$JOB_ID" ] || fail "Could not parse job_id from response"

# ── 2. GET /api/vehicle/jobs/:id ─────────────────────────────────────────────
echo ""
echo "2. GET /api/vehicle/jobs/$JOB_ID"
STATUS_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/vehicle/jobs/$JOB_ID")
[ "$STATUS_CODE" = "200" ] || fail "Expected 200, got $STATUS_CODE"
pass "HTTP 200"

# ── 3. Idempotency ────────────────────────────────────────────────────────────
echo ""
echo "3. Duplicate submission (same Idempotency-Key) → expect 409"
IDEM_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/vehicle/submit" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $IDEM_KEY" \
  -d @"$SAMPLE")
[ "$IDEM_CODE" = "409" ] || fail "Expected 409, got $IDEM_CODE"
pass "HTTP 409"

# ── 4. Validation error ───────────────────────────────────────────────────────
echo ""
echo "4. Missing submitted_by → expect 400"
VAL_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/vehicle/submit" \
  -H "Content-Type: application/json" \
  -d '{"vehicle":{"vin":"1HGCM82633A004352"}}')
[ "$VAL_CODE" = "400" ] || fail "Expected 400, got $VAL_CODE"
pass "HTTP 400"

# ── 5. SSE stream ─────────────────────────────────────────────────────────────
echo ""
echo "5. GET /api/vehicle/jobs/$JOB_ID/stream → expect event: status"
SSE_OUTPUT=$(curl -s --max-time 4 "$BASE_URL/api/vehicle/jobs/$JOB_ID/stream" || true)
echo "$SSE_OUTPUT" | grep -q "event: status" || fail "SSE output missing 'event: status'"
pass "SSE event received"

echo ""
echo "All 5 smoke tests passed."
echo ""
