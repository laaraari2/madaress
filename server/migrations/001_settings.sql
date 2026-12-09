CREATE TABLE institutions (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL UNIQUE,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  type TEXT NOT NULL,
  founder TEXT NOT NULL DEFAULT '',
  director TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  directorate TEXT NOT NULL DEFAULT '',
  custom_directorate TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT
);

CREATE TABLE academic_years (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  label TEXT NOT NULL,
  starts_on TEXT,
  ends_on TEXT,
  is_current INTEGER NOT NULL DEFAULT 0 CHECK (is_current IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (institution_id, label),
  CHECK (starts_on IS NULL OR ends_on IS NULL OR starts_on <= ends_on)
);

CREATE UNIQUE INDEX academic_years_single_current
  ON academic_years(institution_id)
  WHERE is_current = 1 AND deleted_at IS NULL;

CREATE TABLE cycles (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  description_ar TEXT NOT NULL DEFAULT '',
  description_fr TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (institution_id, code)
);

CREATE TABLE levels (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  cycle_id TEXT NOT NULL REFERENCES cycles(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (cycle_id, code)
);

CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  level_id TEXT NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
  code TEXT,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT
);

CREATE UNIQUE INDEX classes_unique_name_per_level
  ON classes(level_id, name_ar)
  WHERE deleted_at IS NULL;

CREATE TABLE class_years (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  capacity INTEGER NOT NULL DEFAULT 30 CHECK (capacity > 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (class_id, academic_year_id)
);

CREATE TABLE fee_types (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('registration', 'tuition')),
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  billing_period TEXT NOT NULL CHECK (billing_period IN ('once_per_year', 'monthly')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (institution_id, code)
);

CREATE TABLE fee_rates (
  id TEXT PRIMARY KEY,
  fee_type_id TEXT NOT NULL REFERENCES fee_types(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  level_id TEXT REFERENCES levels(id) ON DELETE RESTRICT,
  amount_minor INTEGER CHECK (amount_minor IS NULL OR amount_minor >= 0),
  currency_code TEXT NOT NULL DEFAULT 'MAD',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT
);

CREATE UNIQUE INDEX fee_rates_unique_level
  ON fee_rates(fee_type_id, academic_year_id, level_id)
  WHERE level_id IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX fee_rates_unique_uniform
  ON fee_rates(fee_type_id, academic_year_id)
  WHERE level_id IS NULL AND deleted_at IS NULL;

CREATE TABLE services (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  billing_period TEXT NOT NULL CHECK (billing_period IN ('monthly', 'annual', 'per_use')),
  is_enabled INTEGER NOT NULL DEFAULT 0 CHECK (is_enabled IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (institution_id, code)
);

CREATE TABLE service_rates (
  id TEXT PRIMARY KEY,
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  amount_minor INTEGER CHECK (amount_minor IS NULL OR amount_minor >= 0),
  currency_code TEXT NOT NULL DEFAULT 'MAD',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (service_id, academic_year_id)
);

CREATE TABLE institution_assets (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('logo')),
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  content BLOB NOT NULL,
  checksum TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (institution_id, asset_type)
);

CREATE TABLE user_preferences (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  user_key TEXT NOT NULL,
  preference_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  UNIQUE (institution_id, user_key, preference_key)
);

CREATE TABLE sync_outbox (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete')),
  base_version INTEGER,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'conflict', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  created_at TEXT NOT NULL,
  processed_at TEXT
);

CREATE INDEX sync_outbox_pending
  ON sync_outbox(institution_id, status, created_at);

CREATE TABLE sync_conflicts (
  id TEXT PRIMARY KEY,
  outbox_id TEXT NOT NULL REFERENCES sync_outbox(id) ON DELETE RESTRICT,
  remote_version INTEGER NOT NULL,
  local_payload_json TEXT NOT NULL,
  remote_payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolution TEXT CHECK (resolution IN ('local', 'remote', 'merged')),
  resolved_payload_json TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE sync_inbox (
  operation_id TEXT PRIMARY KEY,
  peer_id TEXT NOT NULL,
  received_at TEXT NOT NULL
);

CREATE TABLE settings_migrations (
  migration_key TEXT PRIMARY KEY,
  completed_at TEXT NOT NULL
);

