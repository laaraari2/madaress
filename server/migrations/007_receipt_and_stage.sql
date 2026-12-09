ALTER TABLE student_enrollments ADD COLUMN receipt_number TEXT NOT NULL DEFAULT '';
ALTER TABLE student_enrollments ADD COLUMN profile_completed INTEGER NOT NULL DEFAULT 1 CHECK (profile_completed IN (0, 1));
