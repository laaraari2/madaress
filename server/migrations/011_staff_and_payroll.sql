CREATE TABLE staff_members (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('teacher_permanent', 'teacher_hourly', 'administrator', 'driver', 'bus_assistant', 'agent')),
  role_title TEXT NOT NULL DEFAULT '',
  cin TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  hire_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  salary_type TEXT NOT NULL DEFAULT 'monthly' CHECK (salary_type IN ('monthly', 'hourly')),
  base_salary REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'check', 'transfer')),
  bank_rib TEXT NOT NULL DEFAULT '',
  cnss_number TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX staff_members_institution
  ON staff_members(institution_id, category, full_name)
  WHERE deleted_at IS NULL;

CREATE TABLE staff_documents (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'missing' CHECK (status IN ('received', 'missing')),
  file_name TEXT NOT NULL DEFAULT '',
  file_data TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX staff_documents_staff
  ON staff_documents(staff_id)
  WHERE deleted_at IS NULL;

CREATE TABLE staff_absences (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  absence_date TEXT NOT NULL,
  absence_type TEXT NOT NULL DEFAULT 'unjustified' CHECK (absence_type IN ('justified', 'unjustified', 'late')),
  hours_missed REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX staff_absences_staff
  ON staff_absences(institution_id, academic_year_id, staff_id, absence_date)
  WHERE deleted_at IS NULL;

CREATE TABLE staff_monthly_hours (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  hours_worked REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(institution_id, academic_year_id, staff_id, period_key)
);

CREATE TABLE staff_payroll_entries (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  staff_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  entry_type TEXT NOT NULL DEFAULT 'salary' CHECK (entry_type IN ('salary', 'advance')),
  hours_worked REAL NOT NULL DEFAULT 0,
  hourly_rate REAL NOT NULL DEFAULT 0,
  gross_amount REAL NOT NULL DEFAULT 0,
  amount_paid REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'check', 'transfer')),
  paid_at TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  expense_id TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX staff_payroll_year_period
  ON staff_payroll_entries(institution_id, academic_year_id, period_key, staff_id)
  WHERE deleted_at IS NULL;
