ALTER TABLE student_absences
  ADD COLUMN slot_index INTEGER CHECK (slot_index IS NULL OR slot_index BETWEEN 1 AND 8);

CREATE UNIQUE INDEX student_absences_lesson
  ON student_absences(institution_id, academic_year_id, student_id, absence_date, slot_index)
  WHERE slot_index IS NOT NULL AND deleted_at IS NULL;
