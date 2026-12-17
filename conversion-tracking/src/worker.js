/*
 * rawayat-pinterest-conversions — v2 (D1-backed)
 *
 * Browser:  Shopify Custom Pixel ──POST──▶ CONTEXT_PATH ──▶ D1 context + Pinterest CAPI
 *           (page_visit is deduplicated against the theme's Pinterest Tag via a shared event_id)
 * Server:   Shopify orders/paid webhook ──▶ WEBHOOK_PATH ──▶ HMAC verify ──▶ D1 exactly-once
 *           ──▶ context lookup (order → checkout → client) ──▶ Pinterest CAPI "checkout"
 * Cron:     retries + deferred (out-of-order) purchases + retention purge
 *
 * Consent (v2.0.2). Nothing reaches Pinterest without affirmative, current evidence that marketing is permitted:
 *   permitted  — stored marketing_consent = 1, decided within CONSENT_MAX_AGE_S          → events may be sent
 *   denied     — marketing_consent = 0 (explicit denial or later withdrawal)              → never sent, never retried
 *   unknown    — no context, legacy KV context, missing/expired decision                → browser events dropped;
 *                purchases deferred for a bounded period, then skipped (never "sent anyway")
 * Decisions are ordered by their event time: an older event can never overwrite a newer decision.
 * Consent is re-evaluated immediately before every outbound request, including cron retries.
 * The evidence comes only from Shopify's own privacy signals (Web Pixels init.customerPrivacy +
 * visitorConsentCollected), which already apply Shopify's regional rules; nothing here is region-specific.
 *
 * No secrets, credentials or private paths live in this file. Configuration:
 *   secrets: PINTEREST_ACCESS_TOKEN, SHOPIFY_WEBHOOK_SECRET, TEST_HMAC_SECRET,
 *            CONTEXT_PATH, WEBHOOK_PATH
 *   vars:    PINTEREST_AD_ACCOUNT_ID, ALLOWED_ORIGINS (comma list), PINTEREST_API_BASE (optional)
 *   bindings: DB (D1), RAWAYAT_CONTEXT (legacy KV, read-only fallback during transition)
 */

const VERSION = "2.0.2";

const MAX_BODY_BYTES = 16384;
const CLICK_ID_MAX_AGE_S = 30 * 86400;        // never attach a click older than Pinterest's longest click window
const RETENTION_CONTEXT_S = 30 * 86400;
const RETENTION_LINK_S = 14 * 86400;
const RETENTION_CONVERSION_S = 45 * 86400;
const RETENTION_DELIVERY_S = 14 * 86400;
const MAX_ATTEMPTS = 6;
const BACKOFF_S = [60, 300, 900, 3600, 21600];  // between attempts
const CONTEXT_WAIT_MS = [1500, 3000, 6000];     // inline wait for out-of-order checkout_completed
// Purchases without consent evidence wait (≈22 h in total) for a late browser context, then are skipped.
const DEFER_SCHEDULE_S = [300, 900, 3600, 3 * 3600, 6 * 3600, 12 * 3600];
const MAX_DEFERRALS = DEFER_SCHEDULE_S.length;
const CONSENT_MAX_AGE_S = 30 * 86400;           // a stored "permitted" decision older than this is treated as unknown
const FETCH_TIMEOUT_MS = 10000;                 // Pinterest request timeout (retryable)
const STALE_CLAIM_S = 300;                      // a claimed row untouched this long was interrupted; cron may reclaim it
const MAX_EVENT_AGE_S = 7 * 86400 - 3600;       // keep event_time inside the 7-day ingestion window

const NON_WEB_SOURCES = ["shopify_draft_order", "pos", "iphone", "android"];

const BROWSER_EVENTS = {
  page_visit: "page_visit",                 // from theme custom event (shared event_id with Pinterest Tag)
  product_viewed: "page_visit",             // legacy pixel v21 only
  collection_viewed: "view_category",
  search_submitted: "search",
  product_added_to_cart: "add_to_cart",
  checkout_started: "initiate_checkout",
  page_viewed: null,                        // context only
  checkout_completed: null,                 // context only; purchase comes from orders/paid
  consent_update: null                      // pixel v23: consent changed on the page (records withdrawal / grant)
};

/* ---------------------------------------------------------------- utils */

const now = () => Math.floor(Date.now() / 1000);

function json(data, status, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-store" }, extraHeaders || {})
  });
}

function log(msg, obj) {
  console.log(msg + (obj ? " " + JSON.stringify(obj) : ""));
}

function str(v, max) {
  if (v === undefined || v === null) return "";
  const s = String(v).trim();
  return max ? s.slice(0, max) : s;
}

function numericId(v) {
  const m = str(v).match(/(\d+)$/);
  return m ? m[1] : str(v);
}

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function allowedOrigins(env) {
  return str(env.ALLOWED_ORIGINS || "null,https://rawayatluxe.com,https://www.rawayatluxe.com")
    .split(",").map(s => s.trim()).filter(Boolean);
}

function corsFor(request, env) {
  const origin = request.headers.get("Origin") || "";
  const ok = allowedOrigins(env).includes(origin);
  return {
    ok,
    origin,
    headers: ok ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    } : { "Vary": "Origin" }
  };
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// HMAC over the exact raw bytes Shopify sent.
async function hmacBase64(secret, bytes) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes));
  let bin = "";
  for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin);
}

function epikFromUrl(u) {
  try { return str(new URL(u).searchParams.get("epik"), 512); } catch (e) { return ""; }
}

