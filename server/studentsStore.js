import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { checksum, withTransaction, writeOutbox } from './database.js'
import { SettingsError } from './settingsStore.js'

const MAX_PHOTO_BYTES = 2 * 1024 * 1024
const now = () => new Date().toISOString()
const normalize = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
  .trim()
  .replace(/\s+/g, ' ')
  .toLocaleLowerCase()

const requireText = (value, label, maxLength, { allowEmpty = true } = {}) => {
  if (value === undefined || value === null) value = ''
  if (typeof value !== 'string' || value.length > maxLength) throw new SettingsError(`${label} is invalid.`)
  const text = value.trim()
  if (!allowEmpty && !text) throw new SettingsError(`${label} is required.`)
  return text
}

function getInstitution(db) {
  const institution = db.prepare('SELECT * FROM institutions WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1').get()
  if (!institution) throw new SettingsError('No institution is configured.', 500)
  return institution
}

function currentYear(db, institutionId) {
  const year = db.prepare(`
    SELECT * FROM academic_years
    WHERE institution_id = ? AND is_current = 1 AND deleted_at IS NULL
  `).get(institutionId)
  if (!year) throw new SettingsError('No active academic year is configured.', 500)
  return year
}

function validateStudent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new SettingsError('Student data must be an object.')
  const registrationType = input.registrationType === undefined ? 'new' : input.registrationType
  if (!['new', 'renewal', 'unassigned'].includes(registrationType)) {
    throw new SettingsError('Registration type must be new or renewal.')
  }
  const serviceIds = Array.isArray(input.serviceIds)
    ? [...new Set(input.serviceIds.map((item) => requireText(item, 'Service', 80)).filter(Boolean))].slice(0, 20)
    : []
  const documentStatuses = input.documentStatuses && typeof input.documentStatuses === 'object' && !Array.isArray(input.documentStatuses)
    ? Object.fromEntries(
        Object.entries(input.documentStatuses)
          .filter(([key, val]) => typeof key === 'string' && key.trim() && ['missing', 'received'].includes(val))
          .map(([key, val]) => [key.trim(), val]),
      )
    : {}
  const standardDocuments = input.standardDocuments && typeof input.standardDocuments === 'object' && !Array.isArray(input.standardDocuments)
    ? input.standardDocuments
    : {}
  const profileCompleted = input.profileCompleted === undefined ? true : Boolean(input.profileCompleted)
  const rawMassar = requireText(input.massarNumber, 'Massar number', 40, { allowEmpty: !profileCompleted })
  const massarNumber = rawMassar || `TEMP-${randomUUID().slice(0, 6).toUpperCase()}`
  const receiptNumber = requireText(input.receiptNumber, 'Receipt number', 80)
  const discountType = ['none', 'percent', 'fixed'].includes(input.discountType) ? input.discountType : 'none'
  const rawDiscountVal = Number(input.discountValue ?? 0)
  const discountValue = Number.isFinite(rawDiscountVal) && rawDiscountVal >= 0 ? rawDiscountVal : 0
  if (discountType === 'percent' && discountValue > 100) {
    throw new SettingsError('Percentage discount cannot exceed 100%.')
  }
  const discountScope = ['tuition', 'tuition_and_registration', 'all'].includes(input.discountScope)
    ? input.discountScope
    : 'tuition'
  const discountReason = requireText(input.discountReason, 'Discount reason', 150)
  const student = {
    massarNumber,
    surname: requireText(input.surname, 'Surname', 150),
    firstName: requireText(input.firstName, 'First name', 150),
    gender: requireText(input.gender, 'Gender', 40),
    birthDate: requireText(input.birthDate, 'Date of birth', 10),
    birthPlace: requireText(input.birthPlace, 'Place of birth', 150),
    fatherName: requireText(input.fatherName, 'Father name', 200),
    phone: requireText(input.phone, 'Phone number', 40),
    emergencyPhone: requireText(input.emergencyPhone, 'Emergency phone', 40),
    address: requireText(input.address, 'Address', 250),
    notes: requireText(input.notes, 'Notes', 600),
    classId: requireText(input.classId, 'Class', 80, { allowEmpty: false }),
    status: input.status === 'pending' ? 'pending' : 'active',
    registrationType,
    receiptNumber,
    profileCompleted,
    discountType,
    discountValue: discountType === 'none' ? 0 : discountValue,
    discountScope,
    discountReason: discountType === 'none' ? '' : discountReason,
    serviceIds,
    documentStatuses,
    standardDocuments,
  }
  if (!student.surname && !student.firstName) throw new SettingsError('At least one student name is required.')
  if (student.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(student.birthDate)) {
    throw new SettingsError('Date of birth must use YYYY-MM-DD format.')
  }
  return student
}

