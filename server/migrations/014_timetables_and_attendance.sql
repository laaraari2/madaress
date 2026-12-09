CREATE TABLE timetable_slots (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  slot_index INTEGER NOT NULL CHECK (slot_index BETWEEN 1 AND 8),
  subject_id TEXT NOT NULL DEFAULT '',
  subject_name TEXT NOT NULL DEFAULT '',
  teacher_id TEXT NOT NULL DEFAULT '',
  teacher_name TEXT NOT NULL DEFAULT '',
  room TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(institution_id, academic_year_id, class_id, day_of_week, slot_index)
);

CREATE INDEX timetable_slots_teacher
  ON timetable_slots(institution_id, academic_year_id, teacher_id, day_of_week, slot_index);

CREATE TABLE student_absences (
  id TEXT PRIMARY KEY,
  institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE RESTRICT,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  absence_date TEXT NOT NULL,
  period_slot TEXT NOT NULL DEFAULT 'full_day' CHECK (period_slot IN ('morning', 'afternoon', 'full_day')),
  absence_type TEXT NOT NULL DEFAULT 'unjustified' CHECK (absence_type IN ('justified', 'unjustified', 'late')),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX student_absences_date
  ON student_absences(institution_id, academic_year_id, absence_date, class_id)
  WHERE deleted_at IS NULL;
