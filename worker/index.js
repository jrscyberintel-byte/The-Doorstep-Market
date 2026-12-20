const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const nowNairobi = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date()).replace(/\D/g, '');
const b64 = s => btoa(unescape(encodeURIComponent(s)));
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
async function darajaToken(env) {
  const credentials = btoa(`${env.DARAJA_CONSUMER_KEY}:${env.DARAJA_CONSUMER_SECRET}`);
  const base = env.DARAJA_ENV === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
  const r = await fetch(`${base}/oauth/v1/generate?grant_type=client_credentials`, { headers: { authorization: `Basic ${credentials}` } });
  const data = await r.json();
  if (!r.ok || !data.access_token) throw new Error('Daraja authentication failed');
  return { token: data.access_token, base };
}
async function sendStk(env, order, phone) {
  const { token, base } = await darajaToken(env);
  const timestamp = nowNairobi();
  const password = b64(`${env.DARAJA_SHORTCODE}${env.DARAJA_PASSKEY}${timestamp}`);
  const transactionType = env.DARAJA_TRANSACTION_TYPE || 'CustomerPayBillOnline';
  const payload = {
    BusinessShortCode: env.DARAJA_SHORTCODE, Password: password, Timestamp: timestamp,
    TransactionType: transactionType, Amount: order.amount_kes,
    PartyA: phone, PartyB: env.DARAJA_SHORTCODE, PhoneNumber: phone,
    CallBackURL: env.DARAJA_CALLBACK_URL,
    AccountReference: order.id.slice(0, 12), TransactionDesc: `The DoorStep Market ${order.id.slice(0, 12)}`
  };
  const r = await fetch(`${base}/mpesa/stkpush/v1/processrequest`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await r.json();
  if (!r.ok || data.ResponseCode !== '0' || !data.CheckoutRequestID) throw new Error(data.errorMessage || data.ResponseDescription || 'STK Push request failed');
  return data;
}
async function handleCallback(request, env) {
  const body = await request.json();
  const cb = body?.Body?.stkCallback;
  if (!cb?.CheckoutRequestID) return json({ ResultCode: 1, ResultDesc: 'Invalid callback' }, 400);
  const order = await env.DB.prepare('SELECT * FROM orders WHERE checkout_request_id = ?').bind(cb.CheckoutRequestID).first();
  if (!order) return json({ ResultCode: 0, ResultDesc: 'Callback received' });
  if (cb.ResultCode === 0) {
    const items = cb.CallbackMetadata?.Item || [];
    const val = name => items.find(x => x.Name === name)?.Value;
    const amount = Number(val('Amount'));
    const receipt = String(val('MpesaReceiptNumber') || '');
    const phone = String(val('PhoneNumber') || '');
    if (!receipt || amount !== Number(order.amount_kes) || phone !== order.phone) {
      await env.DB.prepare("UPDATE orders SET payment_status='review', callback_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(JSON.stringify(cb), order.id).run();
      return json({ ResultCode: 0, ResultDesc: 'Callback received for review' });
    }
    await env.DB.prepare("UPDATE orders SET payment_status='paid', mpesa_receipt=?, callback_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status IN ('pending','processing')").bind(receipt, JSON.stringify(cb), order.id).run();
  } else {
    await env.DB.prepare("UPDATE orders SET payment_status='failed', callback_json=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND payment_status!='paid'").bind(JSON.stringify(cb), order.id).run();
  }
  return json({ ResultCode: 0, ResultDesc: 'Accepted' });
}
export default {
  async fetch(request, env) {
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
        const cart = body.cart;
        if (body.terms_accepted !== true) return json({ error: 'Please accept the Terms, Shipping, Returns and Privacy policies to continue.' }, 400);
        const marketingOptIn = body.marketing_opt_in === true ? 1 : 0;
        if (!phone) return json({ error: 'Enter a valid Safaricom number, e.g. 0712345678.' }, 400);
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
        const order = { id, amount_kes: amountKes, phone };
        await env.DB.prepare(`INSERT INTO orders (id,phone,amount_kes,usd_subtotal,kes_subtotal,fx_rate,fx_source,fx_fetched_at,line_items,payment_status,marketing_opt_in,terms_accepted_at) VALUES (?,?,?,?,?,?,?,?,?,'processing',?,CURRENT_TIMESTAMP)`)
          .bind(id, phone, amountKes, usd, kes, fx.rate, fx.source, fx.fetchedAt ? new Date(fx.fetchedAt).toISOString() : null, JSON.stringify(lineItems), marketingOptIn).run();
        try {
          const stk = await sendStk(env, order, phone);
          await env.DB.prepare("UPDATE orders SET checkout_request_id=?, merchant_request_id=?, payment_status='pending', updated_at=CURRENT_TIMESTAMP WHERE id=?")
            .bind(stk.CheckoutRequestID, stk.MerchantRequestID || null, id).run();
          return json({ orderId: id, amountKes, checkoutRequestId: stk.CheckoutRequestID, customerMessage: stk.CustomerMessage || 'Check your phone and enter your M-Pesa PIN.' });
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
      if (url.pathname === '/api/mpesa/callback' && request.method === 'POST') return handleCallback(request, env);
      return env.ASSETS.fetch(request);
    } catch (e) {
      return json({ error: e.message || 'Unexpected server error.' }, 500);
    }
  }
};
