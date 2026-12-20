-- Record the customer's checkout consent: terms acceptance time and the (unticked-by-default) marketing opt-in
ALTER TABLE orders ADD COLUMN marketing_opt_in INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN terms_accepted_at TEXT;
