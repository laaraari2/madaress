ALTER TABLE student_enrollments ADD COLUMN discount_type TEXT NOT NULL DEFAULT 'none' CHECK (discount_type IN ('none', 'percent', 'fixed'));
ALTER TABLE student_enrollments ADD COLUMN discount_value REAL NOT NULL DEFAULT 0;
ALTER TABLE student_enrollments ADD COLUMN discount_scope TEXT NOT NULL DEFAULT 'tuition' CHECK (discount_scope IN ('tuition', 'tuition_and_registration', 'all'));
ALTER TABLE student_enrollments ADD COLUMN discount_reason TEXT NOT NULL DEFAULT '';
