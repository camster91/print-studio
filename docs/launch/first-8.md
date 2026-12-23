# First 8 products (Dec 23, 2026)

The shop shows 7 products plus custom prints. The other 12 are parked: their old links open a quote request with the design filled in. To bring one back, set `"listed": true` in `src/data/products.json`, add its copy to `src/data/product-copy.ts` and remove its two lines in `public/_redirects`.

A product gets a buy button when it is listed and either `acceptMadeToOrder` or `productionReady` is true. Everything else shows "Ask for a quote".

| # | Product | Price (CAD) | Buy button now? | Design file, and may we sell it? | Before it can sell |
| --- | --- | --- | --- | --- | --- |
| 1 | QR Review Stand | $25, 3+ $20, 10+ $17 | Yes | Ours: `models/qr-stand.scad` | Test print, scan on two phones |
| 2 | Desk Nameplate | $29, 10+ $22 | Yes | Ours: `models/nameplate.scad` | Test print. "Flat with stand" style still needs a file |
| 3 | Wall Name Sign | $39 | Yes | Ours: `models/name-sign.scad` | Test print. Use fonts that allow commercial use |
| 4 | Lithophane Photo Box | $45 / $55 / $69 | Quote only | Frame is ours: `models/lithophane-frame.scad`, one panel so far | Four-panel version, CSA/cUL marked USB light |
| 5 | Pet Memorial Light | $45 | Quote only | No file yet | Draw our own, same light as 4 |
| 6 | LED Name Sign | $55 / $79 | Quote only | Lettering is ours, no light housing yet | Light, housing, two-piece join for 45 cm |
| 7 | Battery Mounts | $8 / $28 / $49 | Quote only | No file yet | Measure real batteries and draw our own |
| 8 | Custom print | $25 minimum | Quote form | Customer confirms they own the file or photo | Nothing |

Don't sell prints of downloaded models under MakerWorld's Standard Digital File License. Battery brand names only say what the mount fits. No brand logos and no known characters.

## Print and photograph

Nothing here has a real photo yet. All product pictures are AI previews and stay labelled "Preview image" until replaced.

1. QR stand, rectangle, black and white
2. Desk nameplate, wedge, two colours
3. Wall name sign, one colour, block letters
4. One 100 mm lithophane panel, held up to a window

For each: one clean photo from the front, one close-up, one in use, one next to a hand or ruler. Put them in `public/products/<slug>/` and log hours and grams in `sample-log.csv`.

## Price to settle

The business page says 3 to 9 nameplates are $25 each. Checkout charges $29 each until 10. No price was changed here.
