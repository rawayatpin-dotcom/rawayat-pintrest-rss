-- Rawayat Pinterest conversions: D1 schema (strongly consistent replacement for KV context storage)
-- Retention is enforced by the Worker's scheduled() handler (see RETENTION_* in src/worker.js).

CREATE TABLE IF NOT EXISTS contexts (
  client_id          TEXT PRIMARY KEY,         -- Shopify Web Pixel clientId (first-party, per browser)
  click_id           TEXT,                     -- Pinterest click ID (epik) exactly as received; never generated
  click_id_at        INTEGER,                  -- unix seconds when click_id was last captured
  pinterest_referred INTEGER NOT NULL DEFAULT 0, -- 1 if any session landed with epik / pinterest referrer / utm_source=pinterest
  ip                 TEXT,
  ua                 TEXT,
  source_url         TEXT,
  marketing_consent  INTEGER,                  -- 1 permitted, 0 denied/withdrawn, NULL unknown
  consent_at         INTEGER,                  -- time of the stored decision; only a newer decision may replace it (v2.0.2)
  updated_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contexts_updated ON contexts(updated_at);

-- checkout:<token> and order:<id>  ->  client_id
CREATE TABLE IF NOT EXISTS links (
  link_key   TEXT PRIMARY KEY,
  client_id  TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_links_created ON links(created_at);

-- Outbound Pinterest events that need exactly-once handling or retry
CREATE TABLE IF NOT EXISTS conversions (
  event_id        TEXT PRIMARY KEY,
  event_name      TEXT NOT NULL,
  source          TEXT NOT NULL,               -- 'webhook' | 'browser'
  status          TEXT NOT NULL,               -- pending | deferred | retry | sent | failed | skipped
  attempts        INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER,
  order_json      TEXT,                        -- webhook only; cleared once terminal
  payload         TEXT,                        -- built Pinterest event for browser retries; cleared once terminal
  last_status     INTEGER,
  last_error      TEXT,
  click_id        INTEGER NOT NULL DEFAULT 0,  -- 1 if the sent event carried a click_id (no value stored)
  is_test         INTEGER NOT NULL DEFAULT 0,
  client_id       TEXT,                        -- browser retries: consent is re-checked for this client before resend (v2.0.2)
  deferrals       INTEGER NOT NULL DEFAULT 0,  -- purchases waiting for consent evidence (v2.0.2)
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_conversions_due ON conversions(status, next_attempt_at);

-- Shopify delivery-level dedupe (X-Shopify-Webhook-Id)
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  webhook_id  TEXT PRIMARY KEY,
  topic       TEXT,
  order_id    TEXT,
  received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_deliveries_received ON webhook_deliveries(received_at);
