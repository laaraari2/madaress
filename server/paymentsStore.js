import { randomUUID } from 'node:crypto'
import { withTransaction } from './database.js'
import { getSettingsSnapshot, SettingsError } from './settingsStore.js'

const VALID_PERIODS = new Set(['registration', '09', '10', '11', '12', '01', '02', '03', '04', '05', '06'])
const VALID_METHODS = new Set(['cash', 'check', 'transfer'])
const VALID_EXPENSE_CATEGORIES = new Set(['salaries', 'utilities', 'rent', 'maintenance', 'supplies', 'transport', 'other'])
const now = () => new Date().toISOString()

function getInstitutionAndYear(db) {
  const institution = db.prepare('SELECT id FROM institutions WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1').get()
  if (!institution) throw new SettingsError('No institution is configured.', 500)
  const year = db.prepare('SELECT id FROM academic_years WHERE institution_id = ? AND is_current = 1 AND deleted_at IS NULL').get(institution.id)
  if (!year) throw new SettingsError('No active academic year is configured.', 500)
  return { institutionId: institution.id, yearId: year.id }
}

function toApiPayment(row) {
  return {
    id: row.id,
    studentId: row.student_id,
    periodKey: row.period_key,
    amountDue: Number(row.amount_due || 0),
    amountPaid: Number(row.amount_paid || 0),
    paymentMethod: row.payment_method,
    receiptNumber: row.receipt_number || '',
    paidAt: row.paid_at,
    notes: row.notes || '',
    createdBy: row.created_by || '',
    createdAt: row.created_at,
  }
}

export function getStudentPayments(db, studentId) {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const student = db.prepare('SELECT id FROM students WHERE id = ? AND institution_id = ? AND deleted_at IS NULL').get(studentId, institutionId)
  if (!student) throw new SettingsError('Student was not found.', 404)

  return db.prepare(`
    SELECT * FROM student_payments
    WHERE student_id = ? AND institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
    ORDER BY paid_at DESC, created_at DESC
  `).all(studentId, institutionId, yearId).map(toApiPayment)
}

