// End-to-end scenario tests against the local Worker (wrangler dev) + mock Pinterest API.
import crypto from "node:crypto";
import { execSync } from "node:child_process";

const W = "http://127.0.0.1:8787";
const M = "http://127.0.0.1:8790";
const ORIGIN = "https://rawayatluxe.com";
const SECRET = "local-shopify-secret";
const TEST_SECRET = "local-test-secret";
const results = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function check(name, cond, detail) {
  results.push({ name, pass: !!cond, detail: cond ? "" : JSON.stringify(detail).slice(0, 400) });
}
async function reset() { await fetch(M + "/__reset"); }
async function received() { return (await fetch(M + "/__received")).json(); }
async function force(s) { await fetch(M + "/__force/" + s); }
function sql(q) {
  const out = execSync(`npx wrangler d1 execute rawayat-conversions-local --local --config wrangler.local.toml --json --command ${JSON.stringify(q)}`,
    { env: { ...process.env, WRANGLER_SEND_METRICS: "false" }, stdio: ["ignore", "pipe", "ignore"] }).toString();
  return JSON.parse(out)[0].results;
}
async function browser(body, origin = ORIGIN) {
  const r = await fetch(W + "/ctx-local", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin,
    "User-Agent": "Mozilla/5.0 test", "CF-Connecting-IP": "203.0.113.7" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}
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
  subtotal_price: "16499.00", current_subtotal_price: "16499.00", total_price: "46499.00", source_name: "web", test: false,
  financial_status: "paid", processed_at: new Date().toISOString(), customer: { id: 777, first_name: "Ayesha", last_name: "Khan" },
  shipping_address: { first_name: "Ayesha", last_name: "Khan", city: "Lahore", province_code: "PB", zip: "54000", country_code: "PK" },
  line_items: [{ product_id: 9781445853356, variant_id: 48797390995628, title: "Olive Mehr", quantity: 1, price: "16499.00" }]
}, extra);
const cron = async () => { await fetch(W + "/__scheduled?cron=*/10+*+*+*+*"); await sleep(1500); };

