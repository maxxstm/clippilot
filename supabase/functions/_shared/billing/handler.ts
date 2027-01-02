import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../http.ts';
import { getAppSecret } from '../secrets.ts';
import { appOrigins, safeReturnUrl } from '../social/state.ts';
import {
  COIN_PRICES,
  offerFor,
  planFromLookupKey,
  TAX_CODE,
  trialFeeFor,
  TRIALS,
  type CoinPack,
  type Item,
  type Offer,
} from './catalog.ts';
import { StripeClient, StripeError, verifySignature, type FetchLike, type Params } from './stripe.ts';

/** 14 Tage; der Tag des Kaufs zählt nicht mit, der letzte zählt ganz (§ 355 BGB) */
const WITHDRAW_MS = 15 * 24 * 60 * 60 * 1000;
/** Ohne Anmeldung nimmt der Server nur begrenzt viele Erklärungen an */
const NOTICES_PER_HOUR = 50;
const NOTICES_PER_EMAIL = 5;
const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'charge.refunded',
  'invoice.paid',
];
/** Die letzte Rechnung mitladen: Erst wenn sie bezahlt ist, gibt es Münzen (D-145) */
const WITH_INVOICE = { expand: ['latest_invoice'] };

const coinPacks = Object.keys(COIN_PRICES).map(Number) as CoinPack[];
const itemSchema = z.union([
  z.object({ plan: z.enum(['creator', 'autopilot']), billing: z.enum(['monthly', 'yearly']) }),
  z.object({ coins: z.union(coinPacks.map((n) => z.literal(n))) }),
]);
const returnTo = z.string().max(500);
const reason = z.string().trim().min(1).max(1000).optional();
const person = { name: z.string().trim().min(1).max(120), email: z.email().max(254) };
const bodySchema = z.discriminatedUnion('action', [
  // consent: sofortiger Beginn gewünscht, Folgen für den Widerruf verstanden. Nur bei Münzen nötig,
  // beim Abo erstattet der Widerruf immer den ganzen Betrag.
  z
    .object({ action: z.literal('checkout'), item: itemSchema, consent: z.literal(true).optional(), returnTo })
    .refine((b) => 'plan' in b.item || b.consent),
  z.object({ action: z.literal('portal'), change: z.boolean().default(false), returnTo }),
  // Ohne Anmeldung: Braucht man schon ein Abo? (D-107)
  z.object({ action: z.literal('status') }),
  z.object({ action: z.literal('resume') }),
  z.object({ action: z.literal('cancel'), contractId: z.uuid(), reason, ...person }),
  z.object({ action: z.literal('withdraw'), contractId: z.uuid(), ...person }),
  z.object({
    action: z.literal('notice'),
    kind: z.enum(['cancel', 'withdraw']),
    contractRef: z.string().trim().min(1).max(120),
    reason,
    ...person,
  }),
]);

type Contract = {
  id: string;
  user_id: string;
  kind: 'subscription' | 'coins';
  coins: number | null;
  amount_cents: number;
  status: string;
  paid_at: string | null;
  stripe_session_id: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_payment_intent_id: string | null;
  livemode: boolean;
};
type Settings = { sales_open: boolean; live_allowed: boolean; managed_payments: boolean };
type Session = {
  id: string;
  url: string | null;
  status: string;
  mode: string;
  payment_status: string;
  metadata: Record<string, string> | null;
  customer: string | null;
  subscription: string | null;
  payment_intent: string | null;
};
type Subscription = {
  id: string;
  customer: string;
  status: string;
  cancel_at: number | null;
  cancel_at_period_end: boolean;
  schedule: string | null;
  /** Nur mit expand ein Objekt, sonst die Kennung */
  latest_invoice?: string | { status: string } | null;
  metadata: Record<string, string> | null;
  items: {
    data: { current_period_end: number; price: { lookup_key: string | null; unit_amount: number | null } }[];
  };
};
type Invoice = { parent: { subscription_details: { subscription: string } | null } | null };
type List<T> = { data: T[] };