function isPinterestReferral(sourceUrl, referrer, clickId) {
  if (clickId) return true;
  try {
    const u = new URL(sourceUrl);
    if (u.searchParams.get("epik")) return true;
    if ((u.searchParams.get("utm_source") || "").toLowerCase().includes("pinterest")) return true;
  } catch (e) { /* ignore */ }
  return /(^|\.)pinterest\.[a-z.]+|pin\.it/i.test(str(referrer));
}

// Keep the page URL useful for Pinterest but drop query noise (tokens, emails in params, etc).
function cleanSourceUrl(u) {
  try {
    const url = new URL(u);
    const keep = new URLSearchParams();
    for (const k of ["epik", "variant", "q", "utm_source", "utm_medium", "utm_campaign"]) {
      const v = url.searchParams.get(k);
      if (v) keep.set(k, v.slice(0, 300));
    }
    const qs = keep.toString();
    return (url.origin + url.pathname + (qs ? "?" + qs : "")).slice(0, 1000);
  } catch (e) {
    return "https://rawayatluxe.com/";
  }
}

/* ---------------------------------------------------- normalization (Pinterest) */

const norm = {
  email: v => str(v).toLowerCase(),
  name: v => str(v).toLowerCase(),
  city: v => str(v).toLowerCase().replace(/[^a-z0-9]/g, ""),
  state: v => str(v).toLowerCase().replace(/[^a-z0-9]/g, ""),
  zip: v => str(v).toLowerCase().replace(/[^a-z0-9]/g, ""),
  country: v => str(v).toLowerCase().replace(/[^a-z]/g, "").slice(0, 2),
  phone: (v, country) => {
    let d = str(v).replace(/[^\d]/g, "");
    if (!d) return "";
    // Pakistani local format 03XXXXXXXXX -> 923XXXXXXXXX (country code required by Pinterest)
    if (d.length === 11 && d.startsWith("03") && (!country || norm.country(country) === "pk")) d = "92" + d.slice(1);
    if (d.startsWith("00")) d = d.slice(2);
    return d;
  }
};

async function hashedUserData(p) {
  const ud = {};
  const add = async (key, value) => { if (value) ud[key] = [await sha256(value)]; };
  await add("em", norm.email(p.email));
  await add("ph", norm.phone(p.phone, p.country));
  await add("fn", norm.name(p.firstName));
  await add("ln", norm.name(p.lastName));
  await add("ct", norm.city(p.city));
  await add("st", norm.state(p.state));
  await add("zp", norm.zip(p.zip));
  await add("country", norm.country(p.country));
  const ext = [];
  if (p.clientId) ext.push(await sha256("client:" + p.clientId));
  if (p.customerId) ext.push(await sha256("customer:" + p.customerId));
  if (ext.length) ud.external_id = ext;
  if (p.ip) ud.client_ip_address = p.ip;
  if (p.ua) ud.client_user_agent = p.ua;
  if (p.clickId) ud.click_id = p.clickId;
  return ud;
}

/* ------------------------------------------------------------------ D1 */

/* Marketing permitted at consentAt. Applied only if it is newer than the stored decision (on a tie a stored
   denial wins), so a delayed older event can never undo a later withdrawal. Identifying fields are refreshed only
   when the grant is applied. Returns the effective stored decision for this client. */
async function recordGrant(env, c) {
  const t = now();
  const fresh = `(excluded.consent_at > COALESCE(contexts.consent_at, 0)
                  OR (excluded.consent_at = COALESCE(contexts.consent_at, 0) AND contexts.marketing_consent IS NOT 0))`;
  await env.DB.prepare(
    `INSERT INTO contexts (client_id, click_id, click_id_at, pinterest_referred, ip, ua, source_url, marketing_consent, consent_at, updated_at)
     VALUES (?1, NULLIF(?2,''), CASE WHEN ?2 <> '' THEN ?8 END, ?3, NULLIF(?4,''), NULLIF(?5,''), NULLIF(?6,''), 1, ?7, ?8)
     ON CONFLICT(client_id) DO UPDATE SET
       click_id = CASE WHEN ${fresh} THEN COALESCE(excluded.click_id, contexts.click_id) ELSE contexts.click_id END,
       click_id_at = CASE WHEN ${fresh} AND excluded.click_id IS NOT NULL AND excluded.click_id IS NOT contexts.click_id
                          THEN excluded.click_id_at ELSE contexts.click_id_at END,
       pinterest_referred = CASE WHEN ${fresh} THEN MAX(contexts.pinterest_referred, excluded.pinterest_referred) ELSE contexts.pinterest_referred END,
       ip = CASE WHEN ${fresh} THEN COALESCE(excluded.ip, contexts.ip) ELSE contexts.ip END,
       ua = CASE WHEN ${fresh} THEN COALESCE(excluded.ua, contexts.ua) ELSE contexts.ua END,
       source_url = CASE WHEN ${fresh} THEN COALESCE(excluded.source_url, contexts.source_url) ELSE contexts.source_url END,
       marketing_consent = CASE WHEN ${fresh} THEN 1 ELSE contexts.marketing_consent END,
       consent_at = MAX(COALESCE(contexts.consent_at, 0), excluded.consent_at),
       updated_at = excluded.updated_at`
  ).bind(c.clientId, c.clickId || "", c.referred ? 1 : 0, c.ip || "", c.ua || "", c.sourceUrl || "", c.consentAt, t).run();
  return env.DB.prepare(`SELECT marketing_consent, consent_at FROM contexts WHERE client_id = ?1`).bind(c.clientId).first();
}

/* Marketing denied / withdrawn at consentAt. Stores only what is needed to enforce the decision (the pseudonymous
   pixel client_id and the decision time) and erases any identifying data held for that browser. */