(async () => {
  // 1/2. page visit (theme shared event_id) on a product page, with click id from landing URL
  await reset();
  let r = await browser({ type: "page_viewed", client_id: "c1", event_source_url: "https://rawayatluxe.com/products/olive?epik=EPIK_ABC", consent: { marketing: true } });
  check("01 page_viewed stores context only (no Pinterest call)", r.status === 200 && (await received()).length === 0, r);
  r = await browser({ type: "page_visit", client_id: "c1", event_id: "rw-pv-1", event_source_url: "https://rawayatluxe.com/products/olive",
    product_id: "gid://shopify/Product/9781445853356", product_price: "16499", currency: "PKR", consent: { marketing: true } });
  let rec = await received();
  check("02 product page_visit sent with Tag-shared event_id + catalog product ID + persisted click_id",
    r.status === 200 && rec.length === 1 && rec[0].ev.event_name === "page_visit" && rec[0].ev.event_id === "rw-pv-1" &&
    rec[0].ev.custom_data.content_ids[0] === "9781445853356" && rec[0].ev.user_data.click_id === "EPIK_ABC", rec);

  // 3. collection, 4. search
  await reset();
  r = await browser({ type: "collection_viewed", client_id: "c1", event_id: "e-col", collection_title: "Unstitched", product_ids: ["gid://shopify/Product/1", "2"] });
  r = await browser({ type: "search_submitted", client_id: "c1", event_id: "e-s", search_query: "lawn" });
  rec = await received();
  check("03 collection_viewed → view_category", rec[0] && rec[0].ev.event_name === "view_category" && rec[0].ev.custom_data.content_ids.join() === "1,2", rec);
  check("04 search_submitted → search with search_string", rec[1] && rec[1].ev.event_name === "search" && rec[1].ev.custom_data.search_string === "lawn", rec);

  // 5. add to cart  15. PKR
  await reset();
  r = await browser({ type: "product_added_to_cart", client_id: "c1", event_id: "e-atc", product_id: "gid://shopify/Product/9781445853356",
    variant_id: "gid://shopify/ProductVariant/48797390995628", product_price: "16499.0", product_quantity: 2, order_value: "32998.0", currency: "PKR" });
  rec = await received();
  check("05 add_to_cart value/qty/currency PKR, content_id = product ID",
    rec[0] && rec[0].ev.event_name === "add_to_cart" && rec[0].ev.custom_data.value === "32998.00" && rec[0].ev.custom_data.currency === "PKR" &&
    rec[0].ev.custom_data.num_items === 2 && rec[0].ev.custom_data.content_ids[0] === "9781445853356", rec);

  // 6. checkout initiation (links checkout token)
  await reset();
  r = await browser({ type: "checkout_started", client_id: "c1", event_id: "e-ic", checkout_token: "tok-1001", order_value: "16499.0", currency: "PKR",
    line_items: [{ product_id: "9781445853356", quantity: 1, price: "16499.0" }] });
  rec = await received();
  check("06 checkout_started → initiate_checkout", rec[0] && rec[0].ev.event_name === "initiate_checkout" && rec[0].ev.custom_data.value === "16499.00", rec);

  // 7. checkout completion (context only)
  await reset();
  r = await browser({ type: "checkout_completed", client_id: "c1", checkout_token: "tok-1001", order_id: "gid://shopify/OrderIdentity/1001" });
  check("07 checkout_completed stores order link, sends nothing", r.status === 200 && (await received()).length === 0 &&
    sql("SELECT client_id FROM links WHERE link_key='order:1001'")[0]?.client_id === "c1", r);

  // 8/9/10/13/14/15 paid-order webhook → context retrieval → Pinterest checkout
  await reset();
  r = await webhook(order(1001));
  await sleep(1200);
  rec = await received();
  const ev = rec[0] && rec[0].ev;
  check("08 orders/paid accepted (HMAC on raw body)", r.status === 200 && r.body.received, r);
  check("09 context retrieved via order link (click_id, IP, UA attached)", ev && ev.user_data.click_id === "EPIK_ABC" &&
    ev.user_data.client_ip_address === "203.0.113.7" && ev.user_data.client_user_agent === "Mozilla/5.0 test", ev);
  check("10 Pinterest acceptance recorded as sent", sql("SELECT status FROM conversions WHERE event_id='shopify-order-1001'")[0]?.status === "sent", sql("SELECT * FROM conversions"));
  check("14 purchase content_ids match catalog g:id", ev && ev.custom_data.content_ids[0] === "9781445853356", ev);
  check("15 PKR, pre-tax pre-shipping value, normalized+hashed email/phone",
    ev && ev.custom_data.currency === "PKR" && ev.custom_data.value === "16499.00" &&
    ev.user_data.em[0] === crypto.createHash("sha256").update("buyer@example.com").digest("hex") &&
    ev.user_data.ph[0] === crypto.createHash("sha256").update("923001234567").digest("hex") && !("opt_out" in ev), ev);
  check("12 server event_id is deterministic shopify-order-<id>", ev && ev.event_id === "shopify-order-1001", ev);

  // 16. duplicate webhook delivery (same webhook id) and redelivery with new id
  await reset();
  const wid = crypto.randomUUID();
  const a = await webhook(order(1002), { webhookId: wid });
  const b = await webhook(order(1002), { webhookId: wid });
  const c = await webhook(order(1002));
  const [d1, d2] = await Promise.all([webhook(order(1003)), webhook(order(1003))]);
  await sleep(9000);
  rec = await received();
  check("16a same X-Shopify-Webhook-Id ignored", b.body && b.body.duplicate === "delivery", b);
  check("16b new delivery of same order ignored (order-level exactly-once)", c.body && c.body.duplicate === "order", c);
  check("16c concurrent deliveries → exactly one claim", [d1, d2].filter(x => x.body && x.body.received).length === 1, [d1, d2]);

  // 17. out-of-order: webhook arrives before checkout_completed (inline wait finds it)
  await reset();
  const p = webhook(order(1004));
  await sleep(800);
  await browser({ type: "checkout_completed", client_id: "c1", checkout_token: "tok-1004", order_id: "1004" });
  await p; await sleep(6000);
  rec = await received();
  check("17a out-of-order context found within inline wait", rec.find(x => x.ev.event_id === "shopify-order-1004")?.ev.user_data.click_id === "EPIK_ABC", rec);

  // 17b/18 no context at all → deferred → cron sends without click_id (missing click scenario)
  await reset();
  await webhook(order(1005, { checkout_token: "tok-none" }));
  await sleep(12000);
  const deferred = sql("SELECT status FROM conversions WHERE event_id='shopify-order-1005'")[0]?.status;
  sql("UPDATE conversions SET next_attempt_at=0 WHERE event_id='shopify-order-1005'");
  await cron();
  rec = await received();
  const e5 = rec.find(x => x.ev.event_id === "shopify-order-1005");
  check("17b no context → deferred, not dropped", deferred === "deferred", deferred);
  check("18 missing click_id: sent later without click_id, with hashed PII", e5 && !e5.ev.user_data.click_id && e5.ev.user_data.em, rec);

  // 19. consent denied: browser event not stored/sent; purchase for a denied client skipped
  await reset();
  r = await browser({ type: "page_visit", client_id: "c9", event_id: "rw-pv-9", consent: { marketing: false } });
  check("19a consent denied → nothing sent or stored", r.body.skipped === "consent" && (await received()).length === 0 &&
    sql("SELECT COUNT(*) n FROM contexts WHERE client_id='c9'")[0].n === 0, r);
  await browser({ type: "checkout_completed", client_id: "c8", checkout_token: "tok-1006", order_id: "1006", consent: { marketing: true } });
  sql("UPDATE contexts SET marketing_consent=0 WHERE client_id='c8'");
  await webhook(order(1006)); await sleep(1200);
  check("19b purchase of consent-denied browser is skipped", (await received()).length === 0 &&
    sql("SELECT status FROM conversions WHERE event_id='shopify-order-1006'")[0]?.status === "skipped", null);
  r = await browser({ type: "page_visit", client_id: "c7", event_id: "rw-pv-7", consent: { marketing: true } });
  check("19c consent granted → sent", r.status === 200 && (await received()).length === 1, r);

  // 20. API failures: 500 → retry → success; 400 → permanent failure; 200 with processed 0 → not success
  await reset();
  await browser({ type: "checkout_completed", client_id: "c1", checkout_token: "tok-1007", order_id: "1007" });
  await force("500");
  await webhook(order(1007)); await sleep(1500);
  const s1 = sql("SELECT status, attempts FROM conversions WHERE event_id='shopify-order-1007'")[0];
  sql("UPDATE conversions SET next_attempt_at=0 WHERE event_id='shopify-order-1007'");
  await cron();
  const s2 = sql("SELECT status FROM conversions WHERE event_id='shopify-order-1007'")[0];
  check("20a 500 → retry scheduled → succeeds on retry", s1?.status === "retry" && s2?.status === "sent", { s1, s2 });
  await browser({ type: "checkout_completed", client_id: "c1", checkout_token: "tok-1008", order_id: "1008" });
  await force("400");
  await webhook(order(1008)); await sleep(1500);
  check("20b 400 → permanent failure, no retry", sql("SELECT status FROM conversions WHERE event_id='shopify-order-1008'")[0]?.status === "failed", null);
  await browser({ type: "checkout_completed", client_id: "c1", checkout_token: "tok-1009", order_id: "1009" });
  await force("fail200");
  await webhook(order(1009)); await sleep(1500);
  check("20c HTTP 200 with num_events_processed 0 is NOT treated as success",
    sql("SELECT status FROM conversions WHERE event_id='shopify-order-1009'")[0]?.status === "failed", null);
  await reset(); await force("429");
  r = await browser({ type: "page_visit", client_id: "c1", event_id: "rw-pv-429" }); await sleep(500);
  sql("UPDATE conversions SET next_attempt_at=0 WHERE event_id='rw-pv-429'");
  await cron();
  check("20d browser event 429 → queued → retried and sent", r.body.queued === true &&
    sql("SELECT status FROM conversions WHERE event_id='rw-pv-429'")[0]?.status === "sent", r);

  // Security
  r = await webhook(order(1010), { tamper: true });
  check("S1 tampered body rejected 401", r.status === 401, r);
  r = await webhook(order(1011), { secret: "wrong" });
  check("S2 wrong secret rejected 401", r.status === 401, r);
  r = await browser({ type: "page_visit", client_id: "x", event_id: "e" }, "https://evil.example");
  check("S3 foreign origin rejected 403", r.status === 403, r);
  r = await browser({ type: "unknown_event", client_id: "x" });
  check("S4 unsupported event type rejected", r.status === 400, r);

  // Test isolation: Shopify test order + signed test webhook → ?test=true, test- prefix
  await reset();
  await webhook(order(1012, { test: true }));
  await webhook(order(1013), { secret: TEST_SECRET, test: true }); await sleep(12000);
  sql("UPDATE conversions SET next_attempt_at=0 WHERE event_id LIKE 'test-%'");
  await cron();
  rec = await received();
  check("T1 Shopify test order → Pinterest ?test=true with test- event_id",
    rec.some(x => x.url.includes("test=true") && x.ev.event_id === "test-shopify-order-1012"), rec.map(x => [x.url, x.ev.event_id]));
  check("T2 signed synthetic webhook → ?test=true only", rec.some(x => x.url.includes("test=true") && x.ev.event_id === "test-shopify-order-1013"), rec.map(x => x.url));
  r = await webhook(order(1014, { source_name: "shopify_draft_order" }));
  check("T3 draft/admin order skipped", r.body && r.body.skipped === "non_web_source", r);
  r = await browser({ type: "page_visit", client_id: "c1", event_id: "rw-pv-t", test: true });
  rec = await received();
  check("T4 browser test journey → ?test=true", rec.at(-1).url.includes("test=true"), rec.at(-1));

  // Delayed COD: order processed 9 days ago → event_time clamped to now (inside ingestion window)
  await reset();
  await browser({ type: "checkout_completed", client_id: "c1", checkout_token: "tok-1015", order_id: "1015" });
  await webhook(order(1015, { processed_at: new Date(Date.now() - 9 * 86400e3).toISOString() })); await sleep(1500);
  rec = await received();
  check("C1 delayed (COD) payment → event_time within 7-day window",
    rec[0] && Math.abs(rec[0].ev.event_time - Date.now() / 1000) < 120, rec[0] && rec[0].ev.event_time);

  const failed = results.filter(r => !r.pass);
  for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.name + (r.pass ? "" : "  " + r.detail));
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})();