export function recordStudentPayment(db, studentId, body, user) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Payment data must be an object.')
  }
  const items = Array.isArray(body.items) ? body.items : []
  if (!items.length) throw new SettingsError('At least one payment period is required.')

  const paymentMethod = VALID_METHODS.has(body.paymentMethod) ? body.paymentMethod : 'cash'
  const receiptNumber = String(body.receiptNumber ?? '').trim().slice(0, 80)
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(String(body.paidAt ?? '')) ? body.paidAt : now().slice(0, 10)
  const notes = String(body.notes ?? '').trim().slice(0, 300)
  const createdBy = String(user?.username || 'admin')

  const validatedItems = items.map((item) => {
    const periodKey = String(item?.periodKey ?? '')
    if (!VALID_PERIODS.has(periodKey)) throw new SettingsError('Invalid payment period.')
    const amountDue = Number(item?.amountDue ?? 0)
    const amountPaid = Number(item?.amountPaid ?? 0)
    if (!Number.isFinite(amountDue) || amountDue < 0) throw new SettingsError('Invalid amount due.')
    if (!Number.isFinite(amountPaid) || amountPaid <= 0) throw new SettingsError('Amount paid must be greater than zero.')
    return { periodKey, amountDue, amountPaid }
  })

  withTransaction(db, () => {
    const { institutionId, yearId } = getInstitutionAndYear(db)
    const student = db.prepare('SELECT id FROM students WHERE id = ? AND institution_id = ? AND deleted_at IS NULL').get(studentId, institutionId)
    if (!student) throw new SettingsError('Student was not found.', 404)

    const timestamp = now()
    const insert = db.prepare(`
      INSERT INTO student_payments (
        id, institution_id, student_id, academic_year_id, period_key, amount_due, amount_paid,
        payment_method, receipt_number, paid_at, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    for (const item of validatedItems) {
      insert.run(
        randomUUID(), institutionId, studentId, yearId, item.periodKey, item.amountDue, item.amountPaid,
        paymentMethod, receiptNumber, paidAt, notes, createdBy, timestamp, timestamp,
      )
    }
  })

  return getStudentPayments(db, studentId)
}

export function deleteStudentPayment(db, studentId, paymentId) {
  withTransaction(db, () => {
    const { institutionId, yearId } = getInstitutionAndYear(db)
    const existing = db.prepare(`
      SELECT id FROM student_payments
      WHERE id = ? AND student_id = ? AND institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
    `).get(paymentId, studentId, institutionId, yearId)
    if (!existing) throw new SettingsError('Payment record was not found.', 404)
    db.prepare('UPDATE student_payments SET deleted_at = ?, updated_at = ? WHERE id = ?')
      .run(now(), now(), paymentId)
  })
  return getStudentPayments(db, studentId)
}

const toMoney = (value) => {
  const num = Number.parseFloat(String(value ?? '').replace(',', '.'))
  return Number.isFinite(num) && num >= 0 ? num : 0
}

function computeStudentPeriodDue(student, periodKey, settings) {
  const regFee = student.registration_type === 'new'
    ? toMoney(settings.pricing?.['institution-registration-fee'])
    : 0
  const tuition = toMoney(settings.pricing?.[JSON.stringify([student.cycle_code, student.level_code])])
  let serviceIds = []
  try {
    const parsed = JSON.parse(student.services_json || '[]')
    if (Array.isArray(parsed)) serviceIds = parsed
  } catch {
    serviceIds = []
  }
  const servicesSum = serviceIds.reduce((sum, key) => sum + toMoney(settings.services?.[key]?.amount), 0)

  const dType = student.discount_type || 'none'
  const dVal = Number(student.discount_value || 0)
  const dScope = student.discount_scope || 'tuition'

  let regNet = regFee
  const monthGross = tuition + servicesSum
  let monthNet = monthGross

  if (dType !== 'none' && dVal > 0) {
    if (dScope === 'tuition') {
      const disc = dType === 'percent' ? tuition * (Math.min(100, dVal) / 100) : Math.min(tuition, dVal)
      monthNet = Math.max(0, monthGross - disc)
    } else if (dScope === 'tuition_and_registration') {
      const mDisc = dType === 'percent' ? tuition * (Math.min(100, dVal) / 100) : Math.min(tuition, dVal)
      const rDisc = dType === 'percent' ? regFee * (Math.min(100, dVal) / 100) : Math.min(regFee, dVal)
      monthNet = Math.max(0, monthGross - mDisc)
      regNet = Math.max(0, regFee - rDisc)
    } else {
      const mDisc = dType === 'percent' ? monthGross * (Math.min(100, dVal) / 100) : Math.min(monthGross, dVal)
      const rDisc = dType === 'percent' ? regFee * (Math.min(100, dVal) / 100) : Math.min(regFee, dVal)
      monthNet = Math.max(0, monthGross - mDisc)
      regNet = Math.max(0, regFee - rDisc)
    }
  }

  return Math.round((periodKey === 'registration' ? regNet : monthNet) * 100) / 100
}

export function getFinanceOverview(db, periodKey = '09', locale = 'ar') {
  const activePeriod = VALID_PERIODS.has(periodKey) ? periodKey : '09'
  const selectedLocale = locale === 'fr' ? 'fr' : 'ar'
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const settings = getSettingsSnapshot(db, selectedLocale)

  const today = now().slice(0, 10)
  const currentMonthPrefix = today.slice(0, 7)

  const paymentRows = db.prepare(`
    SELECT student_payments.*, students.first_name, students.surname, students.massar_number,
      classes.name_ar AS class_name_ar, classes.name_fr AS class_name_fr
    FROM student_payments
    JOIN students ON students.id = student_payments.student_id
    JOIN student_enrollments ON student_enrollments.student_id = students.id
      AND student_enrollments.academic_year_id = student_payments.academic_year_id
      AND student_enrollments.deleted_at IS NULL
    JOIN classes ON classes.id = student_enrollments.class_id
    WHERE student_payments.institution_id = ?
      AND student_payments.academic_year_id = ?
      AND student_payments.deleted_at IS NULL
      AND students.deleted_at IS NULL
    ORDER BY student_payments.paid_at DESC, student_payments.created_at DESC
  `).all(institutionId, yearId)

  let todayTotal = 0
  let monthTotal = 0
  let yearTotal = 0
  const byMethod = { cash: 0, check: 0, transfer: 0 }
  const paidByStudentForPeriod = new Map()

  const payments = paymentRows.map((row) => {
    const paid = Number(row.amount_paid || 0)
    yearTotal += paid
    if (row.paid_at === today) todayTotal += paid
    if (String(row.paid_at || '').startsWith(currentMonthPrefix)) monthTotal += paid
    if (byMethod[row.payment_method] !== undefined) byMethod[row.payment_method] += paid
    if (row.period_key === activePeriod) {
      paidByStudentForPeriod.set(row.student_id, (paidByStudentForPeriod.get(row.student_id) || 0) + paid)
    }
    return {
      ...toApiPayment(row),
      studentName: [row.first_name, row.surname].filter(Boolean).join(' '),
      massarNumber: row.massar_number,
      className: selectedLocale === 'fr' ? row.class_name_fr : row.class_name_ar,
    }
  })

  const enrolledStudents = db.prepare(`
    SELECT students.id, students.first_name, students.surname, students.massar_number, students.phone,
      student_enrollments.class_id, student_enrollments.registration_type, student_enrollments.services_json,
      student_enrollments.discount_type, student_enrollments.discount_value, student_enrollments.discount_scope,
      classes.name_ar AS class_name_ar, classes.name_fr AS class_name_fr,
      levels.code AS level_code, cycles.code AS cycle_code
    FROM students
    JOIN student_enrollments ON student_enrollments.student_id = students.id
    JOIN classes ON classes.id = student_enrollments.class_id
    JOIN levels ON levels.id = classes.level_id
    JOIN cycles ON cycles.id = levels.cycle_id
    WHERE students.institution_id = ? AND students.deleted_at IS NULL
      AND student_enrollments.academic_year_id = ? AND student_enrollments.deleted_at IS NULL
    ORDER BY students.surname COLLATE NOCASE, students.first_name COLLATE NOCASE
  `).all(institutionId, yearId)

  const studentStatuses = enrolledStudents.map((student) => {
    const due = computeStudentPeriodDue(student, activePeriod, settings)
    const paid = Math.round((paidByStudentForPeriod.get(student.id) || 0) * 100) / 100
    const remaining = Math.max(0, Math.round((due - paid) * 100) / 100)
    const status = (due === 0 && paid === 0) ? 'unpaid' : remaining === 0 && paid > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid'
    return {
      studentId: student.id,
      studentName: [student.first_name, student.surname].filter(Boolean).join(' '),
      massarNumber: student.massar_number,
      phone: student.phone || '',
      classId: student.class_id,
      className: selectedLocale === 'fr' ? student.class_name_fr : student.class_name_ar,
      due,
      paid,
      remaining,
      status,
    }
  })

  const expenseRows = db.prepare(`
    SELECT * FROM school_expenses
    WHERE institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
    ORDER BY expense_date DESC, created_at DESC
  `).all(institutionId, yearId)

  let todayExpenses = 0
  let yearExpenses = 0
  const expenses = expenseRows.map((row) => {
    const amt = Number(row.amount || 0)
    yearExpenses += amt
    if (row.expense_date === today) todayExpenses += amt
    return {
      id: row.id,
      category: row.category,
      description: row.description || '',
      amount: amt,
      paymentMethod: row.payment_method,
      expenseDate: row.expense_date,
      reference: row.reference || '',
      createdBy: row.created_by || '',
      createdAt: row.created_at,
    }
  })

  return {
    periodKey: activePeriod,
    summary: {
      todayTotal: Math.round(todayTotal * 100) / 100,
      monthTotal: Math.round(monthTotal * 100) / 100,
      yearTotal: Math.round(yearTotal * 100) / 100,
      todayExpenses: Math.round(todayExpenses * 100) / 100,
      yearExpenses: Math.round(yearExpenses * 100) / 100,
      netBalance: Math.round((yearTotal - yearExpenses) * 100) / 100,
      byMethod: {
        cash: Math.round(byMethod.cash * 100) / 100,
        check: Math.round(byMethod.check * 100) / 100,
        transfer: Math.round(byMethod.transfer * 100) / 100,
      },
    },
    studentStatuses,
    payments,
    expenses,
    classes: settings.classes,
    institutionIdentity: {
      name: selectedLocale === 'ar' ? settings.institution.nameAr : settings.institution.nameFr,
      academicYear: settings.institution.academicYear || '',
      city: settings.institution.city || '',
      phone: settings.institution.phone || '',
      logo: settings.institutionLogo || '',
    },
  }
}

export function recordSchoolExpense(db, body, user) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Expense data must be an object.')
  }
  const category = VALID_EXPENSE_CATEGORIES.has(body.category) ? body.category : 'other'
  const description = String(body.description ?? '').trim().slice(0, 300)
  const amount = Number(body.amount ?? 0)
  if (!Number.isFinite(amount) || amount <= 0) throw new SettingsError('Expense amount must be greater than zero.')
  const paymentMethod = VALID_METHODS.has(body.paymentMethod) ? body.paymentMethod : 'cash'
  const expenseDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.expenseDate ?? '')) ? body.expenseDate : now().slice(0, 10)
  const reference = String(body.reference ?? '').trim().slice(0, 80)
  const createdBy = String(user?.username || 'admin')

  const { institutionId, yearId } = getInstitutionAndYear(db)
  const timestamp = now()
  const id = randomUUID()
  db.prepare(`
    INSERT INTO school_expenses (
      id, institution_id, academic_year_id, category, description, amount,
      payment_method, expense_date, reference, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, institutionId, yearId, category, description, amount, paymentMethod, expenseDate, reference, createdBy, timestamp, timestamp)
  return { id }
}

export function deleteSchoolExpense(db, expenseId) {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const existing = db.prepare(`
    SELECT id FROM school_expenses
    WHERE id = ? AND institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL
  `).get(expenseId, institutionId, yearId)
  if (!existing) throw new SettingsError('Expense record was not found.', 404)
  db.prepare('UPDATE school_expenses SET deleted_at = ?, updated_at = ? WHERE id = ?')
    .run(now(), now(), expenseId)
  return { id: expenseId }
}
