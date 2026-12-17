// Rawayat conversions v2.0.2 — consent scenario suite (30 required scenarios + regression/security checks).
// Runs against an isolated local Worker (wrangler dev, local D1 + KV) and a mock Pinterest API. Synthetic data only.
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import fs from "node:fs";

const W = "http://127.0.0.1:8787";
const M = "http://127.0.0.1:8790";
const ORIGIN = "https://rawayatluxe.com";
const SECRET = "local-shopify-secret";
const TEST_SECRET = "local-test-secret";
const CFG = "--config wrangler.test.toml --persist-to .wrangler-test";
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nowS = () => Math.floor(Date.now() / 1000);
const DAY = 86400;

function check(id, name, cond, detail) {
  results.push({ id, name, pass: !!cond, detail: cond ? "" : String(JSON.stringify(detail)).slice(0, 600) });
}
async function mfetch(path) {              // control-plane calls to the mock; one retry on a stale keep-alive socket
  try { return await fetch(M + path, { headers: { Connection: "close" } }); }
  catch (e) { await sleep(200); return fetch(M + path, { headers: { Connection: "close" } }); }
}
async function reset() { await mfetch("/__reset"); }
async function received() { return (await mfetch("/__received")).json(); }
async function force(s) { await mfetch("/__force/" + s); }
const forOrder = (rec, id) => rec.filter(x => x.ev && x.ev.event_id && x.ev.event_id.endsWith("shopify-order-" + id));
function sh(cmd) {
  return execSync(cmd, { env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" }, stdio: ["ignore", "pipe", "pipe"] }).toString();
}
function sql(q) {
  q = q.replace(/\s*\n\s*/g, " ");
  return JSON.parse(sh(`npx wrangler d1 execute rawayat-conversions-test --local ${CFG} --json --command ${JSON.stringify(q)}`))[0].results;
}
const row = id => sql(`SELECT status, attempts, deferrals, last_error, client_id FROM conversions WHERE event_id='${id}'`)[0];
const ctxRow = c => sql(`SELECT * FROM contexts WHERE client_id='${c}'`)[0];

async function browser(body, origin = ORIGIN) {
  const r = await fetch(W + "/ctx-local", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin,
    "User-Agent": "Mozilla/5.0 synthetic", "CF-Connecting-IP": "203.0.113.7" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const P = { marketing: true }, D = { marketing: false };
async function webhook(order, { secret = SECRET, webhookId = crypto.randomUUID(), topic = "orders/paid", tamper = false, test = false } = {}) {
  const raw = JSON.stringify(order);
  const hmac = crypto.createHmac("sha256", secret).update(raw, "utf8").digest("base64");
  const headers = { "Content-Type": "application/json", "X-Shopify-Hmac-Sha256": hmac, "X-Shopify-Topic": topic, "X-Shopify-Webhook-Id": webhookId };
  if (test) headers["X-Rawayat-Test"] = "1";
  const r = await fetch(W + "/wh-local", { method: "POST", headers, body: tamper ? raw.replace("PKR", "USD") : raw });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const order = (id, extra = {}) => Object.assign({
  id: Number(id), checkout_token: "tok-" + id, email: " Buyer@Example.com ", phone: "03001234567", currency: "PKR",
  subtotal_price: "16499.00", current_subtotal_price: "16499.00", total_price: "16499.00", source_name: "web", test: false,
  financial_status: "paid", processed_at: new Date().toISOString(), customer: { id: 777, first_name: "Ayesha", last_name: "Khan" },
  shipping_address: { first_name: "Ayesha", last_name: "Khan", city: "Lahore", province_code: "PB", zip: "54000", country_code: "PK" },
  line_items: [{ product_id: 9781445853356, variant_id: 48797390995628, title: "Olive Mehr", quantity: 1, price: "16499.00" }]
}, extra);
// A consented browser journey that ends in a completed checkout for order `id` (links order + checkout token).
async function consentedCheckout(client, id, extra = {}) {
  await browser(Object.assign({ type: "page_viewed", client_id: client, event_source_url: "https://rawayatluxe.com/products/olive", consent: P }, extra));
  await browser({ type: "checkout_completed", client_id: client, checkout_token: "tok-" + id, order_id: "gid://shopify/OrderIdentity/" + id, consent: P });
}
const cron = async () => { await fetch(W + "/__scheduled?cron=*/10+*+*+*+*"); await sleep(1800); };
const dueNow = id => sql(`UPDATE conversions SET next_attempt_at=0 WHERE event_id='${id}'`);
// Exhaust the bounded deferral window: run the cron through every deferral slot.
async function runOutDeferrals(id) {
  for (let i = 0; i < 8; i++) { dueNow(id); await cron(); if (row(id)?.status !== "deferred") break; }
}

(async () => {
  /* 29 (setup part): rows created by v2.0.1 BEFORE the migration must still be handled under the new rules */
  const pre = { deferred: "shopify-order-2901", pending: "shopify-order-2902" };
  // rows seeded by test/seed-pre-migration.sql before migration 0002 was applied

  /* 01 permitted page visit */
  await reset();
  let r = await browser({ type: "page_visit", client_id: "c01", event_id: "rw-pv-01", event_source_url: "https://rawayatluxe.com/products/olive",
    product_id: "gid://shopify/Product/9781445853356", product_price: "16499", currency: "PKR", consent: P });
  let rec = await received();
  check("01", "Marketing permitted — page visit sent (shared event_id, catalog id)", r.status === 200 && rec.length === 1 &&
    rec[0].ev.event_id === "rw-pv-01" && rec[0].ev.custom_data.content_ids[0] === "9781445853356" && ctxRow("c01")?.marketing_consent === 1, { r, rec });

  /* 02 denied page visit */
  await reset();
  r = await browser({ type: "page_visit", client_id: "c02", event_id: "rw-pv-02", event_source_url: "https://rawayatluxe.com/?epik=EPK", consent: D });
  let c = ctxRow("c02");
  check("02", "Marketing denied — page visit: 0 Pinterest requests; only client_id+decision stored (no IP/UA/URL/click)",
    r.body?.skipped === "consent_denied" && (await received()).length === 0 && c?.marketing_consent === 0 &&
    c.ip === null && c.ua === null && c.source_url === null && c.click_id === null, { r, c });

  /* 03 unknown page visit */
  await reset();
  r = await browser({ type: "page_visit", client_id: "c03", event_id: "rw-pv-03" });
  check("03", "Consent unknown — page visit: 0 requests, nothing stored", r.body?.skipped === "consent_unknown" &&
    (await received()).length === 0 && !ctxRow("c03"), r);

  /* 04 permitted add to cart */
  await reset();
  r = await browser({ type: "product_added_to_cart", client_id: "c04", event_id: "sh-atc-04", product_id: "gid://shopify/Product/9781445853356",
    variant_id: "gid://shopify/ProductVariant/48797390995628", product_price: "16499.0", product_quantity: 2, order_value: "32998.0", currency: "PKR", consent: P });
  rec = await received();
  check("04", "Marketing permitted — AddToCart sent (value 32998.00 PKR, qty 2, product id)", rec.length === 1 && rec[0].ev.event_name === "add_to_cart" &&
    rec[0].ev.custom_data.value === "32998.00" && rec[0].ev.custom_data.currency === "PKR" && rec[0].ev.custom_data.num_items === 2 &&
    rec[0].ev.custom_data.content_ids[0] === "9781445853356", rec);

  /* 05 denied add to cart */
  await reset();
  r = await browser({ type: "product_added_to_cart", client_id: "c05", event_id: "sh-atc-05", product_id: "9781445853356", consent: D });
  check("05", "Marketing denied — AddToCart: 0 requests", r.body?.skipped === "consent_denied" && (await received()).length === 0, r);

  /* 06 permitted paid purchase */
  await reset();
  await consentedCheckout("c06", 2006, { event_source_url: "https://rawayatluxe.com/products/olive?epik=EPIK_06" });
  r = await webhook(order(2006)); await sleep(1500);
  rec = forOrder(await received(), 2006);
  check("06", "Marketing permitted — paid purchase sent once with click_id, PKR value, catalog ids; status sent",
    r.body?.received && rec.length === 1 && rec[0].ev.user_data.click_id === "EPIK_06" && rec[0].ev.custom_data.currency === "PKR" &&
    rec[0].ev.custom_data.value === "16499.00" && rec[0].ev.custom_data.content_ids[0] === "9781445853356" && row("shopify-order-2006")?.status === "sent", { r, rec });

  /* 07 denied paid purchase (denial recorded at checkout) */
  await reset();
  await browser({ type: "checkout_completed", client_id: "c07", checkout_token: "tok-2007", order_id: "2007", consent: D });
  await webhook(order(2007)); await sleep(1500);
  check("07", "Marketing denied — paid purchase: 0 requests, skipped (consent_denied), never retried",
    forOrder(await received(), 2007).length === 0 && row("shopify-order-2007")?.status === "skipped" &&
    row("shopify-order-2007")?.last_error === "consent_denied", row("shopify-order-2007"));

  /* 08 purchase without browser context */
  await reset();
  await webhook(order(2008)); await sleep(12000);
  const s08a = row("shopify-order-2008");
  await runOutDeferrals("shopify-order-2008");
  const s08b = row("shopify-order-2008");
  check("08", "Paid purchase without browser context: deferred (bounded), then skipped; 0 requests at every stage",
    s08a?.status === "deferred" && s08b?.status === "skipped" && s08b.last_error === "consent_unverified:no_context" &&
    forOrder(await received(), 2008).length === 0, { s08a, s08b });

  /* 09 purchase with expired context */
  await reset();
  await consentedCheckout("c09", 2009);
  sql(`UPDATE contexts SET consent_at=${nowS() - 31 * DAY} WHERE client_id='c09'`);
  await webhook(order(2009)); await sleep(12000);
  const s09 = row("shopify-order-2009");
  check("09", "Paid purchase with expired consent evidence (31 days): treated as unknown, deferred, 0 requests",
    s09?.status === "deferred" && /consent_expired/.test(s09.last_error) && forOrder(await received(), 2009).length === 0, s09);

  /* 10 purchase with delayed browser context */
  await reset();
  await webhook(order(2010)); await sleep(12000);
  const s10a = row("shopify-order-2010");
  await consentedCheckout("c10", 2010);
  dueNow("shopify-order-2010"); await cron();
  rec = forOrder(await received(), 2010);
  check("10", "Paid purchase with delayed browser context: deferred first, sent once after consented context arrives",
    s10a?.status === "deferred" && rec.length === 1 && row("shopify-order-2010")?.status === "sent", { s10a, rec });

  /* 11 purchase after consent withdrawal (+ stale grant cannot undo it) */
  await reset();
  await consentedCheckout("c11", 2011, { event_source_url: "https://rawayatluxe.com/?epik=EPK11" });
  const tW = nowS();
  r = await browser({ type: "consent_update", client_id: "c11", event_time: tW, consent: D });
  // a delayed, older "permitted" event arriving after the withdrawal must not re-grant
  const late = await browser({ type: "page_visit", client_id: "c11", event_id: "rw-pv-11", event_time: tW - 60, consent: P });
  c = ctxRow("c11");
  await webhook(order(2011)); await sleep(1500);
  check("11", "Paid purchase after withdrawal: skipped, 0 requests; identifying data erased; older delayed grant ignored",
    r.body?.skipped === "consent_denied" && late.body?.skipped === "consent_superseded" && c.marketing_consent === 0 &&
    c.ip === null && c.click_id === null && (await received()).length === 0 && row("shopify-order-2011")?.status === "skipped", { r, late, c });

  /* 12 duplicate webhook */
  await reset();
  await consentedCheckout("c12", 2012);
  const wid = crypto.randomUUID();
  const a = await webhook(order(2012), { webhookId: wid });
  const b = await webhook(order(2012), { webhookId: wid });
  const cc = await webhook(order(2012));
  await sleep(2000);
  check("12", "Duplicate Shopify webhook: same delivery id and redelivery both ignored; exactly 1 accepted purchase",
    a.body?.received && b.body?.duplicate === "delivery" && cc.body?.duplicate === "order" && forOrder(await received(), 2012).length === 1, { a, b, cc });

  /* 13 simultaneous duplicate webhooks */
  await reset();
  await consentedCheckout("c13", 2013);
  const many = await Promise.all([1, 2, 3, 4, 5].map(() => webhook(order(2013))));
  await sleep(2500);
  dueNow("shopify-order-2013"); await cron();     // a racing cron must not resend either
  check("13", "Simultaneous duplicate webhooks (5 concurrent): one claim, exactly 1 Pinterest request",
    many.filter(x => x.body?.received).length === 1 && forOrder(await received(), 2013).length === 1, many.map(x => x.body));

  /* 14 scheduled retry without consent */
  await reset();
  await webhook(order(2014)); await sleep(12000);
  await runOutDeferrals("shopify-order-2014");
  // browser retry row whose browser has no consent evidence
  sql(`INSERT INTO conversions (event_id, event_name, source, status, attempts, next_attempt_at, payload, is_test, client_id, created_at, updated_at)
       VALUES ('rw-pv-14','page_visit','browser','retry',1,0,'{"event_name":"page_visit","event_id":"rw-pv-14","user_data":{},"custom_data":{}}',0,'nobody',${nowS()},${nowS()})`);
  await cron();
  check("14", "Scheduled retries without consent: purchase skipped after bounded deferral; browser retry skipped; 0 requests",
    row("shopify-order-2014")?.status === "skipped" && row("rw-pv-14")?.status === "skipped" && (await received()).length === 0,
    { p: row("shopify-order-2014"), b: row("rw-pv-14") });

  /* 15 scheduled retry after withdrawal */
  await reset();
  await consentedCheckout("c15", 2015);
  await force("500");
  await webhook(order(2015)); await sleep(1500);
  const s15a = row("shopify-order-2015");                       // retry after a 500
  await force("429");
  await browser({ type: "page_visit", client_id: "c15", event_id: "rw-pv-15", consent: P }); await sleep(500);
  const before15 = (await received()).length;                   // 500 purchase + 429 page_visit
  await browser({ type: "consent_update", client_id: "c15", event_time: nowS() + 1, consent: D });
  dueNow("shopify-order-2015"); dueNow("rw-pv-15"); await cron();
  check("15", "Scheduled retries after withdrawal: purchase and browser retries skipped; 0 requests after withdrawal",
    s15a?.status === "retry" && before15 === 2 && (await received()).length === 2 &&
    row("shopify-order-2015")?.status === "skipped" && row("rw-pv-15")?.status === "skipped", { s15a, before15 });

  /* 16 Pinterest 429 */
  await reset();
  await consentedCheckout("c16", 2016);
  await force("429");
  await webhook(order(2016)); await sleep(1500);
  const s16 = row("shopify-order-2016");
  dueNow("shopify-order-2016"); await cron();
  check("16", "Pinterest HTTP 429: retry scheduled, then sent once on retry (2 requests total, 1 accepted)",
    s16?.status === "retry" && row("shopify-order-2016")?.status === "sent" && forOrder(await received(), 2016).length === 2, s16);

  /* 17 Pinterest 500 */
  await reset();
  await consentedCheckout("c17", 2017);
  await force("500");
  await webhook(order(2017)); await sleep(1500);
  const s17 = row("shopify-order-2017");
  dueNow("shopify-order-2017"); await cron();
  check("17", "Pinterest HTTP 500: retry scheduled, then sent on retry", s17?.status === "retry" && row("shopify-order-2017")?.status === "sent", s17);

  /* 18 Pinterest timeout */
  await reset();
  await consentedCheckout("c18", 2018);
  await force("hang");
  await webhook(order(2018)); await sleep(12500);
  const s18 = row("shopify-order-2018");
  dueNow("shopify-order-2018"); await cron();
  check("18", "Pinterest API timeout (10 s): marked retryable 'timeout', then sent on retry",
    s18?.status === "retry" && s18.last_error === "timeout" && row("shopify-order-2018")?.status === "sent", s18);

  /* 19 missing click id */
  await reset();
  await consentedCheckout("c19", 2019);
  await webhook(order(2019)); await sleep(1500);
  rec = forOrder(await received(), 2019);
  check("19", "Missing Pinterest click ID: purchase still sent (permitted), without click_id, with hashed email/phone",
    rec.length === 1 && !rec[0].ev.user_data.click_id &&
    rec[0].ev.user_data.em[0] === crypto.createHash("sha256").update("buyer@example.com").digest("hex") &&
    rec[0].ev.user_data.ph[0] === crypto.createHash("sha256").update("923001234567").digest("hex"), rec);

  /* 20 genuine Pinterest-referred session */
  await reset();
  await browser({ type: "page_viewed", client_id: "c20", event_source_url: "https://rawayatluxe.com/products/olive?epik=dj0yJnU9GENUINE&utm_source=pinterest", referrer: "https://www.pinterest.com/", consent: P });
  await browser({ type: "page_visit", client_id: "c20", event_id: "rw-pv-20", event_source_url: "https://rawayatluxe.com/collections/all", consent: P });
  await browser({ type: "checkout_completed", client_id: "c20", checkout_token: "tok-2020", order_id: "2020", consent: P });
  await webhook(order(2020)); await sleep(1500);
  rec = await received();
  check("20", "Genuine Pinterest-referred session: epik preserved exactly on later page visit and purchase; referred flag set",
    ctxRow("c20")?.pinterest_referred === 1 && rec.find(x => x.ev.event_id === "rw-pv-20")?.ev.user_data.click_id === "dj0yJnU9GENUINE" &&
    forOrder(rec, 2020)[0]?.ev.user_data.click_id === "dj0yJnU9GENUINE", rec.map(x => [x.ev.event_id, x.ev.user_data.click_id]));

  /* 21 browser cookies unavailable */
  await reset();
  r = await browser({ type: "page_visit", event_id: "rw-pv-21", consent: P });                 // no client_id, no click cookie
  await webhook(order(2021)); await sleep(12000);
  check("21", "Cookies unavailable (no client_id): consented page visit still sent; unlinkable purchase deferred, not sent",
    r.status === 200 && (await received()).filter(x => x.ev.event_id === "rw-pv-21").length === 1 &&
    row("shopify-order-2021")?.status === "deferred" && forOrder(await received(), 2021).length === 0, r);

  /* 22 ad blocker */
  await reset();
  await webhook(order(2022)); await sleep(12000);
  await runOutDeferrals("shopify-order-2022");
  check("22", "Ad blocker (no browser events at all): purchase never sent; skipped after bounded deferral",
    forOrder(await received(), 2022).length === 0 && row("shopify-order-2022")?.status === "skipped", row("shopify-order-2022"));

  /* 23 cash-on-delivery paid later */
  await reset();
  await consentedCheckout("c23", 2023);
  sql(`UPDATE contexts SET consent_at=${nowS() - 6 * DAY} WHERE client_id='c23'`);
  await webhook(order(2023, { gateway: "Cash on Delivery (COD)", payment_gateway_names: ["Cash on Delivery (COD)"],
    created_at: new Date(Date.now() - 6 * DAY * 1000).toISOString(), processed_at: new Date(Date.now() - 6 * DAY * 1000).toISOString() }));
  await sleep(1500);
  rec = forOrder(await received(), 2023);
  check("23", "Cash-on-delivery paid 6 days later: consent evidence still valid → sent once, event_time inside 7-day window",
    rec.length === 1 && nowS() - rec[0].ev.event_time <= 7 * DAY && row("shopify-order-2023")?.status === "sent", rec[0]?.ev.event_time);

  /* 24 delayed payment confirmation */
  await reset();
  await consentedCheckout("c24", 2024);
  sql(`UPDATE contexts SET consent_at=${nowS() - 2 * DAY} WHERE client_id='c24'`);
  await webhook(order(2024, { processed_at: new Date(Date.now() - 9 * DAY * 1000).toISOString() })); await sleep(1500);
  rec = forOrder(await received(), 2024);
  check("24", "Delayed payment confirmation: sent once; out-of-window event_time clamped to now",
    rec.length === 1 && Math.abs(rec[0].ev.event_time - nowS()) < 120, rec[0]?.ev.event_time);

  /* 25 guest checkout */
  await reset();
  await consentedCheckout("c25", 2025);
  await webhook(order(2025, { customer: null, email: "guest@example.com" })); await sleep(1500);
  rec = forOrder(await received(), 2025);
  check("25", "Guest checkout (no customer record): sent; external_id from browser only, hashed email",
    rec.length === 1 && rec[0].ev.user_data.external_id.length === 1 && rec[0].ev.user_data.em.length === 1, rec[0]?.ev.user_data);

  /* 26 returning customer */
  await reset();
  await consentedCheckout("c26", 2026);
  await webhook(order(2026)); await sleep(1200);
  await browser({ type: "checkout_completed", client_id: "c26", checkout_token: "tok-2126", order_id: "2126", consent: P });
  await webhook(order(2126)); await sleep(1500);
  rec = await received();
  const h777 = crypto.createHash("sha256").update("customer:777").digest("hex");
  check("26", "Returning customer: each order sent exactly once with stable customer external_id",
    forOrder(rec, 2026).length === 1 && forOrder(rec, 2126).length === 1 && forOrder(rec, 2126)[0].ev.user_data.external_id.includes(h777), rec.length);

  /* 27 conflicting consent records */
  await reset();
  await browser({ type: "checkout_completed", client_id: "c27a", order_id: "2027", consent: P });            // order link → permitted
  await browser({ type: "checkout_started", client_id: "c27b", event_id: "sh-ic-27", checkout_token: "tok-2027", consent: D }); // checkout link → denied
  await webhook(order(2027)); await sleep(1500);
  check("27", "Conflicting consent records for one order (permitted + denied): denial wins, 0 requests",
    forOrder(await received(), 2027).length === 0 && row("shopify-order-2027")?.status === "skipped", row("shopify-order-2027"));

  /* 28 legacy KV context without consent evidence */
  await reset();
  sh(`npx wrangler kv key put "order:2028" '{"client_id":"legacy-kv","click_id":"KV_EPIK","client_ip_address":"198.51.100.1"}' --binding RAWAYAT_CONTEXT --local ${CFG}`);
  await webhook(order(2028)); await sleep(12000);
  const s28a = row("shopify-order-2028");
  await runOutDeferrals("shopify-order-2028");
  check("28", "Legacy KV context without consent evidence: never authorizes — deferred, then skipped; 0 requests",
    s28a?.status === "deferred" && /legacy_kv_no_consent/.test(s28a.last_error) && row("shopify-order-2028")?.status === "skipped" &&
    forOrder(await received(), 2028).length === 0, { s28a, s28b: row("shopify-order-2028") });

  /* 29 existing deferred / pending events created before deployment */
  await reset();
  await cron();
  const s29 = [row(pre.deferred), row(pre.pending)];
  const legacyCtx = ctxRow("legacy-v201");
  check("29", "Pre-deployment deferred + interrupted pending purchases: re-evaluated under new rules (no context → deferred), 0 requests; migrated v2.0.1 context got consent_at",
    s29[0]?.status === "deferred" && s29[1]?.status === "deferred" && (await received()).length === 0 && legacyCtx?.consent_at > 0, { s29, legacyCtx });

  /* 30 invalid signature */
  await reset();
  const bad1 = await webhook(order(2030), { tamper: true });
  const bad2 = await webhook(order(2031), { secret: "wrong-secret" });
  check("30", "Invalid Shopify webhook signature (tampered body / wrong secret): 401, nothing stored, 0 requests",
    bad1.status === 401 && bad2.status === 401 && !row("shopify-order-2030") && !row("shopify-order-2031") && (await received()).length === 0, { bad1, bad2 });

  /* ---- regression / security extras ---- */
  await reset();
  r = await browser({ type: "page_visit", client_id: "x", event_id: "e", consent: P }, "https://evil.example");
  check("R1", "Foreign origin rejected 403", r.status === 403, r);
  r = await browser({ type: "unknown_event", client_id: "x", consent: P });
  check("R2", "Unsupported event type rejected 400", r.status === 400, r);
  await browser({ type: "collection_viewed", client_id: "cR", event_id: "sh-col", collection_title: "Unstitched", product_ids: ["gid://shopify/Product/1", "2"], consent: P });
  await browser({ type: "search_submitted", client_id: "cR", event_id: "sh-s", search_query: "lawn", consent: P });
  await browser({ type: "checkout_started", client_id: "cR", event_id: "sh-ic", checkout_token: "tok-R", order_value: "16499.0", currency: "PKR",
    line_items: [{ product_id: "9781445853356", quantity: 1, price: "16499.0" }], consent: P });
  rec = await received();
  check("R3", "Permitted view_category / search / initiate_checkout still sent (no regression)",
    rec.map(x => x.ev.event_name).join() === "view_category,search,initiate_checkout" && rec[2].ev.custom_data.value === "16499.00", rec.map(x => x.ev.event_name));
  await reset();
  await webhook(order(2040, { test: true })); await sleep(12000);
  r = await browser({ type: "page_visit", client_id: "cT", event_id: "rw-pv-T", test: true, consent: P });
  rec = await received();
  check("R4", "Test Events still isolated: test browser event → ?test=true; test order follows the same consent rules (no context → not sent)",
    rec.at(-1)?.url.includes("test=true") && forOrder(rec, 2040).length === 0 && row("test-shopify-order-2040")?.status === "deferred", rec.map(x => x.url));
  await reset();
  await consentedCheckout("cT2", 2041);
  await webhook(order(2041), { secret: TEST_SECRET, test: true }); await sleep(1500);
  rec = await received();
  check("R5", "Signed synthetic test webhook with consented context → ?test=true only, test- event id",
    rec.some(x => x.url.includes("test=true") && x.ev.event_id === "test-shopify-order-2041") && !rec.some(x => !x.url.includes("test=true")), rec.map(x => x.url));
  r = await webhook(order(2042, { source_name: "shopify_draft_order" }));
  check("R6", "Draft/admin order skipped as non-web", r.body?.skipped === "non_web_source", r);
  await reset(); await force("fail200");
  await consentedCheckout("cR7", 2043);
  await webhook(order(2043)); await sleep(1500);
  check("R7", "HTTP 200 with num_events_processed 0 is not success (failed, not retried)", row("shopify-order-2043")?.status === "failed", row("shopify-order-2043"));
  const logsHavePII = fs.existsSync(".wrangler-test.log") && /buyer@example\.com|03001234567|203\.0\.113\.7/i.test(fs.readFileSync(".wrangler-test.log", "utf8"));
  check("R8", "Worker logs contain no email, phone or IP addresses", !logsHavePII, null);

  const failed = results.filter(x => !x.pass);
  for (const x of results) console.log((x.pass ? "PASS " : "FAIL ") + x.id + "  " + x.name + (x.pass ? "" : "\n      " + x.detail));
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  fs.writeFileSync("test/consent-test-results.json", JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
