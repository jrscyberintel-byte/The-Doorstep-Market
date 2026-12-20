CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
  price REAL NOT NULL, discount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD'
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, phone TEXT NOT NULL, amount_kes INTEGER NOT NULL,
  usd_subtotal REAL NOT NULL DEFAULT 0, kes_subtotal REAL NOT NULL DEFAULT 0,
  fx_rate REAL, fx_source TEXT, fx_fetched_at TEXT, line_items TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending', checkout_request_id TEXT UNIQUE,
  merchant_request_id TEXT, mpesa_receipt TEXT UNIQUE, callback_json TEXT,
  error_message TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(payment_status);
