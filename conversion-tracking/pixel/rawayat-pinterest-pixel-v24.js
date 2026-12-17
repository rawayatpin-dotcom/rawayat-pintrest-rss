/* Rawayat Pinterest — Shopify Custom Pixel v24
 *
 * Runs only with Marketing + Analytics permission (configured in Customer events → Customer privacy).
 * v23: consent is reported exactly as Shopify provides it (init.customerPrivacy + visitorConsentCollected);
 * a missing signal is sent as "unknown" (null), never assumed to be permission. If marketing is withdrawn
 * on the page, a minimal consent_update (client_id + time only, no URL, click ID or customer data) tells the
 * Worker, which then blocks any later purchase for this browser.
 * v24: this pixel is configured in Shopify as "data collected qualifies as data sale", so an opt-out of data sale
 * (US "Your Privacy Choices") is treated exactly like a marketing withdrawal.
 * Sends browser context and standard events to the Rawayat Cloudflare Worker, which forwards them to the
 * Pinterest Conversions API. PageVisit comes from the theme's 'rawayat:page_visit' custom event so it shares
 * its event_id with the Pinterest Tag (Pinterest deduplicates on event_id). Purchases are NOT sent from here;
 * the Worker sends them from the Shopify orders/paid webhook.
 *
 * Test journeys: open any page with ?rawayat_test=1 — every event in that tab is sent to Pinterest Test Events
 * only (theme sets the rawayat_capi_test session cookie and suppresses the real Tag).
 */
var ENDPOINT = "https://rawayat-pinterest-conversions.rawayatpin.workers.dev/pinterest-browser-context-7f4c2a91b6d8e3";
var FALLBACK_COOKIE = "rawayat_pinterest_click_id";

function flag(v) { return typeof v === "boolean" ? v : null; }   // true | false | null (unknown)
// Marketing is permitted only if Shopify reports marketing allowed AND the visitor has not opted out of data sale.
function effectiveMarketing(cp) {
  if (!cp) return null;
  if (cp.marketingAllowed === false || cp.saleOfDataAllowed === false) return false;
  return flag(cp.marketingAllowed);
}

var consent = { marketing: null, analytics: null, at: Math.floor(Date.now() / 1000) };
var lastClientId = "";
var withdrawalPending = false;

try {
  if (init && init.customerPrivacy) {
    consent.marketing = effectiveMarketing(init.customerPrivacy);
    consent.analytics = flag(init.customerPrivacy.analyticsProcessingAllowed);
  }
  if (typeof api !== "undefined" && api.customerPrivacy && api.customerPrivacy.subscribe) {
    api.customerPrivacy.subscribe("visitorConsentCollected", function (e) {
      var c = e && e.customerPrivacy;
      if (!c) return;
      var before = consent.marketing;
      consent.marketing = effectiveMarketing(c);
      consent.analytics = flag(c.analyticsProcessingAllowed);
      consent.at = Math.floor(Date.now() / 1000);
      if (consent.marketing === false && before !== false) {
        withdrawalPending = true;
        sendConsentUpdate();
      }
    });
  }
} catch (e) { /* leave consent unknown: the Worker treats unknown as "do not send" */ }

/* Withdrawal notice: only the pseudonymous pixel client_id and the decision time. */
function sendConsentUpdate() {
  if (!withdrawalPending || !lastClientId) return;   // retried on the next event once the client_id is known
  withdrawalPending = false;
  try {
    fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ type: "consent_update", client_id: lastClientId, event_time: consent.at, consent: { marketing: false } }) });
  } catch (e) { /* best effort; the Worker also defaults to "do not send" without fresh permission */ }
}

function idOf(v) {
  var m = String(v || "").match(/(\d+)$/);
  return m ? m[1] : String(v || "");
}
function money(v) {
  return v && v.amount !== undefined && v.amount !== null ? v.amount : "";
}
function pageUrl(event) {
  try { return String(event.context.document.location.href); } catch (e) { return "https://rawayatluxe.com/"; }
}
function referrer(event) {
  try { return String(event.context.document.referrer || ""); } catch (e) { return ""; }
}
function eventTime(event) {
  var t = event && event.timestamp ? Math.floor(new Date(event.timestamp).getTime() / 1000) : 0;
  return t > 0 ? t : Math.floor(Date.now() / 1000);
}

async function isTestJourney(event) {
  try {
    if (/[?&]rawayat_test=1(&|$)/.test(event.context.document.location.search || "")) return true;
    return (await browser.cookie.get("rawayat_capi_test")) === "1";
  } catch (e) { return false; }
}

/* Click ID: the landing URL's epik wins, then Pinterest's own _epik cookie (refreshed by the Tag on every
   new click), then our first-party fallback. Values are passed through exactly; never generated. */
async function clickId(event) {
  var id = "";
  try {
    var search = event.context.document.location.search || "";
    var m = search.match(/[?&]epik=([^&]+)/);
    if (m) id = decodeURIComponent(m[1]).trim();
  } catch (e) {}
  if (!id) { try { id = String((await browser.cookie.get("_epik")) || "").trim(); } catch (e) {} }
  if (!id) { try { id = decodeURIComponent(String((await browser.cookie.get(FALLBACK_COOKIE)) || "")).trim(); } catch (e) {} }
  if (id) {
    try {
      await browser.cookie.set(FALLBACK_COOKIE + "=" + encodeURIComponent(id) + "; path=/; max-age=2592000; SameSite=Lax; Secure");
    } catch (e) {}
  }
  return id;
}

