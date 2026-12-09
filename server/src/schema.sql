-- Dairy farm & milk collection centre schema. Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','staff')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS farmers (
  id SERIAL PRIMARY KEY,
  code INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL,
  father_name TEXT,
  village TEXT,
  phone TEXT,
  milk_type TEXT NOT NULL DEFAULT 'cow' CHECK (milk_type IN ('cow','buffalo','both')),
  bank_account TEXT,
  ifsc TEXT,
  upi TEXT,
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A rate chart is either a formula (rate/litre = fat*fat_rate + snf*snf_rate + base)
-- or a matrix of fat x SNF -> rate entries.
CREATE TABLE IF NOT EXISTS rate_charts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  milk_type TEXT NOT NULL CHECK (milk_type IN ('cow','buffalo')),
  effective_from DATE NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('formula','matrix')),
  fat_rate NUMERIC(10,4),
  snf_rate NUMERIC(10,4),
  base_rate NUMERIC(10,4) DEFAULT 0,
  min_fat NUMERIC(4,1),
  min_snf NUMERIC(4,1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rate_chart_entries (
  chart_id INTEGER NOT NULL REFERENCES rate_charts(id) ON DELETE CASCADE,
  fat NUMERIC(4,1) NOT NULL,
  snf NUMERIC(4,1) NOT NULL,
  rate NUMERIC(10,2) NOT NULL,
  PRIMARY KEY (chart_id, fat, snf)
);

CREATE TABLE IF NOT EXISTS collections (
  id SERIAL PRIMARY KEY,
  farmer_id INTEGER NOT NULL REFERENCES farmers(id),
  date DATE NOT NULL,
  shift CHAR(1) NOT NULL CHECK (shift IN ('M','E')),
  milk_type TEXT NOT NULL CHECK (milk_type IN ('cow','buffalo')),
  qty NUMERIC(8,2) NOT NULL CHECK (qty > 0),
  fat NUMERIC(4,1) NOT NULL,
  snf NUMERIC(4,1) NOT NULL,
  clr NUMERIC(4,1),
  rate NUMERIC(10,2) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  entered_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (farmer_id, date, shift, milk_type)
);
CREATE INDEX IF NOT EXISTS collections_date_idx ON collections(date);

CREATE TABLE IF NOT EXISTS feed_items (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  unit TEXT NOT NULL DEFAULT 'bag',
  sale_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS feed_purchases (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES feed_items(id),
  date DATE NOT NULL,
  qty NUMERIC(10,2) NOT NULL CHECK (qty > 0),
  cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  supplier TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS feed_issues (
  id SERIAL PRIMARY KEY,
  farmer_id INTEGER NOT NULL REFERENCES farmers(id),
  item_id INTEGER NOT NULL REFERENCES feed_items(id),
  date DATE NOT NULL,
  qty NUMERIC(10,2) NOT NULL CHECK (qty > 0),
  rate NUMERIC(10,2) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  note TEXT,
  entered_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS advances (
  id SERIAL PRIMARY KEY,
  farmer_id INTEGER NOT NULL REFERENCES farmers(id),
  date DATE NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  farmer_id INTEGER NOT NULL REFERENCES farmers(id),
  date DATE NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  mode TEXT NOT NULL DEFAULT 'cash',
  reference TEXT,
  bill_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bill = snapshot of one farmer's account for a payment cycle.
CREATE TABLE IF NOT EXISTS bills (
  id SERIAL PRIMARY KEY,
  farmer_id INTEGER NOT NULL REFERENCES farmers(id),
  period_from DATE NOT NULL,
  period_to DATE NOT NULL,
  milk_qty NUMERIC(10,2) NOT NULL,
  milk_amount NUMERIC(12,2) NOT NULL,
  feed_amount NUMERIC(12,2) NOT NULL,
  advance_amount NUMERIC(12,2) NOT NULL,
  paid_in_period NUMERIC(12,2) NOT NULL,
  opening_balance NUMERIC(12,2) NOT NULL,
  closing_balance NUMERIC(12,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (farmer_id, period_from, period_to)
);

CREATE TABLE IF NOT EXISTS cattle (
  id SERIAL PRIMARY KEY,
  tag TEXT NOT NULL UNIQUE,
  name TEXT,
  species TEXT NOT NULL CHECK (species IN ('cow','buffalo')),
  breed TEXT,
  sex TEXT NOT NULL DEFAULT 'F' CHECK (sex IN ('F','M')),
  dob DATE,
  status TEXT NOT NULL DEFAULT 'milking'
    CHECK (status IN ('milking','dry','pregnant','heifer','calf','bull','sold','dead')),
  mother_id INTEGER REFERENCES cattle(id),
  purchase_date DATE,
  purchase_price NUMERIC(12,2),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cattle_events (
  id SERIAL PRIMARY KEY,
  cattle_id INTEGER NOT NULL REFERENCES cattle(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('yield','vaccination','insemination','pregnancy_check','calving','treatment','deworming','dry_off','other')),
  qty NUMERIC(8,2),
  details TEXT,
  cost NUMERIC(10,2),
  next_due DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cattle_events_due_idx ON cattle_events(next_due);

-- Milk sent out: to a dairy/plant or sold locally.
CREATE TABLE IF NOT EXISTS sales (
  id SERIAL PRIMARY KEY,
  date DATE NOT NULL,
  shift CHAR(1) CHECK (shift IN ('M','E')),
  buyer TEXT NOT NULL,
  milk_type TEXT NOT NULL DEFAULT 'cow' CHECK (milk_type IN ('cow','buffalo','mixed')),
  qty NUMERIC(10,2) NOT NULL CHECK (qty > 0),
  fat NUMERIC(4,1),
  snf NUMERIC(4,1),
  rate NUMERIC(10,2) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  received NUMERIC(12,2) NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  date DATE NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