async function recordDenial(env, clientId, consentAt) {
  const fresh = `excluded.consent_at >= COALESCE(contexts.consent_at, 0)`;
  await env.DB.prepare(
    `INSERT INTO contexts (client_id, pinterest_referred, marketing_consent, consent_at, updated_at)
     VALUES (?1, 0, 0, ?2, ?3)
     ON CONFLICT(client_id) DO UPDATE SET
       marketing_consent = CASE WHEN ${fresh} THEN 0 ELSE contexts.marketing_consent END,
       click_id = CASE WHEN ${fresh} THEN NULL ELSE contexts.click_id END,
       click_id_at = CASE WHEN ${fresh} THEN NULL ELSE contexts.click_id_at END,
       pinterest_referred = CASE WHEN ${fresh} THEN 0 ELSE contexts.pinterest_referred END,
       ip = CASE WHEN ${fresh} THEN NULL ELSE contexts.ip END,
       ua = CASE WHEN ${fresh} THEN NULL ELSE contexts.ua END,
       source_url = CASE WHEN ${fresh} THEN NULL ELSE contexts.source_url END,
       consent_at = MAX(COALESCE(contexts.consent_at, 0), excluded.consent_at),
       updated_at = excluded.updated_at`
  ).bind(clientId, consentAt, now()).run();
  return env.DB.prepare(`SELECT marketing_consent, consent_at FROM contexts WHERE client_id = ?1`).bind(clientId).first();
}

/* permitted | denied | unknown for one stored context row. */
function consentOf(row) {
  if (!row || row.legacy) return "unknown";                    // legacy KV contexts carry no consent evidence
  if (row.marketing_consent === 0) return "denied";
  if (row.marketing_consent === 1 && row.consent_at && now() - row.consent_at <= CONSENT_MAX_AGE_S) return "permitted";
  return "unknown";                                            // missing or expired decision is never permission
}

/* Browser-side consent signal from the pixel payload: 1 permitted, 0 denied, null unknown/absent. */
function payloadConsent(b) {
  return b && b.consent && typeof b.consent.marketing === "boolean" ? (b.consent.marketing ? 1 : 0) : null;
}

/* Decision time from the event's own timestamp (so out-of-order delivery keeps the true order), clamped. */
function decisionTime(b) {
  const t = Number(b && b.event_time);
  if (Number.isFinite(t) && t > now() - MAX_EVENT_AGE_S && t <= now() + 300) return Math.min(Math.floor(t), now());
  return now();
}

async function link(env, key, clientId) {
  await env.DB.prepare(
    `INSERT INTO links (link_key, client_id, created_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(link_key) DO UPDATE SET client_id = excluded.client_id`
  ).bind(key, clientId, now()).run();
}

/* Every browser context linked to this order (by order id and by checkout token). */
async function findContexts(env, orderId, checkoutToken) {
  const keys = [];
  if (orderId) keys.push("order:" + orderId);
  if (checkoutToken) keys.push("checkout:" + checkoutToken);
  const rows = [];
  const seen = new Set();
  for (const k of keys) {
    const row = await env.DB.prepare(
      `SELECT c.*, ?1 AS matched_by FROM links l JOIN contexts c ON c.client_id = l.client_id WHERE l.link_key = ?1`
    ).bind(k).first();
    if (row && !seen.has(row.client_id)) { seen.add(row.client_id); rows.push(row); }
  }
  if (!rows.length && env.RAWAYAT_CONTEXT) {
    // Legacy v1 KV contexts have no consent evidence: reported as unknown, never used to authorize a send.
    for (const k of keys) {
      try { if (await env.RAWAYAT_CONTEXT.get(k)) { rows.push({ legacy: true, matched_by: "kv:" + k.split(":")[0] }); break; } }
      catch (e) { /* ignore */ }
    }
  }
  return rows;
}

/* Order-level decision. Any denial wins; permission needs at least one permitted context and no denial. */
async function purchaseConsent(env, order) {
  const rows = await findContexts(env, numericId(order.id), str(order.checkout_token));
  const states = rows.map(consentOf);
  if (states.includes("denied")) return { state: "denied", context: null, rows };
  const i = states.indexOf("permitted");
  if (i >= 0) return { state: "permitted", context: rows[i], rows };
  const reason = !rows.length ? "no_context" : rows.some(r => r.legacy) ? "legacy_kv_no_consent"
    : rows.some(r => r.marketing_consent === 1) ? "consent_expired" : "consent_unknown";
  return { state: "unknown", context: null, rows, reason };
}

/* ------------------------------------------------------------- Pinterest */

function pinterestUrl(env, test) {
  const base = str(env.PINTEREST_API_BASE) || "https://api.pinterest.com";
  const acct = str(env.PINTEREST_AD_ACCOUNT_ID) || "549770811101";
  return base + "/v5/ad_accounts/" + acct + "/events" + (test ? "?test=true" : "");
}

