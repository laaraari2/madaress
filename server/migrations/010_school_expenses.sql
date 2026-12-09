CREATE TABLE school_expenses (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  category TEXT NOT NULL CHECK (category IN ('salaries', 'utilities', 'rent', 'maintenance', 'supplies', 'transport', 'other')),
  description TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'check', 'transfer')),
  expense_date TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX school_expenses_year
  ON school_expenses(institution_id, academic_year_id, expense_date)
  WHERE deleted_at IS NULL;
