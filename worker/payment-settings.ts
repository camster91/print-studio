import type { Env } from './index.ts';

const recordKey = 'private-settings/stripe-v1';
type Credentials = { STRIPE_SECRET_KEY: string; STRIPE_WEBHOOK_SECRET: string };

async function wrappingKey(env: Env) {
  const hex = env.PAYMENT_SETTINGS_KEY;
  if (!hex || !/^[0-9a-f]{64}$/.test(hex)) throw new Error('Payment settings key unavailable');
  const bytes = Uint8Array.from(hex.match(/../g)!, pair => parseInt(pair, 16));
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt','decrypt']);
}

export async function paymentEnv(env: Env): Promise<Env> {
  const stored = await env.UPLOADS?.get(recordKey);
  if (!stored) return env;
  const bytes = new Uint8Array(await stored.arrayBuffer());
  const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv:bytes.slice(0,12)}, await wrappingKey(env), bytes.slice(12));
  const credentials: Credentials = JSON.parse(new TextDecoder().decode(plain));
  return { ...env, ...credentials };
}

const HOOK_URL = 'https://layerline.ca/api/stripe-webhook';
const HOOK_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'];
type Hook = { id: string; url: string; secret?: string };

async function stripeApi<T>(key: string, path: string, method = 'GET', body?: URLSearchParams): Promise<T | null> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, { method, headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body });
  return res.ok ? await res.json() as T : null;
}

/** Stripe only shows a webhook's signing secret when it is created, so make a fresh one. */
async function createOrderAlerts(key: string): Promise<Hook | null> {
  const body = new URLSearchParams({ url: HOOK_URL, description: 'Layerline paid orders' });
  HOOK_EVENTS.forEach((e, i) => body.set(`enabled_events[${i}]`, e));
  const hook = await stripeApi<Hook>(key, 'webhook_endpoints', 'POST', body);
  return hook?.secret ? hook : null;
}

/** Remove older Layerline webhooks. Only ever touches our own address: this Stripe account is shared. */
async function removeOldAlerts(key: string, keepId: string) {
  const list = await stripeApi<{ data: Hook[] }>(key, 'webhook_endpoints?limit=100');
  for (const old of list?.data ?? []) if (old.url === HOOK_URL && old.id !== keepId) await stripeApi(key, `webhook_endpoints/${old.id}`, 'DELETE');
}

async function taxMessage(key: string) {
  const tax = await stripeApi<{ status?: string }>(key, 'tax/settings');
  return tax?.status === 'active'
    ? 'Tax is on. Checkout is ready to take real orders.'
    : 'One step left: turn on Tax in Stripe (Stripe > Tax). Checkout stays closed until then.';
}

function page(message: string, status = 200) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment settings · Layerline</title>
<style>body{font:1rem/1.55 system-ui;color:#20201e;background:#f6f4ef;max-width:38rem;margin:3rem auto;padding:0 1rem}form{background:white;padding:1.5rem;border-radius:1rem}label,input{display:block}input{box-sizing:border-box;width:100%;padding:.7rem;margin:.4rem 0 1rem}button{padding:.7rem 1rem}a{color:inherit}</style>
<main><a href="/admin/">← Studio desk</a><h1>Payment settings</h1><p role="status">${message}</p><form method="post" action="/api/admin/payment-settings" autocomplete="off"><label>Live Stripe secret key<input type="password" required name="key" maxlength="256" placeholder="sk_live_…" autocomplete="new-password"></label><p>Find it in Stripe under Developers &gt; API keys. We set up the paid-order alerts in Stripe for you. Saving turns on real payments.</p><button>Save and turn on payments</button></form></main></html>`, {status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'x-content-type-options':'nosniff'}});
}

export async function paymentSettings(req: Request, env: Env) {
  if (!env.UPLOADS || !env.PAYMENT_SETTINGS_KEY) return page('Secure storage is unavailable.',503);
  if (req.method === 'GET') {
    if (!await env.UPLOADS.head(recordKey)) return page('Payments are off. Paste your live Stripe key to turn them on.');
    return page(`Your Stripe key is saved. ${await taxMessage((await paymentEnv(env)).STRIPE_SECRET_KEY!)}`);
  }
  if (req.method !== 'POST') return page('Method unavailable.',405);
  if (!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return page('Submit the payment settings form.',415);
  const key = String((await req.formData()).get('key') ?? '').trim();
  if (!/^sk_live_[A-Za-z0-9]{12,240}$/.test(key)) return page('That doesn’t look like a live secret key. It starts with sk_live_.',400);
  const wrapping = await wrappingKey(env); // fail before touching Stripe if we could not store the result
  const account = await stripeApi<{charges_enabled?:boolean}>(key, 'account');
  if (!account?.charges_enabled) return page('Stripe could not confirm that this account can accept charges. Check the key and account activation.',400);
  const hook = await createOrderAlerts(key);
  if (!hook) return page('Stripe would not set up the paid-order alerts, so nothing was saved. Please try again.',502);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify({STRIPE_SECRET_KEY:key,STRIPE_WEBHOOK_SECRET:hook.secret}));
  const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv}, wrapping, plain);
  const bytes = new Uint8Array(12+cipher.byteLength);
  bytes.set(iv); bytes.set(new Uint8Array(cipher),12);
  await env.UPLOADS.put(recordKey,bytes);
  await removeOldAlerts(key, hook.id);
  return new Response(null,{status:303,headers:{location:'/api/admin/payment-settings','cache-control':'no-store'}});
}