/* Returns {ok, retryable, status, processed, error, warnings} — HTTP 200 alone is not treated as success. */
async function sendPinterest(env, event, test) {
  if (!env.PINTEREST_ACCESS_TOKEN) return { ok: false, retryable: false, status: 0, error: "token_missing" };
  let res, text;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    res = await fetch(pinterestUrl(env, test), {
      method: "POST",
      headers: { "Authorization": "Bearer " + env.PINTEREST_ACCESS_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify({ data: [event] }),
      signal: ac.signal
    });
    text = await res.text();
  } catch (e) {
    const timedOut = ac.signal.aborted;
    return { ok: false, retryable: true, status: 0, error: timedOut ? "timeout" : "network:" + String(e).slice(0, 200) };
  } finally {
    clearTimeout(timer);
  }
  let body = null;
  try { body = JSON.parse(text); } catch (e) { /* non-JSON */ }
  const ev = body && Array.isArray(body.events) ? body.events[0] : null;
  const processed = body && typeof body.num_events_processed === "number" ? body.num_events_processed : null;
  const out = {
    status: res.status,
    processed,
    received: body && body.num_events_received,
    eventStatus: ev && ev.status,
    error: (ev && ev.error_message) || (!res.ok ? str(body && (body.message || body.code) || text, 300) : null),
    warnings: (ev && ev.warning_message) || null
  };
  // Pinterest reports accepted events as status "processed" (observed 2026-12-17); "success" kept for compatibility.
  if (res.ok && processed === 1 && (!ev || ev.status === "processed" || ev.status === "success")) return Object.assign(out, { ok: true, retryable: false });
  const retryable = res.status === 429 || res.status >= 500 || res.status === 0;
  return Object.assign(out, { ok: false, retryable });
}

function logPinterest(label, event, test, r) {
  log("Pinterest response", {
    label, test: !!test, event_name: event.event_name, event_id: event.event_id,
    status: r.status, ok: r.ok, processed: r.processed, event_status: r.eventStatus || null,
    error: r.error || null, warnings: r.warnings || null,
    click_id: event.user_data.click_id ? "present" : "missing",
    ip: event.user_data.client_ip_address ? "present" : "missing",
    ua: event.user_data.client_user_agent ? "present" : "missing",
    em: event.user_data.em ? "present" : "missing",
    content_ids: event.custom_data && event.custom_data.content_ids ? event.custom_data.content_ids.length : 0
  });
}

/* ------------------------------------------------------- browser events */

async function handleBrowser(request, env, ctx) {
  const cors = corsFor(request, env);
  if (request.method === "OPTIONS") return new Response(null, { status: cors.ok ? 204 : 403, headers: cors.headers });
  if (!cors.ok) {
    log("Browser event rejected: origin", { origin: cors.origin || "none" });
    return json({ ok: false, error: "origin" }, 403, cors.headers);
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ ok: false, error: "too_large" }, 413, cors.headers);
  let b;
  try { b = JSON.parse(raw); } catch (e) { return json({ ok: false, error: "bad_json" }, 400, cors.headers); }
  const type = str(b.type, 40);
  if (!(type in BROWSER_EVENTS)) return json({ ok: false, error: "unsupported_type" }, 400, cors.headers);

  const test = b.test === true;
  const consent = payloadConsent(b);
  const consentAt = decisionTime(b);
  const clientId = str(b.client_id, 128);
  const checkoutToken = str(b.checkout_token, 128);
  const orderId = b.order_id ? numericId(b.order_id) : "";

  if (consent === null) {
    // No affirmative evidence: never treated as permission. Nothing stored, nothing sent.
    log("Browser event skipped: consent unknown", { type });
    return json({ ok: true, skipped: "consent_unknown" }, 200, cors.headers);
  }

  if (consent === 0) {
    // Denial or withdrawal: record the decision (client_id + time only), erase identifying data, send nothing.
    // Order/checkout links are kept so a later paid-order webhook is skipped instead of waiting.
    if (env.DB && clientId) {
      try {
        await recordDenial(env, clientId, consentAt);
        if (checkoutToken) await link(env, "checkout:" + checkoutToken, clientId);
        if (orderId) await link(env, "order:" + orderId, clientId);
      } catch (e) { log("Consent store error", { type, error: String(e).slice(0, 200) }); }
    }
    log("Browser event skipped: consent denied", { type, recorded: !!(env.DB && clientId) });
    return json({ ok: true, skipped: "consent_denied" }, 200, cors.headers);
  }

  const sourceUrl = cleanSourceUrl(str(b.event_source_url, 2000));
  let clickId = str(b.click_id, 512) || epikFromUrl(str(b.event_source_url, 2000));
  const ip = request.headers.get("CF-Connecting-IP") || "";
  const ua = str(request.headers.get("User-Agent"), 512);
  const referred = isPinterestReferral(str(b.event_source_url, 2000), str(b.referrer, 500), clickId);

  if (env.DB && clientId) {
    let effective = null;
    try {
      effective = await recordGrant(env, { clientId, clickId, referred, ip, ua, sourceUrl, consentAt });
      if (checkoutToken) await link(env, "checkout:" + checkoutToken, clientId);
      if (orderId) await link(env, "order:" + orderId, clientId);
    } catch (e) {
      log("Context store error", { type, error: String(e).slice(0, 200) });
    }
    // A newer stored decision (e.g. a withdrawal that arrived first) overrides this older "permitted" event.
    if (effective && effective.marketing_consent !== 1) {
      log("Browser event skipped: superseded by newer consent decision", { type });
      return json({ ok: true, skipped: "consent_superseded" }, 200, cors.headers);
    }
  }

  const eventName = BROWSER_EVENTS[type];
  if (!eventName) return json({ ok: true, stored: true }, 200, cors.headers);

  // Same browser, earlier Pinterest landing: reuse the stored click ID if it is still within the click window.
  if (!clickId && env.DB && clientId) {
    try {
      const row = await env.DB.prepare(`SELECT click_id, click_id_at FROM contexts WHERE client_id = ?1`).bind(clientId).first();
      if (row && row.click_id && (!row.click_id_at || now() - row.click_id_at <= CLICK_ID_MAX_AGE_S)) clickId = row.click_id;
    } catch (e) { /* non-fatal */ }
  }

  // page_visit: only accept the theme event that carries the Tag's event_id (or legacy product_viewed)
  const eventId = str(b.event_id, 128);
  if (!eventId) return json({ ok: false, error: "event_id_required" }, 400, cors.headers);

  const event = await buildBrowserEvent(b, type, eventName, eventId, { clientId, clickId, ip, ua, sourceUrl });
  if (!event) return json({ ok: false, error: "incomplete_event" }, 400, cors.headers);

  const r = await sendPinterest(env, event, test);
  logPinterest(type, event, test, r);
  if (!r.ok && r.retryable && env.DB) {
    ctx.waitUntil(queueBrowserRetry(env, event, test, r, clientId));
  }
  return json({ ok: r.ok, event_name: eventName, queued: !r.ok && r.retryable }, r.ok ? 200 : 202, cors.headers);
}

