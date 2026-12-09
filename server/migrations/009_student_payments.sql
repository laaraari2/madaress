CREATE TABLE student_payments (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  period_key TEXT NOT NULL CHECK (period_key IN ('registration', '09', '10', '11', '12', '01', '02', '03', '04', '05', '06')),
  amount_due REAL NOT NULL DEFAULT 0,
  amount_paid REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'check', 'transfer')),
  receipt_number TEXT NOT NULL DEFAULT '',
  paid_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX student_payments_student_year
  ON student_payments(student_id, academic_year_id, period_key)
  WHERE deleted_at IS NULL;
