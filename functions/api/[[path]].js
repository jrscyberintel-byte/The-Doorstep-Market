const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const normalizePhone = raw => { let p = String(raw || '').replace(/[\s+()-]/g, ''); if (p.startsWith('0')) p = '254' + p.slice(1); if (p.startsWith('7') || p.startsWith('1')) p = '254' + p; return /^254[71]\d{8}$/.test(p) ? p : null; };
async function getRate(env) {
  const cached = await env.CACHE.get('usd-kes-rate', 'json');
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) return cached;
  const res = await fetch('https://open.er-api.com/v6/latest/USD', { headers: { 'accept': 'application/json' } });
  if (!res.ok) throw new Error('Exchange-rate provider unavailable');
  const body = await res.json();
  const rate = Number(body?.rates?.KES);
  if (body.result !== 'success' || !Number.isFinite(rate) || rate < 1) throw new Error('Invalid USD/KES exchange rate');
  const record = { rate, fetchedAt: Date.now(), source: 'open.er-api.com', sourceTime: body.time_last_update_utc || null };
  await env.CACHE.put('usd-kes-rate', JSON.stringify(record), { expirationTtl: 1800 });
  return record;
}
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
async function hmacSha512(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, message));
}
async function verifyWebhook(raw, request, env) {
  const modern = request.headers.get('Paystack-Signature') || '';
  if (modern && env.PAYSTACK_WEBHOOK_SECRET) {
    let timestamp = null; const signatures = [];
    for (const part of modern.split(',')) {
      const i = part.indexOf('='); if (i < 0) continue;
      const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
      if (k === 't') timestamp = v;
      if (k === 'v1') signatures.push(v.slice(v.indexOf(':') + 1));
    }
    const t = Number(timestamp);
    if (!Number.isFinite(t) || Math.abs(Date.now()/1000 - t) > 300) return false;
    const body = new Uint8Array(await new Response(raw).arrayBuffer());
    const prefix = new TextEncoder().encode(`${t}.`);
    const signed = new Uint8Array(prefix.length + body.length); signed.set(prefix); signed.set(body, prefix.length);
    const expected = await hmacSha512(env.PAYSTACK_WEBHOOK_SECRET, signed);
    if (signatures.some(sig => sig === expected)) return true;
  }
  const legacy = request.headers.get('x-paystack-signature') || '';
  if (legacy && env.PAYSTACK_SECRET_KEY) return (await hmacSha512(env.PAYSTACK_SECRET_KEY, new TextEncoder().encode(raw))) === legacy;
  return false;
}
async function handlePaystackWebhook(request, env) {
  const raw = await request.text();
  if (!await verifyWebhook(raw, request, env)) return json({ error: 'Invalid webhook signature' }, 401);
  let event; try { event = JSON.parse(raw); } catch { return json({ error: 'Invalid JSON' }, 400); }
  if (event.event !== 'charge.success') return json({ received: true });
  const data = event.data || {}, reference = String(data.reference || '');
  if (!reference) return json({ error: 'Missing reference' }, 400);
  const order = await env.DB.prepare('SELECT * FROM orders WHERE checkout_request_id = ?').bind(reference).first();
  if (!order) return json({ received: true });
  const amount = Number(data.amount), expected = Number(order.amount_kes) * 100;
  const currency = String(data.currency || '');
  if (data.status !== 'success' || currency !== 'KES' || amount !== expected) {
    await env.DB.prepare("UPDATE orders SET payment_status='review', callback_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status!='paid'").bind(raw, order.id).run();
    return json({ received: true, review: true });
  }
  const receipt = String(data.id || reference);
  await env.DB.prepare("UPDATE orders SET payment_status='paid', mpesa_receipt=?, callback_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status IN ('pending','processing')").bind(receipt, raw, order.id).run();
  return json({ received: true });
}
async function startPaystackCharge(env, order, phone, email) {
  if (!env.PAYSTACK_SECRET_KEY) throw new Error('Paystack is not configured yet.');
  const reference = `tatwir_${order.id.replace(/-/g, '')}`;
  const payload = {
    email, amount: Number(order.amount_kes) * 100, currency: 'KES', reference,
    mobile_money: { phone, provider: 'mpesa' },
    metadata: { order_id: order.id, store: 'The DoorStep Market', payment_method: 'mpesa_stk_push' }
  };
  const r = await fetch('https://api.paystack.co/charge', { method: 'POST', headers: { authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await r.json();
  if (!r.ok || !data.status || !data.data?.reference) throw new Error(data.message || data.data?.message || 'Paystack could not initiate the M-Pesa STK Push.');
  return data.data;
}
export async function onRequest(context) {
    const { request, env } = context;
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': url.origin, 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' } });
    try {
      if (url.pathname === '/api/rate' && request.method === 'GET') {
        const rate = await getRate(env);
        return json({ from: 'USD', to: 'KES', rate: rate.rate, fetchedAt: rate.fetchedAt, source: rate.source });
      }
      if (url.pathname === '/api/checkout' && request.method === 'POST') {
        const origin = request.headers.get('Origin');
        if (origin && origin !== url.origin) return json({ error: 'Origin not allowed' }, 403);
        const body = await request.json();
        const phone = normalizePhone(body.phone);
        const email = String(body.email || '').trim().toLowerCase();
        const cart = body.cart;
        if (body.terms_accepted !== true) return json({ error: 'Please accept the Terms, Shipping, Returns and Privacy policies to continue.' }, 400);
        const marketingOptIn = body.marketing_opt_in === true ? 1 : 0;
        if (!phone) return json({ error: 'Enter a valid Safaricom number, e.g. 0712345678.' }, 400);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: 'Enter a valid email address for your payment receipt.' }, 400);
        if (!cart || typeof cart !== 'object' || Array.isArray(cart) || Object.keys(cart).length < 1 || Object.keys(cart).length > 50) return json({ error: 'Your cart is empty or invalid.' }, 400);
        const ids = Object.keys(cart);
        const rows = await env.DB.prepare(`SELECT id,name,category,price,discount,currency FROM products WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
        if (rows.results.length !== ids.length) return json({ error: 'One or more products are unavailable. Refresh your cart.' }, 400);
        let usd = 0, kes = 0, lineItems = [];
        for (const p of rows.results) {
          const qty = Number(cart[p.id]);
          if (!Number.isInteger(qty) || qty < 1 || qty > 99) return json({ error: 'Invalid product quantity.' }, 400);
          const unit = Number(p.price) * (1 - Number(p.discount || 0) / 100);
          if (p.currency === 'KSh') kes += unit * qty; else usd += unit * qty;
          lineItems.push({ id: p.id, name: p.name, quantity: qty, unitPrice: unit, currency: p.currency || 'USD' });
        }
        const fx = usd > 0 ? await getRate(env) : { rate: null, fetchedAt: null, source: null };
        const amountKes = Math.round(kes + usd * (fx.rate || 0));
        if (!Number.isSafeInteger(amountKes) || amountKes < 1 || amountKes > 250000) return json({ error: 'Order amount is outside the supported M-Pesa range.' }, 400);
        const id = crypto.randomUUID();
        const order = { id, amount_kes: amountKes, phone, email };
        await env.DB.prepare(`INSERT INTO orders (id,phone,amount_kes,usd_subtotal,kes_subtotal,fx_rate,fx_source,fx_fetched_at,line_items,payment_status,marketing_opt_in,terms_accepted_at) VALUES (?,?,?,?,?,?,?,?,?,'processing',?,CURRENT_TIMESTAMP)`)
          .bind(id, phone, amountKes, usd, kes, fx.rate, fx.source, fx.fetchedAt ? new Date(fx.fetchedAt).toISOString() : null, JSON.stringify(lineItems), marketingOptIn).run();
        try {
          const charge = await startPaystackCharge(env, order, phone, email);
          await env.DB.prepare("UPDATE orders SET checkout_request_id=?, merchant_request_id=?, payment_status='pending', updated_at=CURRENT_TIMESTAMP WHERE id=?")
            .bind(charge.reference, null, id).run();
          return json({ orderId: id, amountKes, reference: charge.reference, customerMessage: charge.display_text || 'Check your phone and enter your M-Pesa PIN to approve the payment.' });
        } catch (e) {
          await env.DB.prepare("UPDATE orders SET payment_status='failed', error_message=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(String(e.message).slice(0, 300), id).run();
          return json({ error: e.message || 'Could not initiate M-Pesa payment.' }, 502);
        }
      }
      if (url.pathname === '/api/orders/status' && request.method === 'GET') {
        const id = url.searchParams.get('id') || '';
        if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Invalid order reference.' }, 400);
        const order = await env.DB.prepare('SELECT id,amount_kes,payment_status,mpesa_receipt,created_at FROM orders WHERE id=?').bind(id).first();
        if (!order) return json({ error: 'Order not found.' }, 404);
        return json(order);
      }
      if (url.pathname === '/api/paystack/webhook' && request.method === 'POST') return handlePaystackWebhook(request, env);
      return context.next();
    } catch (e) {
      return json({ error: e.message || 'Unexpected server error.' }, 500);
    }
}