async function buildBrowserEvent(b, type, eventName, eventId, c) {
  const currency = str(b.currency, 3).toUpperCase() || "PKR";
  const custom = {};
  const pid = numericId(b.product_id);
  const vid = numericId(b.variant_id);
  const contentId = pid || vid;   // catalog g:id is the Shopify product ID

  if (eventName === "page_visit" || eventName === "add_to_cart") {
    if (contentId) {
      const price = Number(b.product_price);
      const qty = Math.max(1, Math.trunc(Number(b.product_quantity) || 1));
      custom.content_ids = [contentId];
      custom.content_name = str(b.product_title, 200) || undefined;
      custom.content_category = str(b.product_type, 200) || undefined;
      custom.content_brand = str(b.product_brand, 200) || undefined;
      custom.contents = [{ id: contentId, item_price: Number.isFinite(price) && price >= 0 ? price.toFixed(2) : undefined, quantity: qty }];
      if (eventName === "add_to_cart") {
        const line = Number(b.order_value);
        const value = Number.isFinite(line) && line >= 0 ? line : (Number.isFinite(price) ? price * qty : 0);
        custom.value = value.toFixed(2);
        custom.currency = currency;
        custom.num_items = qty;
      }
    } else if (eventName === "add_to_cart") {
      return null;
    }
  } else if (eventName === "view_category") {
    custom.content_category = str(b.collection_title, 200) || undefined;
    custom.content_ids = Array.isArray(b.product_ids) ? b.product_ids.slice(0, 20).map(numericId).filter(Boolean) : undefined;
  } else if (eventName === "search") {
    custom.search_string = str(b.search_query, 200);
    if (!custom.search_string) return null;
  } else if (eventName === "initiate_checkout") {
    const lines = Array.isArray(b.line_items) ? b.line_items.slice(0, 50) : [];
    const ids = [], contents = [];
    let items = 0;
    for (const li of lines) {
      const id = numericId(li.product_id) || numericId(li.variant_id);
      if (!id) continue;
      const q = Math.max(1, Math.trunc(Number(li.quantity) || 1));
      ids.push(id); items += q;
      contents.push({ id, item_price: Number.isFinite(Number(li.price)) ? Number(li.price).toFixed(2) : undefined, quantity: q });
    }
    if (ids.length) { custom.content_ids = ids; custom.contents = contents; custom.num_items = items; }
    const v = Number(b.order_value);
    if (Number.isFinite(v) && v >= 0) { custom.value = v.toFixed(2); custom.currency = currency; }
  }
  Object.keys(custom).forEach(k => custom[k] === undefined && delete custom[k]);

  const t = Number(b.event_time);
  const eventTime = Number.isFinite(t) && t > 0 && t <= now() + 300 && t > now() - MAX_EVENT_AGE_S ? Math.floor(t) : now();
  const user_data = await hashedUserData({
    email: b.email, phone: b.phone, firstName: b.first_name, lastName: b.last_name,
    city: b.city, state: b.state, zip: b.zip, country: b.country,
    clientId: c.clientId, ip: c.ip, ua: c.ua, clickId: c.clickId
  });
  return {
    event_name: eventName,
    action_source: "web",
    event_time: eventTime,
    event_id: eventId,
    event_source_url: c.sourceUrl,
    partner_name: "direct",
    user_data,
    custom_data: custom
  };
}

async function queueBrowserRetry(env, event, test, r, clientId) {
  try {
    await env.DB.prepare(
      `INSERT INTO conversions (event_id, event_name, source, status, attempts, next_attempt_at, payload, last_status, last_error, is_test, client_id, created_at, updated_at)
       VALUES (?1, ?2, 'browser', 'retry', 1, ?3, ?4, ?5, ?6, ?7, NULLIF(?8,''), ?9, ?9) ON CONFLICT(event_id) DO NOTHING`
    ).bind(event.event_id, event.event_name, now() + BACKOFF_S[0], JSON.stringify(event), r.status, str(r.error, 300), test ? 1 : 0,
           clientId || "", now()).run();
  } catch (e) { log("Retry queue error", { error: String(e).slice(0, 200) }); }
}

/* ------------------------------------------------------- Shopify webhook */

