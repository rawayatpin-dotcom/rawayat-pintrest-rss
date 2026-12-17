// Pixel behaviour tests in a simulated Shopify custom-pixel environment (init, analytics, api.customerPrivacy, browser).
import fs from "node:fs";
const file = process.argv[2];
const code = fs.readFileSync(file, "utf8");
const results = [];
const check = (n, c, d) => results.push({ n, pass: !!c, d: c ? "" : String(JSON.stringify(d)).slice(0, 300) });
async function run(initCP, steps) {
  const handlers = {}; let consentCb = null; const sent = [];
  const init = Object.assign({ data: { customer: { email: "buyer@example.com", firstName: "A" } } }, initCP === undefined ? {} : { customerPrivacy: initCP });
  const analytics = { subscribe: (n, f) => { handlers[n] = f; } };
  const api = { customerPrivacy: { subscribe: (n, f) => { consentCb = f; } } };
  const browser = { cookie: { get: async k => (k === "_epik" ? "EPIK1" : ""), set: async () => {} } };
  const fetch = async (u, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
  new Function("init", "analytics", "api", "browser", "fetch", "console", code)(init, analytics, api, browser, fetch, { log() {} });
  const ev = (extra = {}) => Object.assign({ clientId: "cid-1", timestamp: new Date().toISOString(),
    context: { document: { location: { href: "https://rawayatluxe.com/products/x?epik=EPIK1", search: "?epik=EPIK1" }, referrer: "https://pinterest.com/" } } }, extra);
  for (const s of steps) {
    if (s.consent) consentCb && consentCb({ customerPrivacy: s.consent });
    else if (s.name === "checkout_completed") await handlers.checkout_completed?.(ev({ data: { checkout: { token: "tok-1", order: { id: "gid://shopify/OrderIdentity/55" } } } }));
    else if (s.name === "product_added_to_cart") await handlers.product_added_to_cart?.(ev({ data: { cartLine: { quantity: 1, merchandise: { id: "gid://shopify/ProductVariant/2", price: { amount: 10, currencyCode: "PKR" }, product: { id: "gid://shopify/Product/1", title: "T" } }, cost: { totalAmount: { amount: 10 } } } } }));
    else await handlers[s.name]?.(ev());
    await new Promise(r => setTimeout(r, 5));
  }
  return sent;
}
const ALLOW = { marketingAllowed: true, analyticsProcessingAllowed: true, saleOfDataAllowed: true };
let s = await run(ALLOW, [{ name: "page_viewed" }, { name: "product_added_to_cart" }]);
check("P1 permitted: events sent with explicit marketing:true", s.length === 2 && s.every(x => x.consent.marketing === true), s.map(x => x.type));
s = await run(undefined, [{ name: "page_viewed" }, { name: "product_added_to_cart" }]);
check("P2 consent signal missing: nothing sent", s.length === 0, s);
s = await run({ marketingAllowed: false, analyticsProcessingAllowed: true, saleOfDataAllowed: true }, [{ name: "page_viewed" }, { name: "product_added_to_cart" }]);
check("P3 denied at load: nothing identifying sent", s.length === 0, s);
s = await run(ALLOW, [{ name: "page_viewed" }, { consent: { marketingAllowed: false, analyticsProcessingAllowed: false, saleOfDataAllowed: false } }, { name: "product_added_to_cart" }, { name: "checkout_completed" }]);
const cu = s.find(x => x.type === "consent_update"), cc = s.find(x => x.type === "checkout_completed");
check("P4 withdrawal: one consent_update with only client_id/time/consent", cu && Object.keys(cu).sort().join() === "client_id,consent,event_time,type" && cu.consent.marketing === false && cu.client_id === "cid-1", cu);
check("P5 after withdrawal: no add_to_cart sent", !s.some(x => x.type === "product_added_to_cart"), s.map(x => x.type));
check("P6 after withdrawal: checkout_completed carries only ids + denial (no URL, click ID, customer data)", cc && cc.consent.marketing === false && !cc.click_id && !cc.event_source_url && !cc.email && cc.checkout_token === "tok-1", cc);
s = await run(ALLOW, [{ name: "page_viewed" }, { consent: { marketingAllowed: true, analyticsProcessingAllowed: true, saleOfDataAllowed: false } }, { name: "product_added_to_cart" }]);
const isV24 = /v24/.test(code.slice(0, 60));
check("P7 data-sale opt-out treated as withdrawal" + (isV24 ? "" : " (expected to fail before v24)"),
  s.some(x => x.type === "consent_update") && !s.some(x => x.type === "product_added_to_cart"), s.map(x => x.type));
s = await run({ marketingAllowed: true, analyticsProcessingAllowed: true, saleOfDataAllowed: false }, [{ name: "page_viewed" }]);
check("P8 data-sale opted out at load: nothing sent" + (isV24 ? "" : " (expected to fail before v24)"), s.length === 0, s);
for (const r of results) console.log((r.pass ? "PASS " : "FAIL ") + r.n + (r.pass ? "" : "  " + r.d));
console.log(`${results.filter(r => r.pass).length}/${results.length} passed — ${file.split("/").pop()}`);
