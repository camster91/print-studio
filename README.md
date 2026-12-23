# Layerline Studio

Home-based 3D print studio in Toronto: personalised signs, lithophane light boxes, QR/NFC stands for
local businesses, garage mounts, and custom builds on request.

- **Website:** Astro (static) + one Cloudflare Worker for `/api/*`, deployed to Cloudflare Workers
- **Payments:** Stripe only (Stripe Checkout for the shop, Stripe invoices for approved custom quotes)
- **Motion:** GSAP + ScrollTrigger, Lenis smooth scroll, Swiper carousels
- **Design:** [Figma prototype](https://www.figma.com/design/zgikhuRluw2ekbDlHqkG2H)

## Docs

- [Studio expansion plan](docs/studio-expansion.md) tracks deployed features, payment and P2S verification, and the production backlog.

- `docs/business-plan.md` — products, pricing, production rules, 90-day plan
- `docs/research-2026-11.md` — market, shipping, legal, licensing and production research
- `docs/product-plan-100-month.md` — ten product types that can reach $100/month in sales, mapped to the catalogue, with gaps to test
- `docs/catalog.md` — researched launch catalog, custom-order prices, photo shoot plan
- `docs/design-direction.md` — design system, shop model, Figma screen list

## Pages

| URL | What |
| --- | --- |
| `/` | Home (hero, shop, lithophane slider, how it works, LED rail, business, colours, FAQ, custom CTA) |
| `/shop` | All products with type + category filters (`?type=in-stock`, `?category=gifts`) |
| `/products/<slug>` | Product page: options, photo/logo upload, add to bag |
| `/custom` | 5-step custom build request with uploads and live estimate (saves progress) |
| `/business` | Business products, bulk pricing, free sample form |
| `/about`, `/policies`, `/checkout/success`, 404 | |

## Editing content

- **Products and prices:** `src/data/products.json` (the Worker reads the same file, so prices can't be faked in the browser). Card text: `blurbs` in `src/lib/products.ts`.
- **Photos:** add `"images": ["/products/<slug>/01-hero.jpg", ...]` to a product and put the files in `public/products/<slug>/`. Until then each photo shows a labelled placeholder.
- **Reviews:** `src/data/reviews.json` — real reviews only. The section stays hidden while it's empty.
- **FAQ:** `src/data/faq.ts`. **Shop settings** (email, holiday cutoff, shipping): `src/config/site.ts`.

## Run it

Needs Node 22+ (24 in CI).

```bash
npm install
npm run dev          # site only, http://localhost:4321 (API routes won't work here)
npm test             # pricing + validation tests
npm run dev:worker   # build + run site AND /api/* locally with wrangler (http://localhost:8787)
```

For `dev:worker`, put a Stripe **test** key in `.dev.vars` (git-ignored):

```
STRIPE_SECRET_KEY=sk_test_...
```

Uploads and quote requests are stored in a local R2 simulation while developing.

## Hosting (live)

- **Site:** https://layerline.ca (also www and `layerline.camster915391.workers.dev`) on the `layerline` Worker.
- **Deploys:** Cloudflare Workers Builds watches `main`. Every push runs `npm ci && npm test && npm run build`,
  then `npx wrangler deploy`. GitHub Actions (`check.yml`) also runs tests + build on every push.
- **Uploads + requests:** R2 bucket `layerline-uploads`.
- **Request emails:** Email Routing is on for layerline.ca. `hello@layerline.ca` forwards to cameron@ashbi.ca, and
  every `/api/quote` request is emailed to `NOTIFY_TO` from `requests@layerline.ca`.
- **Stripe:** Paste the live secret key in [studio payment settings](https://layerline.ca/api/admin/payment-settings). Saving it creates the paid-order webhook in Stripe and turns on payments once Stripe Tax is on. Existing Worker secrets are the fallback. Test credentials belong in development or test environments.
- **Photos:** `public/renders/` holds AI preview images. They show a small "Preview image"
  tag. Replace them with real photos in `public/products/<slug>/` and update `images` in `products.json`.

### Launch status

The shop lists 7 products plus custom prints; 12 more are parked. See [first 8 products](docs/launch/first-8.md). Checkout accepts a listed product that is sample-approved or explicitly enabled for made-to-order sale. The rest are quote only. Live payments also require the studio’s live credentials, webhook configuration and tax readiness. The latest verification and remaining work are recorded in the [studio plan](docs/studio-expansion.md).

- `docs/launch/cameron-checklist.md`: exact physical/account decisions.
- `docs/launch/`: pricing/sample/outreach CSVs, eight Etsy drafts, social plan, shipping plan, quote/proof/review emails, SEO steps and market/promo brief. Draft communications require Cameron's approval.
- `output/pdf/layerline-counter-card.pdf`: two-up letter-size draft card, approve prices before distribution.
- `models/`: original parametric CAD + rendered prototype STLs, awaiting physical testing.
- `/admin/`: Cloudflare Access + verified JWT, Cameron only. Request statuses, protected file downloads, monthly sales CSV, actual-cost entry, provisional net and quote calculator. API also validates JWT; workers.dev cannot bypass it.
- `POST /api/stripe-webhook`: raw Stripe signature verification; only paid source=layerline sessions; full R2 print record; test/live logs isolated; retried mail on failure. Save the live signing secret in private payment settings or configure its Worker-secret fallback. Register the two Checkout completion events in test, then in the new live account.
- Webhook is at-least-once: an extremely rare crash after email delivery but before saving its marker can send a duplicate. A persistent session index and conditional email lock keep one order record across month-boundary events, including after checkout drafts expire. Stale locks expire after one day. Reconcile against Stripe; do not auto-print twice.
- Privacy lifecycle: artwork uploads, request-files, requests and unpaid snapshots expire after 90 days. Paid order records have no lifecycle expiry and must be retained at least six years. Never add a whole-bucket expiry.
- Refunds/postage/parts and missing fees are entered in admin for monthly profit; figures remain provisional until reconciled. Custom invoices are reviewed/sent from Stripe, not automatically charged from admin.

### How an order flows

1. Bag lives in the browser (`localStorage`).
2. Checkout posts the bag to `/api/checkout`. The Worker re-prices every line from `products.json`, validates
   options, and creates a Stripe Checkout Session (CAD, Canada shipping or free Toronto pickup, phone number,
   promo codes). Personalisation and uploaded file keys go in the Stripe line description + metadata.
3. The verified paid webhook saves the complete print record and emails the studio. Stripe receipt email must be enabled separately in the selected account. The success page confirms the paid session before clearing the bag.
4. Uploaded photos/logos are in R2 at the keys shown in the order metadata.

### Custom quotes

`/custom` and the business sample form post to `/api/quote`. Each request gets an ID like `LL-0IF9OD` and is saved
to R2 as `requests/<id>/request.json` plus its files (and emailed to you if step 4 is set up). Reply with a price and
proof, then send a Stripe invoice (or take e-Transfer) when they approve.

## Licenses

Fonts: Anton, Inter and JetBrains Mono (SIL Open Font License 1.1), self-hosted. Site code started from the Stride
Astro template (`docs/stride-template-readme.md`).
