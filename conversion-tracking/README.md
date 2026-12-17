# Rawayat Luxe — Pinterest conversion tracking (v2)

Shopify Custom Pixel + theme Pinterest Tag → Cloudflare Worker (D1) → Pinterest Conversions API.

| Path | What it is |
|---|---|
| `src/worker.js` | Cloudflare Worker `rawayat-pinterest-conversions` (deployed as a minified bundle of this file) |
| `schema.sql` | D1 schema (`rawayat-conversions`) |
| `pixel/rawayat-pinterest-pixel-v22.js` | Shopify Custom Pixel "Rawayat Pinterest Checkout" (paste into Customer events) |
| `theme/pinterest-tag.liquid` | Theme snippet `snippets/pinterest-tag.liquid` (consent-gated Tag; PageVisit shares event_id with CAPI) |
| `test/` | Local scenario tests: `npx wrangler dev` + `node test/mock-pinterest.mjs` + `node test/run-tests.mjs` (35 scenarios) |

No secrets, tokens, webhook paths or customer data are stored in this folder. Routing paths and credentials are Worker secrets.
See the audit report for architecture, event mapping, rollback and monitoring.

## Event mapping
| Shopify / theme | Pinterest event | Sent by | Dedup |
|---|---|---|---|
| theme `rawayat:page_visit` | `page_visit` | Tag (browser) + CAPI | shared `event_id` (rw-pv-…) |
| `collection_viewed` | `view_category` | CAPI | Shopify event id |
| `search_submitted` | `search` | CAPI | Shopify event id |
| `product_added_to_cart` | `add_to_cart` | CAPI | Shopify event id |
| `checkout_started` | `initiate_checkout` | CAPI | Shopify event id |
| `orders/paid` webhook (storefront orders only) | `checkout` | CAPI | `shopify-order-<id>` + D1 exactly-once |

Test journeys: add `?rawayat_test=1` to any storefront URL — events go to Pinterest Test Events only and the Tag is suppressed.

## v2.0.2 — consent correction (2026-12-17)

Consent states: **permitted**, **denied**, **unknown**, **withdrawn** (a later denial).

- Unknown is never permission. Browser events with unknown consent are neither stored nor sent.
- Purchases without permitted evidence are deferred on a bounded schedule (5 min → 12 h, 6 steps, ~22 h total) and then skipped as `consent_unverified:<reason>`.
- A denial always wins over an older or equal-time grant. A denial stores only `client_id` + time (click ID, IP, user agent and URL are cleared).
- Consent is re-checked immediately before every send, including scheduled retries.
- Legacy KV records never authorise a send. Consent evidence older than 30 days counts as unknown.
- No region is hardcoded: the pixel uses Shopify's `customerPrivacy` signals. Pixel v24 treats a data-sale opt-out exactly like a marketing withdrawal and sends a minimal `consent_update`.
- Pinterest calls time out after 10 s, and the timeout is retryable.

Files: `src/worker.js` (2.0.2), `migrations/0002_consent_v2_0_2.sql` (additive), `pixel/rawayat-pinterest-pixel-v24.js`.

Tests (isolated local D1/KV, mock Pinterest, synthetic data):
`test/run.sh` runs 30 scenarios plus regressions R1–R8: 38/38 pass on v2.0.2 and 24/38 on v2.0.1.
`node test/pixel-sim.mjs pixel/<file>`: 8/8 pass on v24 and 3/8 on v22.

Rollback: redeploy Worker version `3b0e46d5-5d1a-498d-83af-356fe0f29de1` (compatible with the migrated schema), then paste pixel v22.
