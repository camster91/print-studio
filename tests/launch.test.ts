import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canOrder } from '../src/lib/orderable.ts';
import { productCopy } from '../src/data/product-copy.ts';
import { paymentEnv, paymentSettings } from '../worker/payment-settings.ts';

const products = JSON.parse(readFileSync(new URL('../src/data/products.json', import.meta.url), 'utf8')).products;
const listed = products.filter((p: any) => p.listed).map((p: any) => p.slug).sort();

test('the shop lists the seven launch designs, each with page copy, and parked ones redirect to a quote', () => {
  assert.deepEqual(listed, Object.keys(productCopy).sort());
  assert.equal(listed.length, 7);
  const redirects = readFileSync(new URL('../public/_redirects', import.meta.url), 'utf8');
  for (const p of products) assert.equal(redirects.includes(`\n/products/${p.slug} /custom/?product=${p.slug} 302`), !p.listed, p.slug);
});

test('lights and battery mounts stay quote only until a sample passes, and parked designs cannot be bought', () => {
  assert.deepEqual(products.filter(canOrder).map((p: any) => p.slug).sort(), ['desk-nameplate', 'qr-review-stand', 'wall-name-sign']);
  assert.equal(canOrder({ listed: false, productionReady: true, type: 'made-to-order' } as never), false);
  assert.equal(canOrder({ listed: true, productionReady: true, type: 'made-to-order' } as never), true);
});

function fixture() {
  const store = new Map<string, Uint8Array>();
  const UPLOADS = {
    async get(k: string) { const v = store.get(k); return v ? { async arrayBuffer() { return v.slice().buffer; } } : null; },
    async head(k: string) { return store.has(k) ? {} : null; },
    async put(k: string, v: Uint8Array) { store.set(k, v); },
  };
  const post = (key: string) => new Request('https://layerline.ca/api/admin/payment-settings', { method: 'POST', body: new URLSearchParams({ key }) });
  return { store, post, env: { UPLOADS, PAYMENT_SETTINGS_KEY: 'ab'.repeat(32) } as never };
}
const liveShapedKey = 'sk_live_' + 'fixtureonly'.repeat(2);

test('one Stripe key sets up order alerts, stores both secrets, and leaves other webhooks alone', async () => {
  const { store, post, env } = fixture();
  const calls: string[] = [];
  const old = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace('https://api.stripe.com/v1/', ''); const method = init.method ?? 'GET';
    calls.push(`${method} ${path}`);
    if (path === 'account') return Response.json({ charges_enabled: true });
    if (path === 'webhook_endpoints' && method === 'POST') {
      const body = init.body as URLSearchParams;
      assert.equal(body.get('url'), 'https://layerline.ca/api/stripe-webhook');
      assert.equal(body.get('enabled_events[1]'), 'checkout.session.async_payment_succeeded');
      return Response.json({ id: 'we_new', url: body.get('url'), secret: 'whsec_fixture' });
    }
    if (path.startsWith('webhook_endpoints?')) return Response.json({ data: [{ id: 'we_new', url: 'https://layerline.ca/api/stripe-webhook' }, { id: 'we_old', url: 'https://layerline.ca/api/stripe-webhook' }, { id: 'we_client', url: 'https://example.test/hook' }] });
    if (path === 'tax/settings') return Response.json({ status: 'pending' });
    return Response.json({});
  }) as never;
  try {
    assert.equal((await paymentSettings(post(liveShapedKey), env)).status, 303);
    assert.deepEqual(calls.filter((c) => c.startsWith('DELETE')), ['DELETE webhook_endpoints/we_old']);
    const saved = await paymentEnv(env);
    assert.equal(saved.STRIPE_SECRET_KEY, liveShapedKey);
    assert.equal(saved.STRIPE_WEBHOOK_SECRET, 'whsec_fixture');
    assert.ok(![...store.values()].some((v) => new TextDecoder().decode(v).includes('sk_live_')));
    const html = await (await paymentSettings(new Request('https://layerline.ca/api/admin/payment-settings'), env)).text();
    assert.match(html, /turn on Tax in Stripe/);
    assert.ok(!html.includes(liveShapedKey));
  } finally { globalThis.fetch = old; }
});

test('a wrong key or a failed alert setup saves nothing', async () => {
  const { store, post, env } = fixture();
  const old = globalThis.fetch;
  globalThis.fetch = (async (url: string) => String(url).endsWith('/account') ? Response.json({ charges_enabled: true }) : new Response('{}', { status: 400 })) as never;
  try {
    assert.equal((await paymentSettings(post('sk_test_fixtureonlyfixture'), env)).status, 400);
    assert.equal((await paymentSettings(post(liveShapedKey), env)).status, 502);
    assert.equal(store.size, 0);
  } finally { globalThis.fetch = old; }
});