type Deps = { admin: SupabaseClient; env: (key: string) => string | undefined; fetchImpl?: FetchLike };

/** Fehler, den die App dem Nutzer erklärt */
class BillingError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

export async function handleBilling(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  try {
    const signature = req.headers.get('stripe-signature');
    return await (signature ? webhook(req, signature, deps) : clientCall(req, deps));
  } catch (err) {
    if (err instanceof BillingError) return json({ error: err.code }, err.status);
    console.error('Abrechnung fehlgeschlagen', err);
    return json({ error: err instanceof StripeError ? 'stripe_failed' : 'failed' }, 502);
  }
}

// --- gemeinsam ---------------------------------------------------------------

async function call<T>(admin: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

async function connect({ admin, env, fetchImpl = fetch }: Deps): Promise<{ stripe: StripeClient; settings: Settings }> {
  const { data: settings, error } = await admin.from('billing_settings').select('*').maybeSingle();
  if (error || !settings) throw error ?? new Error('billing_settings fehlt');
  const key = await getAppSecret(admin, 'stripe_secret_key', env);
  if (!key) throw new BillingError('not_configured', 412);
  const stripe = new StripeClient(key, fetchImpl);
  // Doppelt gesichert: auch ein als Umgebungsvariable gesetzter echter Schlüssel bleibt bis zur Freigabe gesperrt
  if (stripe.livemode && !settings.live_allowed) throw new BillingError('live_blocked', 412);
  return { stripe, settings: settings as Settings };
}

/** Stand eines Abos aus Stripe übernehmen. Maßgeblich ist immer der frisch geladene Stand, nie das Ereignis. */
async function applySubscription(admin: SupabaseClient, stripe: StripeClient, sub: Subscription): Promise<void> {
  const contract = sub.metadata?.contract_id;
  const item = sub.items.data[0];
  const plan = planFromLookupKey(item?.price.lookup_key);
  // Im selben Stripe-Konto können Abos aus anderen Geschäften liegen
  if (!contract || !item || !plan) return;
  await call(admin, 'apply_subscription', {
    p_contract: contract,
    p_subscription: sub.id,
    p_customer: sub.customer,
    p_active: ['active', 'trialing', 'past_due'].includes(sub.status),
    p_plan: plan.plan,
    p_billing: plan.billing,
    p_amount: item.price.unit_amount,
    p_period_end: new Date(item.current_period_end * 1000).toISOString(),
    p_cancel: sub.cancel_at_period_end || sub.cancel_at !== null,
    p_livemode: stripe.livemode,
    p_paid_up: paidUp(sub),
  });
}

/** Ist der laufende Zeitraum bezahlt? null = ohne Rechnung nicht zu sagen, dann bleibt der Stand. */
function paidUp(sub: Subscription): boolean | null {
  if (sub.status !== 'active') return false;
  return typeof sub.latest_invoice === 'object' && sub.latest_invoice ? sub.latest_invoice.status === 'paid' : null;
}

async function applySession(admin: SupabaseClient, stripe: StripeClient, session: Session): Promise<void> {
  const contract = session.metadata?.contract_id;
  if (!contract) return;
  if (session.mode === 'subscription') {
    if (session.subscription)
      await applySubscription(
        admin,
        stripe,
        await stripe.get<Subscription>(`subscriptions/${session.subscription}`, WITH_INVOICE),
      );
  } else if (session.payment_status === 'paid') {
    await call(admin, 'apply_coin_purchase', {
      p_contract: contract,
      p_payment_intent: session.payment_intent,
      p_customer: session.customer,
      p_livemode: stripe.livemode,
    });
  }
}

// --- Ereignisse von Stripe -----------------------------------------------------

async function webhook(req: Request, signature: string, deps: Deps): Promise<Response> {
  const { admin, env } = deps;
  const payload = await req.text();
  const secret = await getAppSecret(admin, 'stripe_webhook_secret', env);
  if (!secret || !(await verifySignature(payload, signature, secret))) return json({ error: 'invalid_signature' }, 400);
  const event = JSON.parse(payload) as { type: string; data: { object: { id: string } } };
  const { stripe } = await connect(deps);
  const id = event.data.object.id;
  try {
    if (event.type.startsWith('checkout.session.'))
      await applySession(admin, stripe, await stripe.get<Session>(`checkout/sessions/${id}`));
    else if (event.type.startsWith('customer.subscription.'))
      await applySubscription(admin, stripe, await stripe.get<Subscription>(`subscriptions/${id}`, WITH_INVOICE));
    else if (event.type === 'invoice.paid') {
      const invoice = await stripe.get<Invoice>(`invoices/${id}`);
      const sub = invoice.parent?.subscription_details?.subscription;
      if (sub)
        await applySubscription(admin, stripe, await stripe.get<Subscription>(`subscriptions/${sub}`, WITH_INVOICE));
    } else if (event.type === 'charge.refunded') {
      const charge = event.data.object as unknown as { refunded: boolean; payment_intent: string | null };
      if (charge.refunded && charge.payment_intent) {
        const { data } = await admin
          .from('contracts')
          .select('id')
          .eq('stripe_payment_intent_id', charge.payment_intent)
          .maybeSingle();
        if (data) await call(admin, 'close_contract', { p_contract: data.id, p_status: 'refunded' });
      }
    }
  } catch (err) {
    // Konto gelöscht: Der Vertrag fehlt hier, ein erneuter Versuch von Stripe würde nichts ändern
    if ((err as { code?: string }).code !== 'P0002') throw err;
    console.error('Vertrag zu Stripe-Ereignis fehlt', event.type, id);
  }
  return json({ received: true });
}

// --- Aufrufe aus der App ---------------------------------------------------------

async function clientCall(req: Request, deps: Deps): Promise<Response> {
  const { admin, env } = deps;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);
  const body = parsed.data;
  if (body.action === 'notice') return publicNotice(admin, body);
  if (body.action === 'status') {
    const { data, error: loadError } = await admin.from('billing_settings').select('*').maybeSingle();
    if (loadError) throw loadError;
    // Ja erst, wenn verkauft wird und die Grenzen eingeschaltet sind
    return json({ required: Boolean(data?.sales_open && data.limits_enforced) });
  }

  const token = bearer(req);
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data: auth, error } = await admin.auth.getUser(token);
  if (error || !auth.user) return json({ error: 'unauthorized' }, 401);
  const user = { id: auth.user.id, email: auth.user.email };

  const contracts = async (): Promise<Contract[]> => {
    const { data, error: loadError } = await admin.from('contracts').select('*').eq('user_id', user.id);
    if (loadError) throw loadError;
    return (data ?? []) as Contract[];
  };
  const activeSubscription = (all: Contract[]) => all.find((c) => c.kind === 'subscription' && c.status === 'paid');
  const back = (to: string) => {
    const url = safeReturnUrl(to, appOrigins(env('APP_ORIGINS')));
    if (!url) throw new BillingError('invalid_return', 400);
    return url;
  };

  if (body.action === 'checkout') {
    const { stripe, settings } = await connect(deps);
    const { data: isAdmin } = await admin.from('app_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    if (!settings.sales_open && !isAdmin) throw new BillingError('sales_closed', 403);
    const ret = back(body.returnTo);
    const url = await checkout({ admin, env, stripe, settings, user, item: body.item, ret, all: await contracts() });
    return json({ url });
  }

  if (body.action === 'portal') {
    const { stripe } = await connect(deps);
    const all = await contracts();
    const sub = activeSubscription(all);
    const customer = sub?.stripe_customer_id ?? all.find((c) => c.stripe_customer_id)?.stripe_customer_id;
    if (!customer) throw new BillingError('no_contract', 409);
    await ensureWebhook(admin, env, stripe);
    const session = await stripe.post<{ url: string }>('billing_portal/sessions', {
      customer,
      configuration: await portalConfiguration(stripe),
      return_url: `${back(body.returnTo)}/subscription`,
      locale: 'auto',
      ...(body.change && sub?.stripe_subscription_id
        ? {
            flow_data: {
              type: 'subscription_update',
              subscription_update: { subscription: sub.stripe_subscription_id },
            },
          }
        : {}),
    });
    return json({ url: session.url });
  }

  if (body.action === 'resume') {
    const { stripe } = await connect(deps);
    const id = activeSubscription(await contracts())?.stripe_subscription_id;
    if (!id) throw new BillingError('no_contract', 409);
    const sub = await stripe.get<Subscription>(`subscriptions/${id}`);
    const next = await stripe.post<Subscription>(
      `subscriptions/${id}`,
      sub.cancel_at_period_end ? { cancel_at_period_end: false } : { cancel_at: '' },
    );
    await applySubscription(admin, stripe, next);
    return json({ ok: true });
  }

  const contract = (await contracts()).find((c) => c.id === body.contractId);
  if (!contract) throw new BillingError('no_contract', 404);
  const receivedAt = new Date();

  if (body.action === 'cancel') {
    if (contract.kind !== 'subscription' || contract.status !== 'paid' || !contract.stripe_subscription_id)
      throw new BillingError('no_contract', 409);
    // Erst den Eingang festhalten: Er zählt auch, wenn Stripe gerade nicht antwortet
    const noticeId = await saveNotice(admin, { kind: 'cancel', userId: user.id, contract, body, receivedAt });
    const { stripe } = await connect(deps);
    const path = `subscriptions/${contract.stripe_subscription_id}`;
    const sub = await stripe.get<Subscription>(path);
    // Ein vorgemerkter Wechsel (Portal) würde die Kündigung blockieren
    if (sub.schedule) await stripe.post(`subscription_schedules/${sub.schedule}/release`);
    const next = await stripe.post<Subscription>(path, { cancel_at_period_end: true });
    await applySubscription(admin, stripe, next);
    // Mit wichtigem Grund endet es vielleicht früher: Das entscheidet ein Mensch
    if (!body.reason) await markHandled(admin, noticeId);
    const end = next.items.data[0]?.current_period_end;
    return json({
      id: noticeId,
      receivedAt: receivedAt.toISOString(),
      endsAt: end ? new Date(end * 1000).toISOString() : null,
    });
  }

  const { data: done } = await admin
    .from('contract_notices')
    .select('id')
    .eq('contract_id', contract.id)
    .eq('kind', 'withdraw')
    .not('handled_at', 'is', null)
    .limit(1)
    .maybeSingle();
  if (done || !contract.paid_at || contract.status === 'refunded') throw new BillingError('no_contract', 409);
  if (receivedAt.getTime() > new Date(contract.paid_at).getTime() + WITHDRAW_MS)
    throw new BillingError('too_late', 409);
  const noticeId = await saveNotice(admin, { kind: 'withdraw', userId: user.id, contract, body, receivedAt });
  const { stripe } = await connect(deps);
  const refundCents = await withdraw(admin, stripe, contract);
  await markHandled(admin, noticeId);
  return json({ id: noticeId, receivedAt: receivedAt.toISOString(), refundCents });
}

