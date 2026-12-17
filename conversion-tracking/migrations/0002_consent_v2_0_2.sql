-- Rawayat conversions D1 migration 0002 (Worker v2.0.2 — consent enforcement)
-- Additive only: Worker v2.0.1 keeps working against the migrated schema (it never reads the new columns),
-- so rolling the Worker back does not require rolling this back.

-- When the stored marketing decision was made (seconds, from the browser event time, clamped server-side).
-- A later decision always wins; an older event can never overwrite a newer one.
ALTER TABLE contexts ADD COLUMN consent_at INTEGER;

-- Browser-event retries remember which browser they belong to, so consent is re-checked before every resend.
ALTER TABLE conversions ADD COLUMN client_id TEXT;

-- Bounded deferral counter for purchases that are waiting for consent evidence (separate from send attempts).
ALTER TABLE conversions ADD COLUMN deferrals INTEGER NOT NULL DEFAULT 0;

-- Existing decisions were recorded by v2.0.1 at updated_at.
UPDATE contexts SET consent_at = updated_at WHERE marketing_consent IS NOT NULL AND consent_at IS NULL;
