import crypto from 'node:crypto'
import { SettingsError, getSettingsSnapshot } from './settingsStore.js'

export const STAFF_CATEGORIES = [
  'teacher_permanent',
  'teacher_hourly',
  'administrator',
  'driver',
  'bus_assistant',
  'agent',
]

export const PAYROLL_PERIODS = ['09', '10', '11', '12', '01', '02', '03', '04', '05', '06', '07', '08']

const PERIOD_NAMES_AR = {
  '09': 'شتنبر',
  '10': 'أكتوبر',
  '11': 'نونبر',
  '12': 'دجنبر',
  '01': 'يناير',
  '02': 'فبراير',
  '03': 'مارس',
  '04': 'أبريل',
  '05': 'ماي',
  '06': 'يونيو',
  '07': 'يوليوز',
  '08': 'غشت',
}

const STANDARD_DOCS = [
  { type: 'cin_copy', label: 'نسخة البطاقة الوطنية (CIN)' },
  { type: 'contract', label: 'عقد العمل' },
  { type: 'diploma', label: 'الشهادة أو الدبلوم' },
  { type: 'medical_cert', label: 'الشهادة الطبية' },
  { type: 'criminal_record', label: 'السجل العدلي / حسن السيرة' },
]

function now() {
  return new Date().toISOString()
}

function getInstitutionAndYear(db) {
  const institution = db.prepare('SELECT id FROM institutions WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1').get()
  if (!institution) throw new SettingsError('No active institution found.', 404)
  const year = db.prepare(
    'SELECT id FROM academic_years WHERE institution_id = ? AND is_current = 1 AND deleted_at IS NULL LIMIT 1',
  ).get(institution.id)
  if (!year) throw new SettingsError('No active academic year found.', 404)
  return { institutionId: institution.id, yearId: year.id }
}

function requireText(value, field, max = 160) {
  const text = String(value ?? '').trim()
  if (!text) throw new SettingsError(`${field} is required.`)
  return text.slice(0, max)
}

function optionalText(value, max = 200) {
  return String(value ?? '').trim().slice(0, max)
}

function toMoney(value) {
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) return 0
  return Math.round(num * 100) / 100
}

function sanitizeDetails(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const clean = {}
  for (const [key, val] of Object.entries(raw)) {
    if (key === 'assignments' && Array.isArray(val)) {
      clean.assignments = val
        .filter((item) => item && typeof item === 'object' && item.classId)
        .slice(0, 40)
        .map((item) => ({
          classId: String(item.classId).trim().slice(0, 80),
          className: String(item.className || '').trim().slice(0, 80),
          hours: toMoney(item.hours),
        }))
    } else if (typeof key === 'string' && key.length <= 40 && val !== undefined && val !== null) {
      clean[key] = String(val).trim().slice(0, 140)
    }
  }
  return clean
}