async function handleWebhook(request, env, ctx) {
  const rawBytes = new Uint8Array(await request.arrayBuffer());
  const provided = request.headers.get("X-Shopify-Hmac-Sha256") || "";
  const isTest = request.headers.get("X-Rawayat-Test") === "1";
  const secret = isTest ? env.TEST_HMAC_SECRET : env.SHOPIFY_WEBHOOK_SECRET;
  if (!secret) {
    log("Webhook rejected: secret not configured", { test: isTest });
    return json({ ok: false, error: "not_configured" }, 500);   // fail closed
  }
  if (!provided || !timingSafeEqual(await hmacBase64(secret, rawBytes), provided)) {
    log("Webhook rejected: invalid signature", { test: isTest });
    return json({ ok: false, error: "invalid_signature" }, 401);
  }
  const topic = str(request.headers.get("X-Shopify-Topic"));
  const webhookId = str(request.headers.get("X-Shopify-Webhook-Id"), 128);
  let order;
  try { order = JSON.parse(new TextDecoder().decode(rawBytes)); } catch (e) { return json({ ok: false, error: "bad_json" }, 400); }
  const orderId = numericId(order && order.id);
  if (!orderId) return json({ ok: false, error: "no_order_id" }, 400);
  if (topic && topic !== "orders/paid") {
    log("Webhook ignored: topic", { topic });
    return json({ ok: true, ignored: topic });
  }
  if (!env.DB) return json({ ok: false, error: "db_missing" }, 500);

  // Delivery-level dedupe (Shopify retries reuse X-Shopify-Webhook-Id)
  if (webhookId) {
    const d = await env.DB.prepare(
      `INSERT INTO webhook_deliveries (webhook_id, topic, order_id, received_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(webhook_id) DO NOTHING`
    ).bind(webhookId, topic || "orders/paid", orderId, now()).run();
    if (!d.meta.changes) {
      log("Webhook duplicate delivery ignored", { order_id: orderId });
      return json({ ok: true, duplicate: "delivery" });
    }
  }

  // Only storefront orders are web conversions. Draft/admin/POS orders are not attributable to a web session.
  const sourceName = str(order.source_name);
  if (!isTest && sourceName && NON_WEB_SOURCES.includes(sourceName)) {
    log("Webhook skipped: non-storefront order", { order_id: orderId, source_name: sourceName });
    return json({ ok: true, skipped: "non_web_source" });
  }

  // Shopify test orders (bogus gateway, test mode) go to Pinterest Test Events only, never production.
  const test = isTest || order.test === true;
  const eventId = (test ? "test-" : "") + "shopify-order-" + orderId;
  // Order-level exactly-once claim; concurrent deliveries race on the primary key. The winner holds the row
  // as 'processing'; cron only reclaims it if it is left untouched for STALE_CLAIM_S (interrupted invocation).
  const claim = await env.DB.prepare(
    `INSERT INTO conversions (event_id, event_name, source, status, attempts, next_attempt_at, order_json, is_test, created_at, updated_at)
     VALUES (?1, 'checkout', 'webhook', 'processing', 0, ?2, ?3, ?4, ?2, ?2) ON CONFLICT(event_id) DO NOTHING`
  ).bind(eventId, now(), JSON.stringify(order), test ? 1 : 0).run();
  if (!claim.meta.changes) {
    log("Webhook duplicate order ignored", { order_id: orderId, event_id: eventId });
    return json({ ok: true, duplicate: "order" });
  }
  log("Shopify order paid received", { order_id: orderId, test, checkout_token: order.checkout_token ? "present" : "missing",
    financial_status: str(order.financial_status), gateway: str((order.payment_gateway_names || []).join(","), 80) });

  ctx.waitUntil(processPurchase(env, eventId, order, test, { inlineWait: true }));
  return json({ ok: true, received: true });
}

/* Caller must hold the row (status 'processing'). Consent is evaluated here on every pass — first delivery,
   deferral re-checks and retries after Pinterest errors alike — and once more immediately before the request. */
async function processPurchase(env, eventId, order, test, opts) {
  try {
    let decision = await purchaseConsent(env, order);
    if (decision.state === "unknown" && opts.inlineWait) {
      for (const ms of CONTEXT_WAIT_MS) {                      // out-of-order checkout_completed
        await new Promise(r => setTimeout(r, ms));
        decision = await purchaseConsent(env, order);
        if (decision.state !== "unknown") break;
      }
    }
    if (decision.state === "denied") {
      await finalize(env, eventId, "skipped", null, "consent_denied", false);
      log("Purchase skipped: marketing consent denied", { event_id: eventId });
      return;
    }
    if (decision.state === "unknown") {
      await deferOrSkip(env, eventId, decision.reason);
      return;
    }
    const event = await buildPurchaseEvent(order, decision.context, eventId);
    // Final gate: re-read consent right before the outbound request (a withdrawal may have just arrived).
    const last = await purchaseConsent(env, order);
    if (last.state !== "permitted") {
      if (last.state === "denied") {
        await finalize(env, eventId, "skipped", null, "consent_denied", false);
        log("Purchase skipped: marketing consent denied", { event_id: eventId });
      } else {
        await deferOrSkip(env, eventId, last.reason);
      }
      return;
    }
    log("Purchase enrichment", {
      event_id: eventId, context: decision.context.matched_by, consent: "permitted",
      click_id: event.user_data.click_id ? "present" : "missing",
      ip: event.user_data.client_ip_address ? "present" : "missing",
      ua: event.user_data.client_user_agent ? "present" : "missing"
    });
    const r = await sendPinterest(env, event, test);
    logPinterest("checkout", event, test, r);
    await afterSend(env, eventId, r, !!event.user_data.click_id);
  } catch (e) {
    log("Purchase processing error", { event_id: eventId, error: String(e).slice(0, 300) });
    await scheduleRetry(env, eventId, 0, "exception:" + String(e).slice(0, 200)).catch(() => {});
  }
}

