CREATE TABLE users (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  username TEXT NOT NULL UNIQUE,
  display_name_ar TEXT NOT NULL,
  display_name_fr TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('director', 'accountant', 'secretary')),
  pin_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE user_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX user_sessions_user ON user_sessions(user_id);
