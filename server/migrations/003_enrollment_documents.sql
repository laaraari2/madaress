ALTER TABLE student_enrollments
  ADD COLUMN registration_type TEXT NOT NULL DEFAULT 'unassigned'
  CHECK (registration_type IN ('unassigned', 'new', 'renewal'));

CREATE TABLE enrollment_document_requirements (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  level_id TEXT NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
  registration_type TEXT NOT NULL CHECK (registration_type IN ('new', 'renewal')),
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  CHECK (length(trim(name_ar)) > 0 AND length(trim(name_fr)) > 0)
);

CREATE INDEX enrollment_document_requirements_active
  ON enrollment_document_requirements(institution_id, level_id, registration_type, sort_order)
  WHERE is_active = 1 AND deleted_at IS NULL;

CREATE TABLE student_enrollment_documents (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  enrollment_id TEXT NOT NULL REFERENCES student_enrollments(id) ON DELETE RESTRICT,
  requirement_id TEXT NOT NULL REFERENCES enrollment_document_requirements(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('missing', 'received')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_version INTEGER NOT NULL DEFAULT 1 CHECK (sync_version > 0),
  deleted_at TEXT,
  UNIQUE (enrollment_id, requirement_id)
);

CREATE INDEX student_enrollment_documents_enrollment
  ON student_enrollment_documents(enrollment_id, status)
  WHERE deleted_at IS NULL;