/* Unknown consent: wait for evidence on a bounded schedule, then skip. Never sends without evidence. */
async function deferOrSkip(env, eventId, reason) {
  const row = await env.DB.prepare(`SELECT deferrals FROM conversions WHERE event_id=?1`).bind(eventId).first();
  const n = row ? (row.deferrals || 0) : 0;
  if (n >= MAX_DEFERRALS) {
    await finalize(env, eventId, "skipped", null, "consent_unverified:" + (reason || "unknown"), false);
    log("Purchase skipped: consent not verified", { event_id: eventId, reason, deferrals: n });
    return;
  }
  const delay = DEFER_SCHEDULE_S[n];
  await env.DB.prepare(
    `UPDATE conversions SET status='deferred', deferrals=?2, next_attempt_at=?3, last_error=?4, updated_at=?5 WHERE event_id=?1`
  ).bind(eventId, n + 1, now() + delay, "awaiting_consent:" + (reason || "unknown"), now()).run();
  log("Purchase deferred: awaiting consent evidence", { event_id: eventId, reason, deferral: n + 1, in_s: delay });
}

async function buildPurchaseEvent(order, context, eventId) {
  const addr = order.shipping_address || order.billing_address || {};
  const cust = order.customer || {};
  const country = addr.country_code || addr.country || "";
  const ctx = context || {};
  const clickFresh = ctx.click_id && (!ctx.click_id_at || now() - ctx.click_id_at <= CLICK_ID_MAX_AGE_S);
  const clickId = clickFresh ? ctx.click_id : (epikFromUrl(ctx.source_url || "") || "");
  const user_data = await hashedUserData({
    email: order.email || order.contact_email || cust.email,
    phone: order.phone || addr.phone || cust.phone,
    firstName: addr.first_name || cust.first_name,
    lastName: addr.last_name || cust.last_name,
    city: addr.city, state: addr.province_code || addr.province, zip: addr.zip, country,
    clientId: ctx.client_id, customerId: cust.id,
    ip: ctx.ip || order.browser_ip || (order.client_details && order.client_details.browser_ip) || "",
    ua: ctx.ua || (order.client_details && order.client_details.user_agent) || "",
    clickId
  });

  const contents = [], ids = [];
  let items = 0;
  for (const li of Array.isArray(order.line_items) ? order.line_items : []) {
    const id = str(li.product_id || li.variant_id || "");
    if (!id) continue;          // custom/non-catalog lines (e.g. tips) are not catalog items
    const q = Math.max(1, Math.trunc(Number(li.quantity) || 1));
    const price = li.price !== undefined ? Number(li.price)
      : Number(li.price_set && li.price_set.shop_money && li.price_set.shop_money.amount);
    contents.push({ id, item_name: str(li.title, 200), item_price: Number.isFinite(price) ? price.toFixed(2) : undefined, quantity: q });
    ids.push(id);
    items += q;
  }

  // Pinterest: purchase value is pre-tax, pre-shipping. Shop currency (PKR) amounts are used throughout.
  const sub = order.current_subtotal_price ?? order.subtotal_price ?? order.total_price ?? "0";
  const value = Number(sub) || 0;
  const currency = str(order.currency || "PKR").toUpperCase();

  // Paid time for delayed (e.g. COD) payments; fall back to creation, clamped to the ingestion window.
  let t = now();
  const created = Date.parse(order.processed_at || order.created_at || "");
  if (Number.isFinite(created)) {
    const c = Math.floor(created / 1000);
    if (now() - c <= MAX_EVENT_AGE_S && c <= now()) t = c;
  }
  return {
    event_name: "checkout",
    action_source: "web",
    event_time: t,
    event_id: eventId,
    event_source_url: cleanSourceUrl(ctx.source_url || "https://rawayatluxe.com/"),
    partner_name: "direct",
    user_data,
    custom_data: { currency, value: value.toFixed(2), order_id: numericId(order.id), num_items: items, content_ids: ids, contents }
  };
}

async function afterSend(env, eventId, r, hadClick) {
  if (r.ok) return finalize(env, eventId, "sent", r.status, null, hadClick);
  if (r.retryable) return scheduleRetry(env, eventId, r.status, r.error);
  return finalize(env, eventId, "failed", r.status, r.error, hadClick);
}

async function finalize(env, eventId, status, httpStatus, error, hadClick) {
  await env.DB.prepare(
    `UPDATE conversions SET status=?2, attempts=attempts+1, last_status=?3, last_error=?4, click_id=?5,
       order_json=NULL, payload=NULL, next_attempt_at=NULL, updated_at=?6 WHERE event_id=?1`
  ).bind(eventId, status, httpStatus, str(error, 300) || null, hadClick ? 1 : 0, now()).run();
}

async function scheduleRetry(env, eventId, httpStatus, error) {
  const row = await env.DB.prepare(`SELECT attempts FROM conversions WHERE event_id=?1`).bind(eventId).first();
  const attempts = (row ? row.attempts : 0) + 1;
  if (attempts >= MAX_ATTEMPTS) {
    log("Giving up after max attempts", { event_id: eventId, attempts });
    return finalize(env, eventId, "failed", httpStatus, error, false);
  }
  const delay = BACKOFF_S[Math.min(attempts - 1, BACKOFF_S.length - 1)];
  await env.DB.prepare(
    `UPDATE conversions SET status='retry', attempts=?2, next_attempt_at=?3, last_status=?4, last_error=?5, updated_at=?6 WHERE event_id=?1`
  ).bind(eventId, attempts, now() + delay, httpStatus, str(error, 300), now()).run();
  log("Retry scheduled", { event_id: eventId, attempts, in_s: delay });
}

/* ------------------------------------------------------------------ cron */

