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
