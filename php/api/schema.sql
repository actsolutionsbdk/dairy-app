-- Dairy farm & milk collection centre schema (MySQL 8). Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role VARCHAR(10) NOT NULL CHECK (role IN ('owner','staff')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  `key` VARCHAR(50) PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS farmers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code INT NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  name_or VARCHAR(100) CHARACTER SET utf8mb4, -- name in Odia letters
  father_name VARCHAR(100),
  village VARCHAR(100),
  phone VARCHAR(20),
  milk_type VARCHAR(10) NOT NULL DEFAULT 'cow' CHECK (milk_type IN ('cow','buffalo','both')),
  bank_account VARCHAR(40),
  ifsc VARCHAR(20),
  upi VARCHAR(60),
  bank_name VARCHAR(60),
  aadhaar VARCHAR(20),
  address VARCHAR(255),
  category VARCHAR(10),
  account_holder VARCHAR(100),
  bank_branch VARCHAR(60),
  opening_balance DECIMAL(12,2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- A rate chart is either a formula (rate/litre = fat*fat_rate + snf*snf_rate + base)
-- or a matrix of fat x SNF -> rate entries.
CREATE TABLE IF NOT EXISTS rate_charts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  milk_type VARCHAR(10) NOT NULL CHECK (milk_type IN ('cow','buffalo')),
  effective_from DATE NOT NULL,
  method VARCHAR(10) NOT NULL CHECK (method IN ('formula','matrix')),
  fat_rate DECIMAL(10,4),
  snf_rate DECIMAL(10,4),
  base_rate DECIMAL(10,4) DEFAULT 0,
  min_fat DECIMAL(4,1),
  min_snf DECIMAL(4,1),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rate_chart_entries (
  chart_id INT NOT NULL,
  fat DECIMAL(4,1) NOT NULL,
  snf DECIMAL(4,1) NOT NULL,
  rate DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (chart_id, fat, snf),
  FOREIGN KEY (chart_id) REFERENCES rate_charts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS collections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  farmer_id INT NOT NULL,
  date DATE NOT NULL,
  shift CHAR(1) NOT NULL CHECK (shift IN ('M','E')),
  milk_type VARCHAR(10) NOT NULL CHECK (milk_type IN ('cow','buffalo')),
  qty DECIMAL(8,2) NOT NULL CHECK (qty > 0),
  fat DECIMAL(4,1) NOT NULL,
  snf DECIMAL(4,1) NOT NULL,
  clr DECIMAL(4,1),
  rate DECIMAL(10,2) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  source VARCHAR(20) NOT NULL DEFAULT 'manual',
  entered_by INT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY one_per_shift (farmer_id, date, shift, milk_type),
  KEY collections_date_idx (date),
  FOREIGN KEY (farmer_id) REFERENCES farmers(id),
  FOREIGN KEY (entered_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS feed_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  unit VARCHAR(20) NOT NULL DEFAULT 'bag',
  sale_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS feed_purchases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  item_id INT NOT NULL,
  date DATE NOT NULL,
  qty DECIMAL(10,2) NOT NULL CHECK (qty > 0),
  cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  supplier VARCHAR(100),
  note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES feed_items(id)
);

CREATE TABLE IF NOT EXISTS feed_issues (
  id INT AUTO_INCREMENT PRIMARY KEY,
  farmer_id INT NOT NULL,
  item_id INT NOT NULL,
  date DATE NOT NULL,
  qty DECIMAL(10,2) NOT NULL CHECK (qty > 0),
  rate DECIMAL(10,2) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  note VARCHAR(255),
  entered_by INT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farmer_id) REFERENCES farmers(id),
  FOREIGN KEY (item_id) REFERENCES feed_items(id),
  FOREIGN KEY (entered_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS advances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  farmer_id INT NOT NULL,
  date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farmer_id) REFERENCES farmers(id)
);

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  farmer_id INT NOT NULL,
  date DATE NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  mode VARCHAR(20) NOT NULL DEFAULT 'cash',
  reference VARCHAR(100),
  bill_id INT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (farmer_id) REFERENCES farmers(id)
);

-- Bill = snapshot of one farmer's account for a payment cycle.
CREATE TABLE IF NOT EXISTS bills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  farmer_id INT NOT NULL,
  period_from DATE NOT NULL,
  period_to DATE NOT NULL,
  milk_qty DECIMAL(10,2) NOT NULL,
  milk_amount DECIMAL(12,2) NOT NULL,
  feed_amount DECIMAL(12,2) NOT NULL,
  advance_amount DECIMAL(12,2) NOT NULL,
  paid_in_period DECIMAL(12,2) NOT NULL,
  opening_balance DECIMAL(12,2) NOT NULL,
  closing_balance DECIMAL(12,2) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY one_bill (farmer_id, period_from, period_to),
  FOREIGN KEY (farmer_id) REFERENCES farmers(id)
);

CREATE TABLE IF NOT EXISTS cattle (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tag VARCHAR(30) NOT NULL UNIQUE,
  name VARCHAR(100),
  species VARCHAR(10) NOT NULL CHECK (species IN ('cow','buffalo')),
  breed VARCHAR(50),
  sex CHAR(1) NOT NULL DEFAULT 'F' CHECK (sex IN ('F','M')),
  dob DATE,
  status VARCHAR(10) NOT NULL DEFAULT 'milking'
    CHECK (status IN ('milking','dry','pregnant','heifer','calf','bull','sold','dead')),
  mother_id INT,
  purchase_date DATE,
  purchase_price DECIMAL(12,2),
  notes TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (mother_id) REFERENCES cattle(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS cattle_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cattle_id INT NOT NULL,
  date DATE NOT NULL,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('yield','vaccination','insemination','pregnancy_check','calving','treatment','deworming','dry_off','other')),
  qty DECIMAL(8,2),
  details VARCHAR(255),
  cost DECIMAL(10,2),
  next_due DATE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY cattle_events_due_idx (next_due),
  FOREIGN KEY (cattle_id) REFERENCES cattle(id) ON DELETE CASCADE
);

-- Milk sent out: to a dairy/plant or sold locally.
CREATE TABLE IF NOT EXISTS sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  date DATE NOT NULL,
  shift CHAR(1) CHECK (shift IN ('M','E')),
  buyer VARCHAR(100) NOT NULL,
  milk_type VARCHAR(10) NOT NULL DEFAULT 'cow' CHECK (milk_type IN ('cow','buffalo','mixed')),
  qty DECIMAL(10,2) NOT NULL CHECK (qty > 0),
  fat DECIMAL(4,1),
  snf DECIMAL(4,1),
  rate DECIMAL(10,2) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  received DECIMAL(12,2) NOT NULL DEFAULT 0,
  note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  date DATE NOT NULL,
  category VARCHAR(50) NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Farmer photos (small JPEGs, kept in the database so no folder permissions are needed).
CREATE TABLE IF NOT EXISTS farmer_photos (
  farmer_id INT PRIMARY KEY,
  mime VARCHAR(30) NOT NULL DEFAULT 'image/jpeg',
  data MEDIUMBLOB NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
);

-- Milk cans of the centre (containers the collected milk is stored in).
CREATE TABLE IF NOT EXISTS cans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(40) NOT NULL UNIQUE,
  capacity DECIMAL(8,2) NOT NULL CHECK (capacity > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  note VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