function customer() {
  var c = (init && init.data && init.data.customer) || null;
  var a = (c && c.defaultAddress) || {};
  if (!c) return {};
  return {
    email: c.email || "", phone: c.phone || "", first_name: c.firstName || "", last_name: c.lastName || "",
    city: a.city || "", state: a.provinceCode || a.province || "", zip: a.zip || "", country: a.countryCode || a.country || ""
  };
}

async function send(type, event, fields) {
  if (event && event.clientId) lastClientId = String(event.clientId);
  if (consent.marketing === false) {
    // Denied/withdrawn: nothing identifying leaves the browser. A withdrawal notice is sent once; checkout
    // events add only the checkout/order identifiers so the paid-order webhook is skipped, not attributed.
    if (withdrawalPending) sendConsentUpdate();
    if (type === "checkout_started" || type === "checkout_completed") {
      var minimal = { type: type, client_id: lastClientId, event_time: eventTime(event), consent: { marketing: false } };
      if (fields && fields.checkout_token) minimal.checkout_token = fields.checkout_token;
      if (fields && fields.order_id) minimal.order_id = fields.order_id;
      try { await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify(minimal), keepalive: true }); } catch (e) {}
    }
    return;
  }
  if (consent.marketing !== true) return;    // unknown: send nothing
  var payload = {
    type: type,
    client_id: event && event.clientId ? String(event.clientId) : "",
    event_time: eventTime(event),
    event_source_url: pageUrl(event),
    referrer: referrer(event),
    click_id: await clickId(event),
    consent: { marketing: true, analytics: consent.analytics },
    test: await isTestJourney(event)
  };
  for (var k in fields) if (Object.prototype.hasOwnProperty.call(fields, k)) payload[k] = fields[k];
  try {
    await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(payload), keepalive: true });
  } catch (e) {
    console.log("Rawayat pixel send error", type);
  }
}

/* Context only (client_id, click ID, landing URL, referrer) */
analytics.subscribe("page_viewed", function (event) {
  send("page_viewed", event, {});
});

/* PageVisit — shares event_id with the theme's Pinterest Tag */
analytics.subscribe("rawayat:page_visit", function (event) {
  var d = event.customData || {};
  if (!d.event_id) return;
  var f = { event_id: String(d.event_id) };
  if (d.product_id) {
    f.product_id = idOf(d.product_id);
    f.variant_id = idOf(d.variant_id);
    f.product_title = d.product_title || "";
    f.product_type = d.product_type || "";
    f.product_brand = d.product_brand || "";
    f.product_price = d.product_price;
    f.currency = d.currency || "";
    var c = customer();
    for (var k in c) f[k] = c[k];
  }
  send("page_visit", event, f);
});

analytics.subscribe("collection_viewed", function (event) {
  var col = event.data && event.data.collection;
  if (!col) return;
  var ids = (col.productVariants || []).slice(0, 20).map(function (v) { return idOf(v.product && v.product.id); });
  send("collection_viewed", event, { event_id: event.id, collection_title: col.title || "", product_ids: ids });
});

analytics.subscribe("search_submitted", function (event) {
  var q = event.data && event.data.searchResult && event.data.searchResult.query;
  if (!q) return;
  send("search_submitted", event, { event_id: event.id, search_query: String(q).slice(0, 200) });
});

analytics.subscribe("product_added_to_cart", function (event) {
  var line = event.data && event.data.cartLine;
  var m = line && line.merchandise;
  if (!m || !m.product) return;
  var f = {
    event_id: event.id,
    product_id: idOf(m.product.id), variant_id: idOf(m.id),
    product_title: m.product.title || "", product_type: m.product.type || "", product_brand: m.product.vendor || "",
    product_price: money(m.price), currency: (m.price && m.price.currencyCode) || "",
    product_quantity: line.quantity || 1,
    order_value: money(line.cost && line.cost.totalAmount)
  };
  var c = customer();
  for (var k in c) f[k] = c[k];
  send("product_added_to_cart", event, f);
});

analytics.subscribe("checkout_started", function (event) {
  var co = event.data && event.data.checkout;
  if (!co || !co.token) return;
  var lines = (co.lineItems || []).map(function (li) {
    var v = li.variant || {};
    return { product_id: idOf(v.product && v.product.id), variant_id: idOf(v.id), quantity: li.quantity || 1, price: money(v.price) };
  });
  send("checkout_started", event, {
    event_id: event.id, checkout_token: String(co.token), line_items: lines,
    order_value: money(co.subtotalPrice), currency: co.currencyCode || ""
  });
});

/* Context only: links order_id + checkout_token to this browser. The purchase is sent from orders/paid. */
analytics.subscribe("checkout_completed", function (event) {
  var co = event.data && event.data.checkout;
  if (!co) return;
  var orderId = co.order && co.order.id ? String(co.order.id) : "";
  if (!co.token && !orderId) return;
  send("checkout_completed", event, { checkout_token: co.token ? String(co.token) : "", order_id: orderId });
});