/* Browser-event retry: resend only if the browser's stored decision is still "permitted" right now. */
async function retryBrowserEvent(env, row) {
  const ctxRow = row.client_id
    ? await env.DB.prepare(`SELECT marketing_consent, consent_at FROM contexts WHERE client_id = ?1`).bind(row.client_id).first()
    : null;
  const state = consentOf(ctxRow);
  if (state !== "permitted") {
    await finalize(env, row.event_id, "skipped", null, state === "denied" ? "consent_denied" : "consent_unverified", false);
    log("Browser retry skipped: consent " + state, { event_id: row.event_id });
    return;
  }
  const event = JSON.parse(row.payload);
  const r = await sendPinterest(env, event, !!row.is_test);
  logPinterest("retry:" + event.event_name, event, !!row.is_test, r);
  await afterSend(env, row.event_id, r, !!event.user_data.click_id);
}

async function runScheduled(env) {
  const t0 = now();
  // Due work: scheduled retries/deferrals, plus claims left untouched by an interrupted invocation
  // ('pending' is the v2.0.1 claim state, kept so rows created before this deployment are picked up).
  const due = await env.DB.prepare(
    `SELECT * FROM conversions
      WHERE (status IN ('retry','deferred') AND next_attempt_at <= ?1)
         OR (status IN ('processing','pending') AND updated_at <= ?2)
      ORDER BY next_attempt_at LIMIT 25`
  ).bind(t0, t0 - STALE_CLAIM_S).all();
  let processed = 0;
  for (const row of due.results || []) {
    // Claim before work so overlapping cron runs (or a late inline pass) cannot process the same row twice.
    const claim = await env.DB.prepare(
      `UPDATE conversions SET status='processing', updated_at=?3 WHERE event_id=?1 AND status=?2 AND updated_at=?4`
    ).bind(row.event_id, row.status, now(), row.updated_at).run();
    if (!claim.meta.changes) continue;
    processed++;
    if (row.source === "webhook" && row.order_json) {
      await processPurchase(env, row.event_id, JSON.parse(row.order_json), !!row.is_test, { inlineWait: false });
    } else if (row.source === "browser" && row.payload) {
      await retryBrowserEvent(env, row);
    } else {
      await finalize(env, row.event_id, "failed", null, "nothing_to_send", false);
    }
  }
  const t = now();
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM contexts WHERE updated_at < ?1`).bind(t - RETENTION_CONTEXT_S),
    env.DB.prepare(`DELETE FROM links WHERE created_at < ?1`).bind(t - RETENTION_LINK_S),
    env.DB.prepare(`DELETE FROM conversions WHERE status IN ('sent','failed','skipped') AND updated_at < ?1`).bind(t - RETENTION_CONVERSION_S),
    env.DB.prepare(`DELETE FROM webhook_deliveries WHERE received_at < ?1`).bind(t - RETENTION_DELIVERY_S)
  ]);
  if (processed) log("Scheduled run", { processed });
}

/* ------------------------------------------------------------ diagnostics */

async function handleStats(request, env) {
  // Aggregate counts only (no identifiers). Authorized by TEST_HMAC_SECRET as a bearer value.
  const auth = request.headers.get("Authorization") || "";
  if (!env.TEST_HMAC_SECRET || !timingSafeEqual(auth, "Bearer " + env.TEST_HMAC_SECRET)) return json({ ok: false }, 404);
  const q = async sql => (await env.DB.prepare(sql).first()) || {};
  return json({
    ok: true, version: VERSION,
    contexts: await q(`SELECT COUNT(*) total, SUM(pinterest_referred) pinterest_referred,
                        SUM(CASE WHEN pinterest_referred=1 AND click_id IS NOT NULL THEN 1 ELSE 0 END) referred_with_click,
                        SUM(CASE WHEN click_id IS NOT NULL THEN 1 ELSE 0 END) with_click,
                        SUM(CASE WHEN marketing_consent=1 THEN 1 ELSE 0 END) consent_permitted,
                        SUM(CASE WHEN marketing_consent=0 THEN 1 ELSE 0 END) consent_denied,
                        SUM(CASE WHEN marketing_consent IS NULL THEN 1 ELSE 0 END) consent_unknown FROM contexts`),
    conversions: (await env.DB.prepare(`SELECT source, event_name, status, is_test,
                                               CASE WHEN status IN ('skipped','deferred') THEN substr(last_error,1,40) END reason,
                                               COUNT(*) n, SUM(click_id) with_click
                                        FROM conversions GROUP BY 1,2,3,4,5`).all()).results
  });
}

/* ----------------------------------------------------------------- entry */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const contextPath = str(env.CONTEXT_PATH);
    const webhookPath = str(env.WEBHOOK_PATH);
    try {
      if (request.method === "GET" && url.pathname === "/") {
        return json({ ok: true, worker: "rawayat-pinterest-conversions", version: VERSION,
          d1: !!env.DB, pinterest: !!env.PINTEREST_ACCESS_TOKEN, webhook_hmac_secret_configured: !!env.SHOPIFY_WEBHOOK_SECRET,
          routes_configured: !!(contextPath && webhookPath) });
      }
      if (contextPath && url.pathname === contextPath && (request.method === "POST" || request.method === "OPTIONS")) {
        return await handleBrowser(request, env, ctx);
      }
      if (webhookPath && url.pathname === webhookPath && request.method === "POST") {
        return await handleWebhook(request, env, ctx);
      }
      if (url.pathname === "/__stats" && request.method === "GET") return await handleStats(request, env);
      return json({ ok: false, error: "not_found" }, 404);
    } catch (e) {
      log("Unhandled error", { path: url.pathname === contextPath ? "context" : url.pathname === webhookPath ? "webhook" : "other", error: String(e).slice(0, 300) });
      return json({ ok: false, error: "internal" }, 500);
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runScheduled(env).catch(e => log("Scheduled error", { error: String(e).slice(0, 300) })));
  }
};