function getClassForYear(db, institutionId, yearId, classId) {
  const schoolClass = db.prepare(`
    SELECT classes.id, classes.name_ar, classes.name_fr
    FROM classes
    JOIN class_years ON class_years.class_id = classes.id
    WHERE classes.id = ? AND classes.institution_id = ?
      AND classes.is_active = 1 AND classes.deleted_at IS NULL
      AND class_years.academic_year_id = ? AND class_years.is_active = 1 AND class_years.deleted_at IS NULL
  `).get(classId, institutionId, yearId)
  if (!schoolClass) throw new SettingsError('Selected class is not active for the current academic year.', 409)
  return schoolClass
}

function parseServiceIds(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

function parseStandardDocuments(raw) {
  try {
    const parsed = JSON.parse(raw || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function toApiStudent(row, locale) {
  return {
    id: row.id,
    createdAt: row.created_at,
    massarNumber: row.massar_number,
    surname: row.surname,
    firstName: row.first_name,
    gender: row.gender,
    birthDate: row.birth_date,
    birthPlace: row.birth_place,
    fatherName: row.father_name,
    phone: row.phone,
    emergencyPhone: row.emergency_phone || '',
    address: row.address || '',
    notes: row.notes || '',
    classId: row.class_id,
    levelId: row.level_id || '',
    className: locale === 'fr' ? row.class_name_fr : row.class_name_ar,
    status: row.status,
    registrationType: row.registration_type,
    receiptNumber: row.receipt_number || '',
    profileCompleted: row.profile_completed !== 0,
    discountType: row.discount_type || 'none',
    discountValue: Number(row.discount_value || 0),
    discountScope: row.discount_scope || 'tuition',
    discountReason: row.discount_reason || '',
    serviceIds: parseServiceIds(row.services_json),
    standardDocuments: parseStandardDocuments(row.standard_documents_json),
    requiredDocumentsCount: Number(row.required_document_count || 0),
    missingDocumentsCount: Number(row.missing_document_count || 0),
    hasPhoto: Boolean(row.photo_id),
  }
}

const studentSelect = `
  SELECT students.*, student_enrollments.class_id, student_enrollments.status, student_enrollments.registration_type,
    student_enrollments.receipt_number, student_enrollments.profile_completed,
    student_enrollments.discount_type, student_enrollments.discount_value,
    student_enrollments.discount_scope, student_enrollments.discount_reason,
    student_enrollments.services_json, student_enrollments.standard_documents_json,
    classes.level_id, classes.name_ar AS class_name_ar, classes.name_fr AS class_name_fr,
    (SELECT COUNT(*) FROM enrollment_document_requirements
      WHERE institution_id = students.institution_id AND level_id = classes.level_id
        AND registration_type = student_enrollments.registration_type
        AND is_active = 1 AND deleted_at IS NULL) AS required_document_count,
    (SELECT COUNT(*) FROM enrollment_document_requirements AS requirements
      LEFT JOIN student_enrollment_documents AS received_documents
        ON received_documents.requirement_id = requirements.id
        AND received_documents.enrollment_id = student_enrollments.id
        AND received_documents.deleted_at IS NULL
      WHERE requirements.institution_id = students.institution_id
        AND requirements.level_id = classes.level_id
        AND requirements.registration_type = student_enrollments.registration_type
        AND requirements.is_active = 1 AND requirements.deleted_at IS NULL
        AND COALESCE(received_documents.status, 'missing') = 'missing') AS missing_document_count,
    student_photos.id AS photo_id
  FROM students
  JOIN student_enrollments ON student_enrollments.student_id = students.id
  JOIN classes ON classes.id = student_enrollments.class_id
  LEFT JOIN student_photos ON student_photos.student_id = students.id AND student_photos.deleted_at IS NULL
`

export function getStudents(db, locale = 'ar') {
  const institution = getInstitution(db)
  const year = currentYear(db, institution.id)
  return db.prepare(`
    ${studentSelect}
    WHERE students.institution_id = ? AND students.deleted_at IS NULL
      AND student_enrollments.academic_year_id = ? AND student_enrollments.deleted_at IS NULL
    ORDER BY students.surname COLLATE NOCASE, students.first_name COLLATE NOCASE, students.massar_number
  `).all(institution.id, year.id).map((row) => toApiStudent(row, locale === 'fr' ? 'fr' : 'ar'))
}

export function getStudent(db, studentId, locale = 'ar') {
  const institution = getInstitution(db)
  const year = currentYear(db, institution.id)
  const student = db.prepare(`
    ${studentSelect}
    WHERE students.id = ? AND students.institution_id = ? AND students.deleted_at IS NULL
      AND student_enrollments.academic_year_id = ? AND student_enrollments.deleted_at IS NULL
  `).get(studentId, institution.id, year.id)
  if (!student) throw new SettingsError('Student was not found.', 404)
  return toApiStudent(student, locale === 'fr' ? 'fr' : 'ar')
}

export function getStudentProfile(db, studentId, locale = 'ar') {
  const selectedLocale = locale === 'fr' ? 'fr' : 'ar'
  const student = getStudent(db, studentId, selectedLocale)
  const institution = getInstitution(db)
  const year = currentYear(db, institution.id)
  const enrollment = db.prepare(`
    SELECT student_enrollments.id, student_enrollments.registration_type, classes.level_id
    FROM student_enrollments
    JOIN classes ON classes.id = student_enrollments.class_id
    WHERE student_enrollments.student_id = ? AND student_enrollments.academic_year_id = ?
      AND student_enrollments.deleted_at IS NULL
  `).get(studentId, year.id)
  if (!enrollment) throw new SettingsError('Student was not found.', 404)

  const documentChecklist = db.prepare(`
    SELECT requirements.id, requirements.name_ar, requirements.name_fr,
      COALESCE(student_documents.status, 'missing') AS status
    FROM enrollment_document_requirements AS requirements
    LEFT JOIN student_enrollment_documents AS student_documents
      ON student_documents.requirement_id = requirements.id
      AND student_documents.enrollment_id = ? AND student_documents.deleted_at IS NULL
    WHERE requirements.institution_id = ? AND requirements.level_id = ?
      AND requirements.registration_type = ?
      AND requirements.is_active = 1 AND requirements.deleted_at IS NULL
    ORDER BY requirements.sort_order, requirements.name_ar
  `).all(enrollment.id, institution.id, enrollment.level_id, enrollment.registration_type)
    .map((requirement) => ({
      requirementId: requirement.id,
      name: selectedLocale === 'fr' ? requirement.name_fr : requirement.name_ar,
      nameAr: requirement.name_ar,
      nameFr: requirement.name_fr,
      status: requirement.status,
    }))

  return {
    ...student,
    documentChecklist,
    requiredDocumentsCount: documentChecklist.length,
    missingDocumentsCount: documentChecklist.filter((document) => document.status === 'missing').length,
  }
}

export function setStudentDocumentStatus(db, studentId, requirementId, status, locale = 'ar') {
  if (!['missing', 'received'].includes(status)) throw new SettingsError('Document status is invalid.')
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const enrollment = db.prepare(`
      SELECT student_enrollments.id, student_enrollments.registration_type, classes.level_id
      FROM student_enrollments
      JOIN students ON students.id = student_enrollments.student_id
      JOIN classes ON classes.id = student_enrollments.class_id
      WHERE students.id = ? AND students.institution_id = ? AND students.deleted_at IS NULL
        AND student_enrollments.academic_year_id = ? AND student_enrollments.deleted_at IS NULL
    `).get(studentId, institution.id, year.id)
    if (!enrollment) throw new SettingsError('Student was not found.', 404)
    const requirement = db.prepare(`
      SELECT id FROM enrollment_document_requirements
      WHERE id = ? AND institution_id = ? AND level_id = ? AND registration_type = ?
        AND is_active = 1 AND deleted_at IS NULL
    `).get(requirementId, institution.id, enrollment.level_id, enrollment.registration_type)
    if (!requirement) throw new SettingsError('Document requirement was not found for this enrollment.', 404)

    const existing = db.prepare(`
      SELECT * FROM student_enrollment_documents
      WHERE enrollment_id = ? AND requirement_id = ?
    `).get(enrollment.id, requirement.id)
    if (existing && existing.status === status && existing.deleted_at === null) return

    const timestamp = now()
    if (existing) {
      db.prepare(`
        UPDATE student_enrollment_documents
        SET status = ?, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1
        WHERE id = ?
      `).run(status, timestamp, existing.id)
      writeOutbox(db, institution.id, 'student_enrollment_document', existing.id, 'upsert', existing.sync_version, {
        enrollmentId: enrollment.id,
        requirementId: requirement.id,
        status,
      })
    } else {
      const id = randomUUID()
      db.prepare(`
        INSERT INTO student_enrollment_documents (
          id, institution_id, enrollment_id, requirement_id, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, institution.id, enrollment.id, requirement.id, status, timestamp, timestamp)
      writeOutbox(db, institution.id, 'student_enrollment_document', id, 'upsert', null, {
        enrollmentId: enrollment.id,
        requirementId: requirement.id,
        status,
      })
    }
  })
  return getStudentProfile(db, studentId, locale)
}

function readDuplicateKeys(db, institutionId, yearId) {
  const records = db.prepare(`
    SELECT students.id, students.massar_number, students.surname, students.first_name, student_enrollments.class_id
    FROM students
    JOIN student_enrollments ON student_enrollments.student_id = students.id
    WHERE students.institution_id = ? AND students.deleted_at IS NULL
      AND student_enrollments.academic_year_id = ? AND student_enrollments.deleted_at IS NULL
  `).all(institutionId, yearId)
  return new Map(records.map((row) => [
    JSON.stringify([normalize(row.massar_number), row.class_id, normalize(row.surname), normalize(row.first_name)]),
    row.id,
  ]))
}

function makeDuplicateKey(student, classId) {
  return JSON.stringify([
    normalize(student.massarNumber),
    classId,
    normalize(student.surname),
    normalize(student.firstName),
  ])
}

function saveEnrollmentDocuments(db, institutionId, enrollmentId, levelId, registrationType, documentStatuses) {
  const entries = Object.entries(documentStatuses || {})
  if (!entries.length || !['new', 'renewal'].includes(registrationType)) return
  const validRequirements = new Set(
    db.prepare(`
      SELECT id FROM enrollment_document_requirements
      WHERE institution_id = ? AND level_id = ? AND registration_type = ?
        AND is_active = 1 AND deleted_at IS NULL
    `).all(institutionId, levelId, registrationType).map((row) => row.id),
  )
  const timestamp = now()
  for (const [requirementId, status] of entries) {
    if (!validRequirements.has(requirementId)) continue
    const existing = db.prepare(`
      SELECT * FROM student_enrollment_documents
      WHERE enrollment_id = ? AND requirement_id = ?
    `).get(enrollmentId, requirementId)
    if (existing) {
      db.prepare(`
        UPDATE student_enrollment_documents
        SET status = ?, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1
        WHERE id = ?
      `).run(status, timestamp, existing.id)
      writeOutbox(db, institutionId, 'student_enrollment_document', existing.id, 'upsert', existing.sync_version, {
        enrollmentId, requirementId, status,
      })
    } else {
      const docId = randomUUID()
      db.prepare(`
        INSERT INTO student_enrollment_documents (
          id, institution_id, enrollment_id, requirement_id, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(docId, institutionId, enrollmentId, requirementId, status, timestamp, timestamp)
      writeOutbox(db, institutionId, 'student_enrollment_document', docId, 'upsert', null, {
        enrollmentId, requirementId, status,
      })
    }
  }
}

function insertStudent(db, institution, year, student) {
  const classRecord = getClassForYear(db, institution.id, year.id, student.classId)
  const classRow = db.prepare('SELECT level_id FROM classes WHERE id = ?').get(classRecord.id)
  const studentId = randomUUID()
  const enrollmentId = randomUUID()
  const timestamp = now()
  const servicesJson = JSON.stringify(student.serviceIds || [])
  const standardDocsJson = JSON.stringify(student.standardDocuments || {})
  db.prepare(`
    INSERT INTO students (
      id, institution_id, massar_number, surname, first_name, gender, birth_date, birth_place,
      father_name, phone, emergency_phone, address, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    studentId, institution.id, student.massarNumber, student.surname, student.firstName, student.gender,
    student.birthDate, student.birthPlace, student.fatherName, student.phone,
    student.emergencyPhone, student.address, student.notes, timestamp, timestamp,
  )
  db.prepare(`
    INSERT INTO student_enrollments (
      id, student_id, class_id, academic_year_id, status, registration_type, receipt_number, profile_completed,
      discount_type, discount_value, discount_scope, discount_reason,
      services_json, standard_documents_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    enrollmentId, studentId, classRecord.id, year.id, student.status, student.registrationType,
    student.receiptNumber, student.profileCompleted ? 1 : 0,
    student.discountType, student.discountValue, student.discountScope, student.discountReason,
    servicesJson, standardDocsJson, timestamp, timestamp,
  )
  if (classRow?.level_id) {
    saveEnrollmentDocuments(db, institution.id, enrollmentId, classRow.level_id, student.registrationType, student.documentStatuses)
  }
  writeOutbox(db, institution.id, 'student', studentId, 'upsert', null, {
    massarNumber: student.massarNumber,
    surname: student.surname,
    firstName: student.firstName,
    gender: student.gender,
    birthDate: student.birthDate,
    birthPlace: student.birthPlace,
    fatherName: student.fatherName,
    phone: student.phone,
    emergencyPhone: student.emergencyPhone,
    address: student.address,
    notes: student.notes,
  })
  writeOutbox(db, institution.id, 'student_enrollment', enrollmentId, 'upsert', null, {
    studentId,
    classId: classRecord.id,
    academicYearId: year.id,
    status: student.status,
    registrationType: student.registrationType,
    serviceIds: student.serviceIds || [],
  })
  return studentId
}

export function createStudent(db, body, locale = 'ar') {
  const student = validateStudent(body)
  let studentId
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const classRecord = getClassForYear(db, institution.id, year.id, student.classId)
    const duplicates = readDuplicateKeys(db, institution.id, year.id)
    const key = makeDuplicateKey(student, classRecord.id)
    if (duplicates.has(key)) throw new SettingsError('This student is already enrolled in this class.', 409)
    studentId = insertStudent(db, institution, year, student)
  })
  return getStudent(db, studentId, locale)
}

export function updateStudent(db, studentId, body, locale = 'ar', { preserveDiscounts = false } = {}) {
  const student = validateStudent(body)
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const existing = db.prepare(`
      SELECT students.*, student_enrollments.id AS enrollment_id, student_enrollments.class_id,
        student_enrollments.status AS enrollment_status, students.sync_version AS student_version,
        student_enrollments.sync_version AS enrollment_version,
        student_enrollments.discount_type, student_enrollments.discount_value,
        student_enrollments.discount_scope, student_enrollments.discount_reason
      FROM students
      JOIN student_enrollments ON student_enrollments.student_id = students.id
      WHERE students.id = ? AND students.institution_id = ? AND students.deleted_at IS NULL
        AND student_enrollments.academic_year_id = ? AND student_enrollments.deleted_at IS NULL
    `).get(studentId, institution.id, year.id)
    if (!existing) throw new SettingsError('Student was not found.', 404)
    const classRecord = getClassForYear(db, institution.id, year.id, student.classId)
    const duplicates = readDuplicateKeys(db, institution.id, year.id)
    const duplicateId = duplicates.get(makeDuplicateKey(student, classRecord.id))
    if (duplicateId && duplicateId !== studentId) throw new SettingsError('This student is already enrolled in this class.', 409)
    const timestamp = now()
    const classRow = db.prepare('SELECT level_id FROM classes WHERE id = ?').get(classRecord.id)
    const servicesJson = JSON.stringify(student.serviceIds || [])
    const standardDocsJson = JSON.stringify(student.standardDocuments || {})
    db.prepare(`
      UPDATE students SET massar_number = ?, surname = ?, first_name = ?, gender = ?, birth_date = ?,
        birth_place = ?, father_name = ?, phone = ?, emergency_phone = ?, address = ?, notes = ?,
        updated_at = ?, sync_version = sync_version + 1
      WHERE id = ?
    `).run(
      student.massarNumber, student.surname, student.firstName, student.gender, student.birthDate,
      student.birthPlace, student.fatherName, student.phone, student.emergencyPhone, student.address, student.notes,
      timestamp, studentId,
    )
    const nextDiscountType = preserveDiscounts ? existing.discount_type : student.discountType
    const nextDiscountValue = preserveDiscounts ? existing.discount_value : student.discountValue
    const nextDiscountScope = preserveDiscounts ? existing.discount_scope : student.discountScope
    const nextDiscountReason = preserveDiscounts ? existing.discount_reason : student.discountReason
    db.prepare(`
      UPDATE student_enrollments SET class_id = ?, status = ?, registration_type = ?, receipt_number = ?,
        profile_completed = ?, discount_type = ?, discount_value = ?, discount_scope = ?, discount_reason = ?,
        services_json = ?, standard_documents_json = ?, updated_at = ?, sync_version = sync_version + 1
      WHERE id = ?
    `).run(
      classRecord.id, student.status, student.registrationType, student.receiptNumber,
      student.profileCompleted ? 1 : 0,
      nextDiscountType, nextDiscountValue, nextDiscountScope, nextDiscountReason,
      servicesJson, standardDocsJson, timestamp, existing.enrollment_id,
    )
    if (classRow?.level_id) {
      saveEnrollmentDocuments(db, institution.id, existing.enrollment_id, classRow.level_id, student.registrationType, student.documentStatuses)
    }
    writeOutbox(db, institution.id, 'student', studentId, 'upsert', existing.student_version, student)
    writeOutbox(db, institution.id, 'student_enrollment', existing.enrollment_id, 'upsert', existing.enrollment_version, {
      studentId,
      classId: classRecord.id,
      academicYearId: year.id,
      status: student.status,
      registrationType: student.registrationType,
      serviceIds: student.serviceIds || [],
    })
  })
  return getStudent(db, studentId, locale)
}

export function deleteStudent(db, studentId) {
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const existing = db.prepare(`
      SELECT students.id, students.sync_version AS student_version,
        student_enrollments.id AS enrollment_id,
        student_enrollments.sync_version AS enrollment_version
      FROM students
      JOIN student_enrollments ON student_enrollments.student_id = students.id
      WHERE students.id = ? AND students.institution_id = ? AND students.deleted_at IS NULL
        AND student_enrollments.academic_year_id = ? AND student_enrollments.deleted_at IS NULL
    `).get(studentId, institution.id, year.id)
    if (!existing) throw new SettingsError('Student was not found.', 404)
    const photo = db.prepare(`
      SELECT id, sync_version FROM student_photos
      WHERE student_id = ? AND deleted_at IS NULL
    `).get(studentId)
    const timestamp = now()
    db.prepare(`
      UPDATE students SET deleted_at = ?, updated_at = ?, sync_version = sync_version + 1
      WHERE id = ?
    `).run(timestamp, timestamp, studentId)
    db.prepare(`
      UPDATE student_enrollments SET deleted_at = ?, updated_at = ?, sync_version = sync_version + 1
      WHERE id = ?
    `).run(timestamp, timestamp, existing.enrollment_id)
    if (photo) {
      db.prepare(`
        UPDATE student_photos SET deleted_at = ?, updated_at = ?, sync_version = sync_version + 1
        WHERE id = ?
      `).run(timestamp, timestamp, photo.id)
      writeOutbox(db, institution.id, 'student_photo', photo.id, 'delete', photo.sync_version, null)
    }
    writeOutbox(db, institution.id, 'student', studentId, 'delete', existing.student_version, null)
    writeOutbox(db, institution.id, 'student_enrollment', existing.enrollment_id, 'delete', existing.enrollment_version, null)
  })
  return { id: studentId }
}