type Notice = {
  kind: 'cancel' | 'withdraw';
  userId: string | null;
  contract: { id: string } | null;
  body: { name: string; email: string; contractRef?: string; reason?: string };
  receivedAt: Date;
};
async function saveNotice(admin: SupabaseClient, n: Notice): Promise<string> {
  const { data, error } = await admin
    .from('contract_notices')
    .insert({
      kind: n.kind,
      user_id: n.userId,
      contract_id: n.contract?.id ?? null,
      contract_ref: n.contract?.id ?? n.body.contractRef,
      reason: n.body.reason ?? null,
      name: n.body.name,
      email: n.body.email.toLowerCase(),
      created_at: n.receivedAt.toISOString(),
    })
    .select('id')
    .single();
  if (error || !data) throw error ?? new Error('Erklärung nicht gespeichert');
  return data.id as string;
}

async function markHandled(admin: SupabaseClient, id: string): Promise<void> {
  const { error } = await admin.from('contract_notices').update({ handled_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}

/** Kündigen und Widerrufen müssen auch ohne Anmeldung gehen; bearbeitet wird das dann von Hand. */
async function publicNotice(
  admin: SupabaseClient,
  body: { kind: 'cancel' | 'withdraw'; name: string; email: string; contractRef: string; reason?: string },
): Promise<Response> {
  const { data, error } = await admin
    .from('contract_notices')
    .select('email')
    .gt('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString())
    .limit(NOTICES_PER_HOUR);
  if (error) throw error;
  const recent = (data ?? []) as { email: string }[];
  const own = recent.filter((r) => r.email === body.email.toLowerCase()).length;
  if (recent.length >= NOTICES_PER_HOUR || own >= NOTICES_PER_EMAIL) throw new BillingError('too_many', 429);
  const receivedAt = new Date();
  const id = await saveNotice(admin, { kind: body.kind, userId: null, contract: null, body, receivedAt });
  return json({ id, receivedAt: receivedAt.toISOString(), manual: true });
}

/** Vertrag rückabwickeln und Geld zurückgeben. Jeder Schritt lässt sich wiederholen. */
async function withdraw(admin: SupabaseClient, stripe: StripeClient, contract: Contract): Promise<number> {
  const refund = (paymentIntent: string, amount?: number) =>
    stripe.post<{ amount: number }>(
      'refunds',
      { payment_intent: paymentIntent, amount, reason: 'requested_by_customer' },
      `withdraw-${contract.id}-${paymentIntent}`,
    );

  if (contract.kind === 'coins') {
    // Erst die Münzen einziehen, dann erstatten: So kann niemand dazwischen welche ausgeben
    const taken = await call<number>(admin, 'close_contract', { p_contract: contract.id, p_status: 'withdrawn' });
    const amount = Math.round((contract.amount_cents * taken) / (contract.coins ?? 1));
    if (amount > 0 && contract.stripe_payment_intent_id) await refund(contract.stripe_payment_intent_id, amount);
    return amount;
  }

  const id = contract.stripe_subscription_id;
  if (!id) throw new BillingError('no_contract', 409);
  const sub = await stripe.get<Subscription>(`subscriptions/${id}`);
  if (sub.status !== 'canceled') await stripe.delete(`subscriptions/${id}`);
  // Auch ein Wechsel ins größere Abo in den ersten 14 Tagen wird zurückgezahlt
  const invoices = await stripe.get<List<{ id: string }>>('invoices', { subscription: id, status: 'paid', limit: 100 });
  let total = 0;
  for (const invoice of invoices.data) {
    const payments = await stripe.get<List<{ status: string; payment: { payment_intent?: string } }>>(
      'invoice_payments',
      { invoice: invoice.id, status: 'paid' },
    );
    for (const p of payments.data)
      if (p.payment.payment_intent) total += (await refund(p.payment.payment_intent)).amount;
  }
  await call(admin, 'close_contract', { p_contract: contract.id, p_status: 'withdrawn' });
  return total;
}

// --- Kasse ------------------------------------------------------------------------

type CheckoutArgs = {
  admin: SupabaseClient;
  env: Deps['env'];
  stripe: StripeClient;
  settings: Settings;
  user: { id: string; email: string | undefined };
  item: Item;
  ret: string;
  all: Contract[];
};

/** Kasse von Stripe im Look der App. Das Symbol holt Stripe selbst ab, von einem lokalen Server ginge das nicht. */
const branding = (ret: string): Params => ({
  display_name: 'ClipPilot',
  background_color: '#070708',
  button_color: '#E5007D',
  border_style: 'pill',
  font_family: 'inter',
  ...(ret.startsWith('https://') ? { icon: { type: 'url', url: `${ret}/icons/icon-512.png` } } : {}),
});

async function checkout({ admin, env, stripe, settings, user, item, ret, all }: CheckoutArgs): Promise<string> {
  const isPlan = 'plan' in item;
  const active = all.some((c) => c.kind === 'subscription' && c.status === 'paid');
  if (isPlan && active) throw new BillingError('already_subscribed', 409);
  if (!isPlan && !active) throw new BillingError('plan_required', 409);
  // Zwei offene Kassen könnten sonst zu zwei Abos führen
  if (isPlan)
    for (const c of all.filter((x) => x.kind === 'subscription' && x.status === 'pending' && x.stripe_session_id)) {
      const open = await stripe.get<Session>(`checkout/sessions/${c.stripe_session_id}`).catch(notFound);
      if (open?.status === 'complete') {
        await applySession(admin, stripe, open);
        throw new BillingError('already_subscribed', 409);
      }
      if (open?.status === 'open') await stripe.post(`checkout/sessions/${open.id}/expire`);
    }
  await ensureWebhook(admin, env, stripe);

  const offer = offerFor(item);
  const { data: contract, error } = await admin
    .from('contracts')
    .insert({
      user_id: user.id,
      kind: isPlan ? 'subscription' : 'coins',
      ...(isPlan ? { plan: item.plan, billing: item.billing } : { coins: item.coins }),
      amount_cents: offer.amount,
      status: 'pending',
      livemode: stripe.livemode,
    })
    .select('id')
    .single();
  if (error || !contract) throw error ?? new Error('Vertrag nicht angelegt');

  const metadata = { contract_id: contract.id as string };
  const customer = all.find((c) => c.stripe_customer_id && c.livemode === stripe.livemode)?.stripe_customer_id;
  // Testzeitraum nur beim allerersten Abo (D-107)
  const trial = isPlan && !all.some((c) => c.kind === 'subscription' && c.paid_at) ? TRIALS[item.plan] : null;
  const fee = trial && isPlan ? trialFeeFor(item.plan) : null;
  const params: Params = {
    mode: isPlan ? 'subscription' : 'payment',
    line_items: [
      { price: await ensurePrice(stripe, offerFor(item)), quantity: 1 },
      // Einmalige Testgebühr, Stripe bucht sie sofort ab
      ...(fee ? [{ price: await ensurePrice(stripe, fee), quantity: 1 }] : []),
    ],
    locale: 'auto',
    branding_settings: branding(ret),
    metadata,
    ...(isPlan
      ? { subscription_data: { metadata, ...(trial ? { trial_period_days: trial.days } : {}) } }
      : { payment_intent_data: { metadata } }),
    ...(customer ? { customer } : { customer_email: user.email, ...(isPlan ? {} : { customer_creation: 'always' }) }),
    success_url: `${ret}/subscription?done=${contract.id}`,
    cancel_url: `${ret}/${isPlan ? 'plans' : 'subscription'}`,
  };
  const create = (managed: boolean) =>
    stripe.post<Session>('checkout/sessions', {
      ...params,
      ...(managed ? { managed_payments: { enabled: true } } : {}),
    });
  let session: Session;
  try {
    session = await create(settings.managed_payments);
  } catch (err) {
    // Zum Testen reicht die normale Kasse, solange Managed Payments im Konto noch nicht freigeschaltet ist.
    // Mit echtem Geld nie: Dann wäre Max selbst Verkäufer und schuldete die Mehrwertsteuer.
    const managedIssue = err instanceof StripeError && err.status === 400 && /managed.payments/i.test(err.message);
    if (stripe.livemode || !settings.managed_payments || !managedIssue) throw err;
    console.warn('Managed Payments nicht verfügbar, Testkauf über die normale Kasse', err.message);
    session = await create(false);
  }
  if (!session.url) throw new Error('Kasse ohne Adresse');
  const { error: saveError } = await admin
    .from('contracts')
    .update({ stripe_session_id: session.id })
    .eq('id', contract.id);
  if (saveError) throw saveError;
  return session.url;
}

function notFound(err: unknown): null {
  if (err instanceof StripeError && err.status === 404) return null;
  throw err;
}

/** Produkt und Preis einmalig in Stripe anlegen, danach über den festen Schlüssel wiederfinden. */
async function ensurePrice(stripe: StripeClient, offer: Offer): Promise<string> {
  const { data } = await stripe.get<List<{ id: string }>>('prices', {
    lookup_keys: [offer.lookupKey],
    active: true,
    limit: 1,
  });
  if (data[0]) return data[0].id;
  if (!(await stripe.get(`products/${offer.product}`).catch(notFound)))
    await stripe.post('products', { id: offer.product, name: offer.name, tax_code: TAX_CODE });
  const price = await stripe.post<{ id: string }>('prices', {
    product: offer.product,
    currency: 'eur',
    unit_amount: offer.amount,
    tax_behavior: 'inclusive',
    lookup_key: offer.lookupKey,
    ...(offer.interval ? { recurring: { interval: offer.interval } } : {}),
  });
  return price.id;
}

/** Stripe-Meldungen an diese Function einrichten und um später dazugekommene Ereignisse ergänzen. */
async function ensureWebhook(admin: SupabaseClient, env: Deps['env'], stripe: StripeClient): Promise<void> {
  const url = `${env('SUPABASE_URL')}/functions/v1/billing`;
  const known = await getAppSecret(admin, 'stripe_webhook_secret', env);
  const { data } = await stripe.get<List<{ id: string; url: string; enabled_events?: string[] }>>('webhook_endpoints', {
    limit: 100,
  });
  const own = data.filter((e) => e.url === url);
  if (known) {
    for (const e of own)
      if (WEBHOOK_EVENTS.some((type) => !e.enabled_events?.includes(type)))
        await stripe.post(`webhook_endpoints/${e.id}`, { enabled_events: WEBHOOK_EVENTS });
    return;
  }
  // Das Geheimnis zeigt Stripe nur beim Anlegen; ein alter eigener Eintrag ist ohne es wertlos
  for (const old of own) await stripe.delete(`webhook_endpoints/${old.id}`);
  const created = await stripe.post<{ secret: string }>('webhook_endpoints', {
    url,
    enabled_events: WEBHOOK_EVENTS,
    description: 'ClipPilot',
  });
  await call(admin, 'set_app_secret', { secret_name: 'stripe_webhook_secret', secret_value: created.secret });
}

/** Eigene Einstellungen fürs Kundenportal, damit andere Geschäfte im selben Konto unberührt bleiben. */
async function portalConfiguration(stripe: StripeClient): Promise<string> {
  const items: Item[] = [
    { plan: 'creator', billing: 'monthly' },
    { plan: 'creator', billing: 'yearly' },
    { plan: 'autopilot', billing: 'monthly' },
    { plan: 'autopilot', billing: 'yearly' },
  ];
  // Ändern sich die Preise, entsteht eine neue Fassung
  const version = items.map((i) => offerFor(i).amount).join('-');
  const { data } = await stripe.get<List<{ id: string; metadata: Record<string, string> }>>(
    'billing_portal/configurations',
    { active: true, limit: 100 },
  );
  const found = data.find((c) => c.metadata.app === 'clippilot' && c.metadata.version === version);
  if (found) return found.id;
  const prices: string[] = [];
  for (const item of items) prices.push(await ensurePrice(stripe, offerFor(item)));
  const created = await stripe.post<{ id: string }>('billing_portal/configurations', {
    metadata: { app: 'clippilot', version },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ['address', 'email', 'name'] },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        // Größer sofort gegen Aufpreis, kleiner oder kürzer erst zum Ende des bezahlten Zeitraums
        proration_behavior: 'always_invoice',
        schedule_at_period_end: {
          conditions: [{ type: 'decreasing_item_amount' }, { type: 'shortening_interval' }],
        },
        products: [
          { product: 'clippilot_creator', prices: prices.slice(0, 2) },
          { product: 'clippilot_autopilot', prices: prices.slice(2) },
        ],
      },
    },
  });
  return created.id;
}
