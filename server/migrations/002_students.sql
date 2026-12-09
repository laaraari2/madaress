CREATE TABLE students (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  massar_number TEXT NOT NULL,
  surname TEXT NOT NULL DEFAULT '',
  first_name TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  birth_place TEXT NOT NULL DEFAULT '',
  father_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  CHECK (length(trim(massar_number)) > 0),
  CHECK (length(trim(surname)) > 0 OR length(trim(first_name)) > 0)
);

CREATE INDEX students_massar_number
  ON students(institution_id, massar_number)
  WHERE deleted_at IS NULL;

CREATE TABLE student_enrollments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (student_id, academic_year_id)
);

CREATE INDEX student_enrollments_current
  ON student_enrollments(academic_year_id, class_id, status)
  WHERE deleted_at IS NULL;

CREATE TABLE student_photos (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES students(id) ON DELETE RESTRICT,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  content BLOB NOT NULL,
  checksum TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT
);