export function importStudents(db, body, locale = 'ar') {
  if (!body || typeof body !== 'object' || !Array.isArray(body.students)) throw new SettingsError('Students must be an array.')
  if (body.students.length > 5000) throw new SettingsError('The import contains too many students.')
  const rows = body.students.map(validateStudent)
  const importedIds = []
  let duplicates = 0
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const existingKeys = readDuplicateKeys(db, institution.id, year.id)
    for (const student of rows) {
      const classRecord = getClassForYear(db, institution.id, year.id, student.classId)
      const key = makeDuplicateKey(student, classRecord.id)
      if (existingKeys.has(key)) {
        duplicates += 1
        continue
      }
      const id = insertStudent(db, institution, year, student)
      importedIds.push(id)
      existingKeys.set(key, id)
    }
  })
  return {
    imported: importedIds.map((id) => getStudent(db, id, locale)),
    duplicates,
  }
}

export function saveStudentPhoto(db, studentId, body, locale = 'ar') {
  if (!body || typeof body !== 'object' || typeof body.dataUrl !== 'string') throw new SettingsError('Photo data must be an image data URL.')
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(body.dataUrl)
  if (!match) throw new SettingsError('Photo must be a PNG, JPEG, or WebP image.')
  const [, mimeType, encoded] = match
  const content = Buffer.from(encoded, 'base64')
  if (!content.length || content.length > MAX_PHOTO_BYTES) throw new SettingsError('Student photo must not exceed 2 MiB.')
  const digest = checksum(content)
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const existing = db.prepare('SELECT id FROM students WHERE id = ? AND institution_id = ? AND deleted_at IS NULL')
      .get(studentId, institution.id)
    if (!existing) throw new SettingsError('Student was not found.', 404)
    const existingPhoto = db.prepare('SELECT * FROM student_photos WHERE student_id = ?').get(studentId)
    const timestamp = now()
    if (existingPhoto) {
      if (existingPhoto.checksum === digest && existingPhoto.deleted_at === null) return
      db.prepare(`
        UPDATE student_photos SET mime_type = ?, content = ?, checksum = ?, deleted_at = NULL,
          updated_at = ?, sync_version = sync_version + 1
        WHERE id = ?
      `).run(mimeType, content, digest, timestamp, existingPhoto.id)
      writeOutbox(db, institution.id, 'student_photo', existingPhoto.id, 'upsert', existingPhoto.sync_version, {
        studentId, mimeType, checksum: digest, dataUrl: body.dataUrl,
      })
    } else {
      const id = randomUUID()
      db.prepare(`
        INSERT INTO student_photos (id, student_id, mime_type, content, checksum, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, studentId, mimeType, content, digest, timestamp, timestamp)
      writeOutbox(db, institution.id, 'student_photo', id, 'upsert', null, {
        studentId, mimeType, checksum: digest, dataUrl: body.dataUrl,
      })
    }
  })
  return getStudent(db, studentId, locale)
}

export function getStudentPhoto(db, studentId) {
  const institution = getInstitution(db)
  const photo = db.prepare(`
    SELECT student_photos.mime_type, student_photos.content
    FROM student_photos JOIN students ON students.id = student_photos.student_id
    WHERE student_photos.student_id = ? AND students.institution_id = ?
      AND students.deleted_at IS NULL AND student_photos.deleted_at IS NULL
  `).get(studentId, institution.id)
  if (!photo) throw new SettingsError('Student photo was not found.', 404)
  return { mimeType: photo.mime_type, content: Buffer.from(photo.content) }
}