function parseDetails(jsonStr) {
  if (!jsonStr) return {}
  try {
    const parsed = JSON.parse(jsonStr)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function toApiStaff(row, role = 'director') {
  const hideFinancials = role === 'secretary'
  return {
    id: row.id,
    fullName: row.full_name,
    category: row.category,
    roleTitle: row.role_title || '',
    details: parseDetails(row.details_json),
    cin: row.cin || '',
    phone: row.phone || '',
    hireDate: row.hire_date || '',
    status: row.status || 'active',
    salaryType: hideFinancials ? null : row.salary_type,
    baseSalary: hideFinancials ? null : Number(row.base_salary || 0),
    paymentMethod: hideFinancials ? null : row.payment_method,
    bankRib: hideFinancials ? '' : (row.bank_rib || ''),
    cnssNumber: hideFinancials ? '' : (row.cnss_number || ''),
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toApiDocument(row) {
  return {
    id: row.id,
    staffId: row.staff_id,
    documentType: row.document_type,
    label: row.label,
    status: row.status,
    fileName: row.file_name || '',
    fileData: row.file_data || '',
    notes: row.notes || '',
    updatedAt: row.updated_at,
  }
}

function toApiAbsence(row) {
  return {
    id: row.id,
    staffId: row.staff_id,
    absenceDate: row.absence_date,
    absenceType: row.absence_type,
    hoursMissed: Number(row.hours_missed || 0),
    notes: row.notes || '',
    createdBy: row.created_by || '',
    createdAt: row.created_at,
  }
}

function toApiPayrollEntry(row) {
  return {
    id: row.id,
    staffId: row.staff_id,
    staffName: row.full_name || '',
    category: row.category || '',
    roleTitle: row.role_title || '',
    periodKey: row.period_key,
    entryType: row.entry_type,
    hoursWorked: Number(row.hours_worked || 0),
    hourlyRate: Number(row.hourly_rate || 0),
    grossAmount: Number(row.gross_amount || 0),
    amountPaid: Number(row.amount_paid || 0),
    paymentMethod: row.payment_method,
    paidAt: row.paid_at,
    reference: row.reference || '',
    notes: row.notes || '',
    createdBy: row.created_by || '',
    createdAt: row.created_at,
  }
}

export function listStaff(db, role = 'director', locale = 'ar') {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const selectedLocale = locale === 'fr' ? 'fr' : 'ar'
  const settings = getSettingsSnapshot(db, selectedLocale)

  const rows = db.prepare(`
    SELECT * FROM staff_members
    WHERE institution_id = ? AND deleted_at IS NULL
    ORDER BY full_name COLLATE NOCASE
  `).all(institutionId)

  const docCounts = db.prepare(`
    SELECT staff_id,
      COUNT(*) AS total_docs,
      SUM(CASE WHEN status = 'received' THEN 1 ELSE 0 END) AS received_docs
    FROM staff_documents
    WHERE institution_id = ? AND deleted_at IS NULL
    GROUP BY staff_id
  `).all(institutionId)
  const docMap = new Map(docCounts.map((d) => [d.staff_id, d]))

  const absenceCounts = db.prepare(`
    SELECT staff_id, COUNT(*) AS absence_count
    FROM staff_absences
    WHERE institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
    GROUP BY staff_id
  `).all(institutionId, yearId)
  const absMap = new Map(absenceCounts.map((a) => [a.staff_id, a.absence_count]))

  return {
    staff: rows.map((row) => {
      const dc = docMap.get(row.id)
      return {
        ...toApiStaff(row, role),
        totalDocs: Number(dc?.total_docs || 0),
        receivedDocs: Number(dc?.received_docs || 0),
        absenceCount: Number(absMap.get(row.id) || 0),
      }
    }),
    classes: settings.classes || [],
    subjects: settings.subjects || [],
    institutionIdentity: {
      name: selectedLocale === 'ar' ? settings.institution.nameAr : settings.institution.nameFr,
      academicYear: settings.institution.academicYear || '',
      city: settings.institution.city || '',
      phone: settings.institution.phone || '',
      logo: settings.institutionLogo || '',
    },
  }
}

export function createStaffMember(db, body, role = 'director') {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Staff data must be an object.')
  }
  const { institutionId } = getInstitutionAndYear(db)
  const fullName = requireText(body.fullName, 'Full name', 140)
  const category = String(body.category || '').trim()
  if (!STAFF_CATEGORIES.includes(category)) {
    throw new SettingsError('Invalid staff category.')
  }

  const salaryType = category === 'teacher_hourly' ? 'hourly' : 'monthly'
  const baseSalary = role === 'secretary' ? 0 : toMoney(body.baseSalary)
  const paymentMethod = ['cash', 'check', 'transfer'].includes(body.paymentMethod) ? body.paymentMethod : 'cash'
  const status = body.status === 'inactive' ? 'inactive' : 'active'

  const detailsJson = JSON.stringify(sanitizeDetails(body.details))

  const id = crypto.randomUUID()
  const timestamp = now()

  db.exec('BEGIN')
  try {
    db.prepare(`
      INSERT INTO staff_members (
        id, institution_id, full_name, category, role_title, details_json, cin, phone, hire_date, status,
        salary_type, base_salary, payment_method, bank_rib, cnss_number, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      institutionId,
      fullName,
      category,
      optionalText(body.roleTitle, 120),
      detailsJson,
      optionalText(body.cin, 40),
      optionalText(body.phone, 40),
      optionalText(body.hireDate, 20),
      status,
      salaryType,
      baseSalary,
      paymentMethod,
      role === 'secretary' ? '' : optionalText(body.bankRib, 64),
      role === 'secretary' ? '' : optionalText(body.cnssNumber, 40),
      optionalText(body.notes, 300),
      timestamp,
      timestamp,
    )

    const docsToSeed = [...STANDARD_DOCS]
    if (category === 'driver') {
      docsToSeed.push({ type: 'driving_license', label: 'رخصة السياقة (الصنف D)' })
    }
    const insertDoc = db.prepare(`
      INSERT INTO staff_documents (
        id, institution_id, staff_id, document_type, label, status, file_name, file_data, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'missing', '', '', '', ?, ?)
    `)
    for (const doc of docsToSeed) {
      insertDoc.run(crypto.randomUUID(), institutionId, id, doc.type, doc.label, timestamp, timestamp)
    }

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  const created = db.prepare('SELECT * FROM staff_members WHERE id = ?').get(id)
  return toApiStaff(created, role)
}

export function updateStaffMember(db, staffId, body, role = 'director') {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Staff data must be an object.')
  }
  const { institutionId } = getInstitutionAndYear(db)
  const existing = db.prepare(
    'SELECT * FROM staff_members WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).get(staffId, institutionId)
  if (!existing) throw new SettingsError('Staff member not found.', 404)

  const fullName = requireText(body.fullName, 'Full name', 140)
  const category = String(body.category || existing.category).trim()
  if (!STAFF_CATEGORIES.includes(category)) {
    throw new SettingsError('Invalid staff category.')
  }
  const status = body.status === 'inactive' ? 'inactive' : 'active'
  const salaryType = category === 'teacher_hourly' ? 'hourly' : 'monthly'

  const baseSalary = role === 'secretary' ? existing.base_salary : toMoney(body.baseSalary)
  const paymentMethod = role === 'secretary'
    ? existing.payment_method
    : (['cash', 'check', 'transfer'].includes(body.paymentMethod) ? body.paymentMethod : existing.payment_method)
  const bankRib = role === 'secretary' ? existing.bank_rib : optionalText(body.bankRib, 64)
  const cnssNumber = role === 'secretary' ? existing.cnss_number : optionalText(body.cnssNumber, 40)

  const detailsJson = body.details !== undefined
    ? JSON.stringify(sanitizeDetails(body.details))
    : (existing.details_json || '{}')

  const timestamp = now()
  db.prepare(`
    UPDATE staff_members
    SET full_name = ?, category = ?, role_title = ?, details_json = ?, cin = ?, phone = ?, hire_date = ?, status = ?,
        salary_type = ?, base_salary = ?, payment_method = ?, bank_rib = ?, cnss_number = ?, notes = ?,
        updated_at = ?
    WHERE id = ? AND institution_id = ?
  `).run(
    fullName,
    category,
    optionalText(body.roleTitle, 120),
    detailsJson,
    optionalText(body.cin, 40),
    optionalText(body.phone, 40),
    optionalText(body.hireDate, 20),
    status,
    salaryType,
    baseSalary,
    paymentMethod,
    bankRib,
    cnssNumber,
    optionalText(body.notes, 300),
    timestamp,
    staffId,
    institutionId,
  )

  const updated = db.prepare('SELECT * FROM staff_members WHERE id = ?').get(staffId)
  return toApiStaff(updated, role)
}

export function deleteStaffMember(db, staffId) {
  const { institutionId } = getInstitutionAndYear(db)
  const timestamp = now()
  const result = db.prepare(
    'UPDATE staff_members SET deleted_at = ?, updated_at = ? WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).run(timestamp, timestamp, staffId, institutionId)
  if (!result.changes) throw new SettingsError('Staff member not found.', 404)
  return { ok: true }
}

export function importStaffMembers(db, rows, role = 'director') {
  if (!Array.isArray(rows)) throw new SettingsError('rows must be an array.')
  if (rows.length > 500) throw new SettingsError('Too many rows in import.')
  const { institutionId } = getInstitutionAndYear(db)

  const existingRows = db.prepare(
    'SELECT full_name, cin FROM staff_members WHERE institution_id = ? AND deleted_at IS NULL',
  ).all(institutionId)
  const existingKeys = new Set(
    existingRows.map((r) => `${String(r.full_name || '').trim().toLowerCase()}|${String(r.cin || '').trim().toLowerCase()}`),
  )

  let createdCount = 0
  let skippedCount = 0

  for (const row of rows) {
    if (!row || typeof row !== 'object') {
      skippedCount += 1
      continue
    }
    const fullName = String(row.fullName || '').trim().slice(0, 140)
    if (!fullName) {
      skippedCount += 1
      continue
    }
    const cin = String(row.cin || '').trim().slice(0, 40)
    const key = `${fullName.toLowerCase()}|${cin.toLowerCase()}`
    if (existingKeys.has(key)) {
      skippedCount += 1
      continue
    }
    existingKeys.add(key)

    const permText = String(row.permanentStatus || row.category || '').toLowerCase()
    const isHourly = permText.includes('غير قار') || permText.includes('vacataire') || permText.includes('hourly')
    const category = isHourly ? 'teacher_hourly' : 'teacher_permanent'
    const subject = String(row.subject || '').trim().slice(0, 100)
    const teacherLevel = String(row.levelGroup || row.cycle || '').trim().slice(0, 80)
    const roleTitle = [subject, teacherLevel].filter(Boolean).join(' — ')

    createStaffMember(db, {
      fullName,
      category,
      roleTitle,
      cin,
      phone: String(row.phone || '').trim().slice(0, 40),
      hireDate: String(row.hireDate || '').trim().slice(0, 20),
      status: 'active',
      baseSalary: 0,
      details: {
        subject,
        cycle: teacherLevel,
        degree: String(row.degree || '').trim().slice(0, 120),
        address: String(row.address || '').trim().slice(0, 140),
        email: String(row.email || '').trim().slice(0, 120),
      },
    }, role)
    createdCount += 1
  }

  return { createdCount, skippedCount }
}

export function getStaffProfile(db, staffId, role = 'director') {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const member = db.prepare(
    'SELECT * FROM staff_members WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).get(staffId, institutionId)
  if (!member) throw new SettingsError('Staff member not found.', 404)

  const documents = db.prepare(`
    SELECT * FROM staff_documents
    WHERE staff_id = ? AND institution_id = ? AND deleted_at IS NULL
    ORDER BY created_at
  `).all(staffId, institutionId).map(toApiDocument)

  const absences = db.prepare(`
    SELECT * FROM staff_absences
    WHERE staff_id = ? AND institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
    ORDER BY absence_date DESC, created_at DESC
  `).all(staffId, institutionId, yearId).map(toApiAbsence)

  let payrollEntries = []
  if (role !== 'secretary') {
    payrollEntries = db.prepare(`
      SELECT staff_payroll_entries.*, staff_members.full_name, staff_members.category, staff_members.role_title
      FROM staff_payroll_entries
      JOIN staff_members ON staff_members.id = staff_payroll_entries.staff_id
      WHERE staff_payroll_entries.staff_id = ?
        AND staff_payroll_entries.institution_id = ?
        AND staff_payroll_entries.academic_year_id = ?
        AND staff_payroll_entries.deleted_at IS NULL
      ORDER BY staff_payroll_entries.paid_at DESC, staff_payroll_entries.created_at DESC
    `).all(staffId, institutionId, yearId).map(toApiPayrollEntry)
  }

  return {
    member: toApiStaff(member, role),
    documents,
    absences,
    payrollEntries,
  }
}

export function upsertStaffDocument(db, staffId, body) {
  const { institutionId } = getInstitutionAndYear(db)
  const member = db.prepare(
    'SELECT id FROM staff_members WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).get(staffId, institutionId)
  if (!member) throw new SettingsError('Staff member not found.', 404)

  const timestamp = now()
  const status = body.status === 'received' ? 'received' : 'missing'
  const fileName = optionalText(body.fileName, 200)
  const fileData = typeof body.fileData === 'string' ? body.fileData : ''
  const notes = optionalText(body.notes, 300)

  if (body.id) {
    db.prepare(`
      UPDATE staff_documents
      SET label = COALESCE(NULLIF(?, ''), label),
          status = ?, file_name = ?, file_data = ?, notes = ?, updated_at = ?
      WHERE id = ? AND staff_id = ? AND institution_id = ? AND deleted_at IS NULL
    `).run(optionalText(body.label, 120), status, fileName, fileData, notes, timestamp, body.id, staffId, institutionId)
  } else {
    const label = requireText(body.label, 'Document label', 120)
    db.prepare(`
      INSERT INTO staff_documents (
        id, institution_id, staff_id, document_type, label, status, file_name, file_data, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      institutionId,
      staffId,
      optionalText(body.documentType, 60) || 'other',
      label,
      status,
      fileName,
      fileData,
      notes,
      timestamp,
      timestamp,
    )
  }

  return db.prepare(`
    SELECT * FROM staff_documents
    WHERE staff_id = ? AND institution_id = ? AND deleted_at IS NULL
    ORDER BY created_at
  `).all(staffId, institutionId).map(toApiDocument)
}

export function deleteStaffDocument(db, staffId, docId) {
  const { institutionId } = getInstitutionAndYear(db)
  const timestamp = now()
  db.prepare(
    'UPDATE staff_documents SET deleted_at = ?, updated_at = ? WHERE id = ? AND staff_id = ? AND institution_id = ?',
  ).run(timestamp, timestamp, docId, staffId, institutionId)

  return db.prepare(`
    SELECT * FROM staff_documents
    WHERE staff_id = ? AND institution_id = ? AND deleted_at IS NULL
    ORDER BY created_at
  `).all(staffId, institutionId).map(toApiDocument)
}

export function recordStaffAbsence(db, staffId, body, user) {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const member = db.prepare(
    'SELECT id FROM staff_members WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).get(staffId, institutionId)
  if (!member) throw new SettingsError('Staff member not found.', 404)

  const absenceDate = requireText(body.absenceDate, 'Absence date', 20)
  const absenceType = ['justified', 'unjustified', 'late'].includes(body.absenceType) ? body.absenceType : 'unjustified'
  const rawSlot = body.slotIndex
  const slotIndex = rawSlot !== undefined && rawSlot !== null && rawSlot !== '' ? Number(rawSlot) : null
  const hoursMissed = slotIndex ? 1 : toMoney(body.hoursMissed)
  const notes = optionalText(body.notes, 300)
  const timestamp = now()

  if (slotIndex !== null && Number.isInteger(slotIndex)) {
    db.prepare(`
      UPDATE staff_absences
      SET deleted_at = ?, updated_at = ?
      WHERE institution_id = ? AND academic_year_id = ? AND staff_id = ? AND absence_date = ?
        AND (slot_index = ? OR slot_index IS NULL) AND deleted_at IS NULL
    `).run(timestamp, timestamp, institutionId, yearId, staffId, absenceDate, slotIndex)
  } else {
    db.prepare(`
      UPDATE staff_absences
      SET deleted_at = ?, updated_at = ?
      WHERE institution_id = ? AND academic_year_id = ? AND staff_id = ? AND absence_date = ? AND deleted_at IS NULL
    `).run(timestamp, timestamp, institutionId, yearId, staffId, absenceDate)
  }

  db.prepare(`
    INSERT INTO staff_absences (
      id, institution_id, academic_year_id, staff_id, absence_date, slot_index, absence_type, hours_missed, notes, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    institutionId,
    yearId,
    staffId,
    absenceDate,
    slotIndex,
    absenceType,
    hoursMissed,
    notes,
    user?.id || '',
    timestamp,
    timestamp,
  )

  return db.prepare(`
    SELECT * FROM staff_absences
    WHERE staff_id = ? AND institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
    ORDER BY absence_date DESC, created_at DESC
  `).all(staffId, institutionId, yearId).map(toApiAbsence)
}

export function deleteStaffAbsence(db, staffId, absenceId) {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const timestamp = now()
  db.prepare(
    'UPDATE staff_absences SET deleted_at = ?, updated_at = ? WHERE id = ? AND staff_id = ? AND institution_id = ?',
  ).run(timestamp, timestamp, absenceId, staffId, institutionId)

  return db.prepare(`
    SELECT * FROM staff_absences
    WHERE staff_id = ? AND institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
    ORDER BY absence_date DESC, created_at DESC
  `).all(staffId, institutionId, yearId).map(toApiAbsence)
}

export function setMonthlyHours(db, staffId, periodKey, hoursWorked) {
  if (!PAYROLL_PERIODS.includes(periodKey)) throw new SettingsError('Invalid payroll period.')
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const member = db.prepare(
    'SELECT id FROM staff_members WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).get(staffId, institutionId)
  if (!member) throw new SettingsError('Staff member not found.', 404)

  const hours = toMoney(hoursWorked)
  const timestamp = now()
  db.prepare(`
    INSERT INTO staff_monthly_hours (id, institution_id, academic_year_id, staff_id, period_key, hours_worked, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(institution_id, academic_year_id, staff_id, period_key)
    DO UPDATE SET hours_worked = excluded.hours_worked, updated_at = excluded.updated_at
  `).run(crypto.randomUUID(), institutionId, yearId, staffId, periodKey, hours, timestamp)

  return { ok: true, hoursWorked: hours }
}

export function getPayrollOverview(db, periodKey = '09', locale = 'ar') {
  const activePeriod = PAYROLL_PERIODS.includes(periodKey) ? periodKey : '09'
  const selectedLocale = locale === 'fr' ? 'fr' : 'ar'
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const settings = getSettingsSnapshot(db, selectedLocale)

  const staffRows = db.prepare(`
    SELECT * FROM staff_members
    WHERE institution_id = ? AND deleted_at IS NULL AND status = 'active'
    ORDER BY full_name COLLATE NOCASE
  `).all(institutionId)

  const hoursRows = db.prepare(`
    SELECT staff_id, hours_worked FROM staff_monthly_hours
    WHERE institution_id = ? AND academic_year_id = ? AND period_key = ?
  `).all(institutionId, yearId, activePeriod)
  const hoursMap = new Map(hoursRows.map((h) => [h.staff_id, Number(h.hours_worked || 0)]))

  // Auto-compute monthly attended hours from timetable_slots minus staff_absences for hourly teachers
  const yearRow = db.prepare('SELECT starts_on, ends_on FROM academic_years WHERE id = ?').get(yearId)
  const startYear = Number.parseInt(String(yearRow?.starts_on || '').slice(0, 4), 10) || new Date().getFullYear()
  const endYear = Number.parseInt(String(yearRow?.ends_on || '').slice(0, 4), 10) || (startYear + 1)
  const monthNum = Number.parseInt(activePeriod, 10)
  const calYear = monthNum >= 9 ? startYear : endYear
  const daysInMonth = new Date(Date.UTC(calYear, monthNum, 0)).getUTCDate()
  const weekdayCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dow = new Date(Date.UTC(calYear, monthNum - 1, d)).getUTCDay()
    if (dow >= 1 && dow <= 6) weekdayCounts[dow] += 1
  }

  const slotHoursRows = db.prepare(`
    SELECT teacher_id, day_of_week, COUNT(DISTINCT slot_index) AS daily_hours
    FROM timetable_slots
    WHERE institution_id = ? AND academic_year_id = ? AND teacher_id != ''
    GROUP BY teacher_id, day_of_week
  `).all(institutionId, yearId)

  const scheduledMonthHours = new Map()
  for (const r of slotHoursRows) {
    const occurrences = weekdayCounts[Number(r.day_of_week)] || 0
    scheduledMonthHours.set(
      r.teacher_id,
      (scheduledMonthHours.get(r.teacher_id) || 0) + Number(r.daily_hours || 0) * occurrences,
    )
  }

  const monthPrefix = `${calYear}-${activePeriod}-`
  const missedMonthRows = db.prepare(`
    SELECT staff_id, SUM(hours_missed) AS missed
    FROM staff_absences
    WHERE institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
      AND absence_type != 'late' AND absence_date LIKE ?
    GROUP BY staff_id
  `).all(institutionId, yearId, `${monthPrefix}%`)
  const missedMonthMap = new Map(missedMonthRows.map((r) => [r.staff_id, Number(r.missed || 0)]))

  const entryRows = db.prepare(`
    SELECT staff_payroll_entries.*, staff_members.full_name, staff_members.category, staff_members.role_title
    FROM staff_payroll_entries
    JOIN staff_members ON staff_members.id = staff_payroll_entries.staff_id
    WHERE staff_payroll_entries.institution_id = ?
      AND staff_payroll_entries.academic_year_id = ?
      AND staff_payroll_entries.period_key = ?
      AND staff_payroll_entries.deleted_at IS NULL
    ORDER BY staff_payroll_entries.paid_at DESC, staff_payroll_entries.created_at DESC
  `).all(institutionId, yearId, activePeriod)

  const paidByStaff = new Map()
  for (const e of entryRows) {
    const prev = paidByStaff.get(e.staff_id) || { advances: 0, salaries: 0 }
    if (e.entry_type === 'advance') prev.advances += Number(e.amount_paid || 0)
    else prev.salaries += Number(e.amount_paid || 0)
    paidByStaff.set(e.staff_id, prev)
  }

  let totalGross = 0
  let totalPaid = 0
  let totalRemaining = 0

  const rows = staffRows.map((s) => {
    const isHourly = s.salary_type === 'hourly' || s.category === 'teacher_hourly'
    const rate = Number(s.base_salary || 0)
    const autoHours = Math.max(0, Math.round(((scheduledMonthHours.get(s.id) || 0) - (missedMonthMap.get(s.id) || 0)) * 100) / 100)
    const hoursWorked = isHourly ? (hoursMap.has(s.id) ? hoursMap.get(s.id) : autoHours) : 0
    const grossDue = isHourly ? Math.round(rate * hoursWorked * 100) / 100 : rate
    const sums = paidByStaff.get(s.id) || { advances: 0, salaries: 0 }
    const paid = Math.round((sums.advances + sums.salaries) * 100) / 100
    const remaining = Math.max(0, Math.round((grossDue - paid) * 100) / 100)
    const status = (grossDue === 0 && paid === 0) ? 'unpaid' : remaining === 0 && paid > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid'

    totalGross += grossDue
    totalPaid += paid
    totalRemaining += remaining

    return {
      staffId: s.id,
      fullName: s.full_name,
      category: s.category,
      roleTitle: s.role_title || '',
      phone: s.phone || '',
      salaryType: isHourly ? 'hourly' : 'monthly',
      baseSalary: rate,
      hoursWorked,
      grossDue,
      advancesPaid: Math.round(sums.advances * 100) / 100,
      salaryPaid: Math.round(sums.salaries * 100) / 100,
      totalPaid: paid,
      remaining,
      status,
      paymentMethod: s.payment_method || 'cash',
      bankRib: s.bank_rib || '',
    }
  })

  return {
    periodKey: activePeriod,
    kpis: {
      totalGross: Math.round(totalGross * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      totalRemaining: Math.round(totalRemaining * 100) / 100,
      staffCount: rows.length,
    },
    rows,
    entries: entryRows.map(toApiPayrollEntry),
    classes: settings.classes || [],
    subjects: settings.subjects || [],
    institutionIdentity: {
      name: selectedLocale === 'ar' ? settings.institution.nameAr : settings.institution.nameFr,
      academicYear: settings.institution.academicYear || '',
      city: settings.institution.city || '',
      phone: settings.institution.phone || '',
      logo: settings.institutionLogo || '',
    },
  }
}

export function recordPayrollEntry(db, body, user) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Payroll data must be an object.')
  }
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const staffId = requireText(body.staffId, 'Staff member')
  const periodKey = String(body.periodKey || '').trim()
  if (!PAYROLL_PERIODS.includes(periodKey)) throw new SettingsError('Invalid payroll period.')

  const member = db.prepare(
    'SELECT * FROM staff_members WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).get(staffId, institutionId)
  if (!member) throw new SettingsError('Staff member not found.', 404)

  const entryType = body.entryType === 'advance' ? 'advance' : 'salary'
  const amountPaid = toMoney(body.amountPaid)
  if (amountPaid <= 0) throw new SettingsError('Amount paid must be greater than zero.')

  const paymentMethod = ['cash', 'check', 'transfer'].includes(body.paymentMethod) ? body.paymentMethod : 'cash'
  const paidAt = requireText(body.paidAt || now().slice(0, 10), 'Payment date', 20)
  const reference = optionalText(body.reference, 80)
  const notes = optionalText(body.notes, 300)

  const isHourly = member.salary_type === 'hourly' || member.category === 'teacher_hourly'
  const hourlyRate = Number(member.base_salary || 0)
  const hoursWorked = isHourly ? toMoney(body.hoursWorked) : 0
  const grossAmount = isHourly ? Math.round(hourlyRate * hoursWorked * 100) / 100 : hourlyRate

  const timestamp = now()
  const entryId = crypto.randomUUID()
  const expenseId = crypto.randomUUID()
  const periodAr = PERIOD_NAMES_AR[periodKey] || periodKey
  const expenseDesc = entryType === 'advance'
    ? `تسبيق راتب (${periodAr}) — ${member.full_name}`
    : `راتب شهر ${periodAr} — ${member.full_name}`

  db.exec('BEGIN')
  try {
    if (isHourly && body.hoursWorked !== undefined) {
      db.prepare(`
        INSERT INTO staff_monthly_hours (id, institution_id, academic_year_id, staff_id, period_key, hours_worked, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(institution_id, academic_year_id, staff_id, period_key)
        DO UPDATE SET hours_worked = excluded.hours_worked, updated_at = excluded.updated_at
      `).run(crypto.randomUUID(), institutionId, yearId, staffId, periodKey, hoursWorked, timestamp)
    }

    // Automatically log salary/advance as a school expense in Finance
    db.prepare(`
      INSERT INTO school_expenses (
        id, institution_id, academic_year_id, category, description, amount, payment_method, expense_date, reference, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, 'salaries', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      expenseId,
      institutionId,
      yearId,
      expenseDesc,
      amountPaid,
      paymentMethod,
      paidAt,
      reference,
      user?.id || '',
      timestamp,
      timestamp,
    )

    db.prepare(`
      INSERT INTO staff_payroll_entries (
        id, institution_id, academic_year_id, staff_id, period_key, entry_type,
        hours_worked, hourly_rate, gross_amount, amount_paid, payment_method, paid_at,
        reference, expense_id, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entryId,
      institutionId,
      yearId,
      staffId,
      periodKey,
      entryType,
      hoursWorked,
      hourlyRate,
      grossAmount,
      amountPaid,
      paymentMethod,
      paidAt,
      reference,
      expenseId,
      notes,
      user?.id || '',
      timestamp,
      timestamp,
    )

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  return { id: entryId, expenseId }
}

export function deletePayrollEntry(db, entryId) {
  const { institutionId } = getInstitutionAndYear(db)
  const existing = db.prepare(
    'SELECT * FROM staff_payroll_entries WHERE id = ? AND institution_id = ? AND deleted_at IS NULL',
  ).get(entryId, institutionId)
  if (!existing) throw new SettingsError('Payroll entry not found.', 404)

  const timestamp = now()
  db.exec('BEGIN')
  try {
    db.prepare(
      'UPDATE staff_payroll_entries SET deleted_at = ?, updated_at = ? WHERE id = ?',
    ).run(timestamp, timestamp, entryId)
    if (existing.expense_id) {
      db.prepare(
        'UPDATE school_expenses SET deleted_at = ?, updated_at = ? WHERE id = ? AND institution_id = ?',
      ).run(timestamp, timestamp, existing.expense_id, institutionId)
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return { ok: true }
}
