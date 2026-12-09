import crypto from 'node:crypto'
import { SettingsError, getSettingsSnapshot } from './settingsStore.js'
import { withTransaction } from './database.js'

function now() {
  return new Date().toISOString()
}

function dayOfWeekForDate(date) {
  const parsed = new Date(`${date}T00:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date
    ? null
    : parsed.getUTCDay()
}

function getTimetableSlotLabel(slotIndex, schedule) {
  const period = schedule?.periods?.find((item) => item.id === slotIndex)
  return period?.start && period?.end ? `${period.start} - ${period.end}` : `H${slotIndex}`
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

function toApiSlot(row) {
  return {
    id: row.id,
    classId: row.class_id,
    className: row.class_name || '',
    dayOfWeek: Number(row.day_of_week),
    slotIndex: Number(row.slot_index),
    subjectId: row.subject_id || '',
    subjectName: row.subject_name || '',
    teacherId: row.teacher_id || '',
    teacherName: row.teacher_name || '',
    room: row.room || '',
    lessonGroupId: row.lesson_group_id || '',
  }
}

function getLessonGroup(db, institutionId, yearId, selectedSlot) {
  const slots = selectedSlot.lesson_group_id
    ? db.prepare(`
      SELECT * FROM timetable_slots
      WHERE institution_id = ? AND academic_year_id = ? AND lesson_group_id = ?
      ORDER BY day_of_week, slot_index
    `).all(institutionId, yearId, selectedSlot.lesson_group_id)
    : [selectedSlot]
  if (slots.length > 2 || slots.some((slot, index) => (
    slot.day_of_week !== selectedSlot.day_of_week
    || index > 0 && slot.slot_index !== slots[index - 1].slot_index + 1
  ))) {
    throw new SettingsError('The scheduled lesson group is invalid.', 409)
  }
  return slots
}

function assertTimetableDestination(schedule, dayOfWeek, slotIndex, durationPeriods) {
  if (!schedule.days.includes(dayOfWeek) || slotIndex + durationPeriods - 1 > schedule.periodCount) {
    throw new SettingsError('The selected day or time slot is not active in the timetable settings.')
  }
}

function assertTimetableDestinationIsFree(db, {
  institutionId, yearId, classId, dayOfWeek, slotIndex, durationPeriods, teacherId, sourceSlots,
}) {
  const sourceIds = new Set(sourceSlots.map((slot) => slot.id))
  for (let offset = 0; offset < durationPeriods; offset += 1) {
    const targetSlotIndex = slotIndex + offset
    const classConflict = db.prepare(`
      SELECT id FROM timetable_slots
      WHERE institution_id = ? AND academic_year_id = ? AND class_id = ?
        AND day_of_week = ? AND slot_index = ?
    `).get(institutionId, yearId, classId, dayOfWeek, targetSlotIndex)
    if (classConflict && !sourceIds.has(classConflict.id)) {
      throw new SettingsError('The target time already has a lesson for this class.', 409)
    }

    if (teacherId) {
      const teacherConflict = db.prepare(`
        SELECT classes.name_ar
        FROM timetable_slots
        JOIN classes ON classes.id = timetable_slots.class_id
        WHERE timetable_slots.institution_id = ?
          AND timetable_slots.academic_year_id = ?
          AND timetable_slots.teacher_id = ?
          AND timetable_slots.day_of_week = ?
          AND timetable_slots.slot_index = ?
          AND timetable_slots.class_id != ?
        LIMIT 1
      `).get(institutionId, yearId, teacherId, dayOfWeek, targetSlotIndex, classId)
      if (teacherConflict) {
        throw new SettingsError(
          `الأستاذ(ة) مبرمج(ة) في قسم آخر (${teacherConflict.name_ar}) في نفس التوقيت!`,
          409,
        )
      }
    }
  }
}

export function getTimetableOverview(db, { classId = '', teacherId = '', locale = 'ar' } = {}) {
  const selectedLocale = locale === 'fr' ? 'fr' : 'ar'
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const settings = getSettingsSnapshot(db, selectedLocale)

  const teachers = db.prepare(`
    SELECT id, full_name, category, role_title, details_json
    FROM staff_members
    WHERE institution_id = ? AND deleted_at IS NULL AND status = 'active'
      AND category IN ('teacher_permanent', 'teacher_hourly')
    ORDER BY full_name COLLATE NOCASE
  `).all(institutionId).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    category: row.category,
    roleTitle: row.role_title || '',
  }))

  let sql = `
    SELECT timetable_slots.*,
      ${selectedLocale === 'fr' ? 'classes.name_fr' : 'classes.name_ar'} AS class_name
    FROM timetable_slots
    JOIN classes ON classes.id = timetable_slots.class_id
    WHERE timetable_slots.institution_id = ?
      AND timetable_slots.academic_year_id = ?
  `
  const params = [institutionId, yearId]
  if (classId) {
    sql += ' AND timetable_slots.class_id = ?'
    params.push(classId)
  } else if (teacherId) {
    sql += ' AND timetable_slots.teacher_id = ?'
    params.push(teacherId)
  }
  sql += ' ORDER BY timetable_slots.day_of_week, timetable_slots.slot_index'

  const slots = db.prepare(sql).all(...params).map(toApiSlot)

  return {
    slots,
    classes: settings.classes || [],
    subjects: settings.subjects || [],
    teachers,
    timetableSchedule: settings.timetableSchedule,
    institutionIdentity: {
      name: selectedLocale === 'ar' ? settings.institution.nameAr : settings.institution.nameFr,
      academicYear: settings.institution.academicYear || '',
      city: settings.institution.city || '',
      phone: settings.institution.phone || '',
      logo: settings.institutionLogo || '',
    },
  }
}

export function upsertTimetableSlot(db, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Timetable slot data must be an object.')
  }
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const classId = String(body.classId || '').trim()
  const dayOfWeek = Number(body.dayOfWeek)
  const slotIndex = Number(body.slotIndex)
  const durationPeriods = Number(body.durationPeriods ?? 1)
  const sourceSlotId = String(body.sourceSlotId || '').trim()
  if (!classId) throw new SettingsError('Class is required.')
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 6) throw new SettingsError('Invalid day of week.')
  if (!Number.isInteger(slotIndex) || slotIndex < 1 || slotIndex > 8) throw new SettingsError('Invalid time slot.')
  if (![1, 2].includes(durationPeriods)) throw new SettingsError('Lesson duration is invalid.')
  const timetableSchedule = getSettingsSnapshot(db, 'ar').timetableSchedule
  assertTimetableDestination(timetableSchedule, dayOfWeek, slotIndex, durationPeriods)

  const subjectId = String(body.subjectId || '').trim().slice(0, 80)
  const subjectName = String(body.subjectName || '').trim().slice(0, 120)
  const teacherId = String(body.teacherId || '').trim().slice(0, 80)
  const teacherName = String(body.teacherName || '').trim().slice(0, 140)
  const room = String(body.room || '').trim().slice(0, 60)

  if (!subjectName && !teacherId) {
    throw new SettingsError('Subject or teacher is required.')
  }

  const timestamp = now()
  withTransaction(db, () => {
    const selectedSlot = sourceSlotId
      ? db.prepare(`
        SELECT * FROM timetable_slots
        WHERE id = ? AND institution_id = ? AND academic_year_id = ? AND class_id = ?
      `).get(sourceSlotId, institutionId, yearId, classId)
      : null
    if (sourceSlotId && !selectedSlot) throw new SettingsError('The scheduled lesson was not found.', 404)
    const sourceSlots = selectedSlot ? getLessonGroup(db, institutionId, yearId, selectedSlot) : []
    assertTimetableDestinationIsFree(db, {
      institutionId, yearId, classId, dayOfWeek, slotIndex, durationPeriods, teacherId, sourceSlots,
    })

    if (sourceSlots.length) {
      db.prepare(`
        DELETE FROM timetable_slots
        WHERE institution_id = ? AND academic_year_id = ? AND id IN (${sourceSlots.map(() => '?').join(', ')})
      `).run(institutionId, yearId, ...sourceSlots.map((slot) => slot.id))
    }

    const lessonGroupId = durationPeriods === 2
      ? sourceSlots[0]?.lesson_group_id || crypto.randomUUID()
      : ''
    const insertSlot = db.prepare(`
      INSERT INTO timetable_slots (
        id, institution_id, academic_year_id, class_id, day_of_week, slot_index,
        subject_id, subject_name, teacher_id, teacher_name, room, created_at, updated_at, lesson_group_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    for (let offset = 0; offset < durationPeriods; offset += 1) {
      const previousSlot = sourceSlots[offset]
      insertSlot.run(
        previousSlot?.id || crypto.randomUUID(),
        institutionId,
        yearId,
        classId,
        dayOfWeek,
        slotIndex + offset,
        subjectId,
        subjectName,
        teacherId,
        teacherName,
        room,
        previousSlot?.created_at || timestamp,
        timestamp,
        lessonGroupId,
      )
    }
  })

  return { ok: true }
}

export function moveTimetableSlot(db, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Timetable move data must be an object.')
  }
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const slotId = String(body.slotId || '').trim()
  const dayOfWeek = Number(body.targetDayOfWeek)
  const slotIndex = Number(body.targetSlotIndex)
  if (!slotId) throw new SettingsError('Scheduled lesson is required.')
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 6) throw new SettingsError('Invalid day of week.')
  if (!Number.isInteger(slotIndex) || slotIndex < 1 || slotIndex > 8) throw new SettingsError('Invalid time slot.')
  const timetableSchedule = getSettingsSnapshot(db, 'ar').timetableSchedule
  const timestamp = now()

  withTransaction(db, () => {
    const selectedSlot = db.prepare(`
      SELECT * FROM timetable_slots
      WHERE id = ? AND institution_id = ? AND academic_year_id = ?
    `).get(slotId, institutionId, yearId)
    if (!selectedSlot) throw new SettingsError('The scheduled lesson was not found.', 404)
    const sourceSlots = getLessonGroup(db, institutionId, yearId, selectedSlot)
    const durationPeriods = sourceSlots.length
    if (![1, 2].includes(durationPeriods)) throw new SettingsError('Lesson duration is invalid.', 409)
    assertTimetableDestination(timetableSchedule, dayOfWeek, slotIndex, durationPeriods)

    const sourceStart = Math.min(...sourceSlots.map((slot) => Number(slot.slot_index)))
    if (selectedSlot.day_of_week === dayOfWeek && sourceStart === slotIndex) return

    assertTimetableDestinationIsFree(db, {
      institutionId,
      yearId,
      classId: selectedSlot.class_id,
      dayOfWeek,
      slotIndex,
      durationPeriods,
      teacherId: selectedSlot.teacher_id,
      sourceSlots,
    })

    db.prepare(`
      DELETE FROM timetable_slots
      WHERE institution_id = ? AND academic_year_id = ? AND id IN (${sourceSlots.map(() => '?').join(', ')})
    `).run(institutionId, yearId, ...sourceSlots.map((slot) => slot.id))

    const insertSlot = db.prepare(`
      INSERT INTO timetable_slots (
        id, institution_id, academic_year_id, class_id, day_of_week, slot_index,
        subject_id, subject_name, teacher_id, teacher_name, room, created_at, updated_at, lesson_group_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    sourceSlots.forEach((slot, offset) => {
      insertSlot.run(
        slot.id,
        institutionId,
        yearId,
        slot.class_id,
        dayOfWeek,
        slotIndex + offset,
        slot.subject_id,
        slot.subject_name,
        slot.teacher_id,
        slot.teacher_name,
        slot.room,
        slot.created_at,
        timestamp,
        slot.lesson_group_id || '',
      )
    })
  })
  return { ok: true }
}

export function deleteTimetableSlot(db, slotId) {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const slot = db.prepare(`
    SELECT lesson_group_id FROM timetable_slots
    WHERE id = ? AND institution_id = ? AND academic_year_id = ?
  `).get(slotId, institutionId, yearId)
  if (!slot) return { ok: true }
  if (slot.lesson_group_id) {
    db.prepare(`
      DELETE FROM timetable_slots
      WHERE lesson_group_id = ? AND institution_id = ? AND academic_year_id = ?
    `).run(slot.lesson_group_id, institutionId, yearId)
  } else {
    db.prepare(
      'DELETE FROM timetable_slots WHERE id = ? AND institution_id = ? AND academic_year_id = ?',
    ).run(slotId, institutionId, yearId)
  }
  return { ok: true }
}

export function getAttendanceOverview(db, { date = '', classId = '', locale = 'ar' } = {}) {
  const selectedLocale = locale === 'fr' ? 'fr' : 'ar'
  const activeDate = String(date || now().slice(0, 10)).slice(0, 10)
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const settings = getSettingsSnapshot(db, selectedLocale)
  const dayOfWeek = dayOfWeekForDate(activeDate)
  const timetableSchedule = settings.timetableSchedule
  const dayIsActive = dayOfWeek !== null && timetableSchedule.days.includes(dayOfWeek)
  const timetableRows = dayIsActive ? db.prepare(`
    SELECT timetable_slots.class_id, timetable_slots.slot_index, timetable_slots.subject_id,
      timetable_slots.subject_name, timetable_slots.teacher_id, timetable_slots.teacher_name,
      timetable_slots.room,
      ${selectedLocale === 'fr' ? 'classes.name_fr' : 'classes.name_ar'} AS class_name
    FROM timetable_slots
    JOIN classes ON classes.id = timetable_slots.class_id
    WHERE timetable_slots.institution_id = ?
      AND timetable_slots.academic_year_id = ?
      AND timetable_slots.day_of_week = ?
      AND timetable_slots.slot_index <= ?
      AND classes.institution_id = ?
      AND classes.is_active = 1
      AND classes.deleted_at IS NULL
    ORDER BY classes.name_ar COLLATE NOCASE, timetable_slots.slot_index
  `).all(institutionId, yearId, dayOfWeek, timetableSchedule.periodCount, institutionId) : []
  const scheduledClassMap = new Map()
  for (const row of timetableRows) {
    if (!scheduledClassMap.has(row.class_id)) {
      scheduledClassMap.set(row.class_id, { id: row.class_id, name: row.class_name })
    }
  }
  const subjectCodeById = new Map((settings.subjects || []).map((s) => [s.id, s.code]))
  const subjectCodeByName = new Map((settings.subjects || []).flatMap((s) => [
    [s.nameAr, s.code],
    [s.nameFr, s.code],
  ]))
  const lessonSlots = timetableRows
    .filter((row) => classId && row.class_id === classId)
    .map((row) => ({
      classId: row.class_id,
      className: row.class_name,
      slotIndex: Number(row.slot_index),
      subjectName: row.subject_name,
      subjectCode: subjectCodeById.get(row.subject_id) || subjectCodeByName.get(row.subject_name) || '',
      teacherName: row.teacher_name || '',
      room: row.room || '',
    }))

  let studentsSql = `
    SELECT students.id, students.first_name, students.surname, students.massar_number, students.phone,
      student_enrollments.class_id,
      ${selectedLocale === 'fr' ? 'classes.name_fr' : 'classes.name_ar'} AS class_name
    FROM students
    JOIN student_enrollments ON student_enrollments.student_id = students.id
      AND student_enrollments.academic_year_id = ?
      AND student_enrollments.deleted_at IS NULL
    JOIN classes ON classes.id = student_enrollments.class_id
    WHERE students.institution_id = ? AND students.deleted_at IS NULL
  `
  const studentParams = [yearId, institutionId]
  if (classId) {
    studentsSql += ' AND student_enrollments.class_id = ?'
    studentParams.push(classId)
  }
  studentsSql += ' ORDER BY classes.name_ar, students.surname COLLATE NOCASE, students.first_name COLLATE NOCASE'
  const studentRows = db.prepare(studentsSql).all(...studentParams)

  let studentAbsencesSql = `
    SELECT student_absences.*, students.first_name, students.surname, students.massar_number,
      ${selectedLocale === 'fr' ? 'classes.name_fr' : 'classes.name_ar'} AS class_name
    FROM student_absences
    JOIN students ON students.id = student_absences.student_id
    JOIN classes ON classes.id = student_absences.class_id
    WHERE student_absences.institution_id = ?
      AND student_absences.academic_year_id = ?
      AND student_absences.absence_date = ?
      AND student_absences.deleted_at IS NULL
  `
  const studentAbsenceParams = [institutionId, yearId, activeDate]
  if (classId) {
    studentAbsencesSql += ' AND student_absences.class_id = ?'
    studentAbsenceParams.push(classId)
  }
  studentAbsencesSql += ' ORDER BY student_absences.created_at DESC'
  const studentAbsenceRows = db.prepare(studentAbsencesSql).all(...studentAbsenceParams)

  const absByStudent = new Map()
  for (const row of studentAbsenceRows) {
    if (row.slot_index !== null) continue
    if (!absByStudent.has(row.student_id)) absByStudent.set(row.student_id, row)
  }

  const students = studentRows.map((s) => {
    const abs = absByStudent.get(s.id)
    return {
      id: s.id,
      fullName: [s.first_name, s.surname].filter(Boolean).join(' '),
      massarNumber: s.massar_number,
      phone: s.phone || '',
      classId: s.class_id,
      className: s.class_name,
      absence: abs ? {
        id: abs.id,
        periodSlot: abs.period_slot,
        absenceType: abs.absence_type,
        notes: abs.notes || '',
      } : null,
    }
  })

  const studentAbsences = studentAbsenceRows.map((row) => ({
    id: row.id,
    studentId: row.student_id,
    studentName: [row.first_name, row.surname].filter(Boolean).join(' '),
    massarNumber: row.massar_number,
    classId: row.class_id,
    className: row.class_name,
    absenceDate: row.absence_date,
    periodSlot: row.period_slot,
    slotIndex: row.slot_index === null ? null : Number(row.slot_index),
    absenceType: row.absence_type,
    notes: row.notes || '',
  }))
  const lessonAbsences = studentAbsences.filter((absence) => absence.slotIndex !== null)

  const staffRows = db.prepare(`
    SELECT id, full_name, category, role_title, phone, salary_type
    FROM staff_members
    WHERE institution_id = ? AND deleted_at IS NULL AND status = 'active'
    ORDER BY full_name COLLATE NOCASE
  `).all(institutionId)

  const slotsByTeacher = new Map()
  for (const row of timetableRows) {
    if (!row.teacher_id) continue
    const list = slotsByTeacher.get(row.teacher_id) || []
    list.push({
      slotIndex: Number(row.slot_index),
      className: row.class_name,
      subjectName: row.subject_name,
      subjectCode: subjectCodeById.get(row.subject_id) || subjectCodeByName.get(row.subject_name) || '',
      room: row.room || '',
    })
    slotsByTeacher.set(row.teacher_id, list)
  }

  const staffAbsenceRows = db.prepare(`
    SELECT staff_absences.*, staff_members.full_name, staff_members.category, staff_members.role_title
    FROM staff_absences
    JOIN staff_members ON staff_members.id = staff_absences.staff_id
    WHERE staff_absences.institution_id = ?
      AND staff_absences.academic_year_id = ?
      AND staff_absences.absence_date = ?
      AND staff_absences.deleted_at IS NULL
    ORDER BY staff_absences.created_at DESC
  `).all(institutionId, yearId, activeDate)

  const absByStaff = new Map()
  const lessonAbsByStaff = new Map()
  for (const row of staffAbsenceRows) {
    if (row.slot_index !== null && row.slot_index !== undefined) {
      const list = lessonAbsByStaff.get(row.staff_id) || []
      list.push({
        id: row.id,
        slotIndex: Number(row.slot_index),
        absenceType: row.absence_type,
      })
      lessonAbsByStaff.set(row.staff_id, list)
    } else if (!absByStaff.has(row.staff_id)) {
      absByStaff.set(row.staff_id, row)
    }
  }

  const staff = staffRows.map((m) => {
    const abs = absByStaff.get(m.id)
    const lessonAbsencesForStaff = lessonAbsByStaff.get(m.id) || []
    const scheduledSlots = (slotsByTeacher.get(m.id) || []).sort((a, b) => a.slotIndex - b.slotIndex)
    const scheduledHours = new Set(scheduledSlots.map((s) => s.slotIndex)).size
    const missedHours = abs
      ? scheduledHours
      : lessonAbsencesForStaff.filter((a) => a.absenceType !== 'late').length
    const attendedHours = Math.max(0, scheduledHours - missedHours)
    return {
      id: m.id,
      fullName: m.full_name,
      category: m.category,
      salaryType: m.salary_type || (m.category === 'teacher_hourly' ? 'hourly' : 'monthly'),
      roleTitle: m.role_title || '',
      phone: m.phone || '',
      scheduledSlots,
      scheduledHours,
      attendedHours,
      lessonAbsences: lessonAbsencesForStaff,
      absence: abs ? {
        id: abs.id,
        absenceType: abs.absence_type,
        hoursMissed: Number(abs.hours_missed || 0),
        notes: abs.notes || '',
      } : null,
    }
  })

  const countStudentsByAbsenceType = (absenceType) => new Set(
    studentAbsences
      .filter((absence) => absence.absenceType === absenceType)
      .map((absence) => absence.studentId),
  ).size

  const historyRows = db.prepare(`
    SELECT student_absences.*, students.first_name, students.surname, students.massar_number, students.phone,
      ${selectedLocale === 'fr' ? 'classes.name_fr' : 'classes.name_ar'} AS class_name
    FROM student_absences
    JOIN students ON students.id = student_absences.student_id
    JOIN classes ON classes.id = student_absences.class_id
    WHERE student_absences.institution_id = ?
      AND student_absences.academic_year_id = ?
      AND student_absences.deleted_at IS NULL
      ${classId ? 'AND student_absences.class_id = ?' : ''}
    ORDER BY student_absences.absence_date DESC, student_absences.created_at DESC
    LIMIT 200
  `).all(...(classId ? [institutionId, yearId, classId] : [institutionId, yearId]))

  const absenceHistory = historyRows.map((row) => ({
    id: row.id,
    studentId: row.student_id,
    studentName: [row.first_name, row.surname].filter(Boolean).join(' '),
    massarNumber: row.massar_number,
    phone: row.phone || '',
    classId: row.class_id,
    className: row.class_name,
    absenceDate: row.absence_date,
    periodSlot: row.period_slot,
    slotIndex: row.slot_index === null ? null : Number(row.slot_index),
    absenceType: row.absence_type,
    actionTaken: row.action_taken || '',
    notes: row.notes || '',
  }))

  const teacherHistoryRows = db.prepare(`
    SELECT staff_absences.*, staff_members.full_name, staff_members.category
    FROM staff_absences
    JOIN staff_members ON staff_members.id = staff_absences.staff_id
    WHERE staff_absences.institution_id = ?
      AND staff_absences.academic_year_id = ?
      AND staff_absences.deleted_at IS NULL
      AND staff_members.category IN ('teacher_permanent', 'teacher_hourly')
    ORDER BY staff_absences.absence_date DESC, staff_absences.created_at DESC
    LIMIT 200
  `).all(institutionId, yearId)

  const teacherAbsenceHistory = teacherHistoryRows.map((row) => ({
    id: row.id,
    staffId: row.staff_id,
    staffName: row.full_name,
    category: row.category,
    absenceDate: row.absence_date,
    slotIndex: row.slot_index === null || row.slot_index === undefined ? null : Number(row.slot_index),
    absenceType: row.absence_type,
    hoursMissed: Number(row.hours_missed || 0),
    notes: row.notes || '',
  }))

  const [yrStr, moStr] = activeDate.split('-')
  const calYear = Number.parseInt(yrStr, 10) || new Date().getFullYear()
  const calMonth = Number.parseInt(moStr, 10) || (new Date().getMonth() + 1)
  const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate()
  const weekdayCounts = Object.fromEntries(timetableSchedule.days.map((day) => [day, 0]))
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dow = new Date(Date.UTC(calYear, calMonth - 1, d)).getUTCDay()
    if (Object.prototype.hasOwnProperty.call(weekdayCounts, dow)) weekdayCounts[dow] += 1
  }
  const slotHoursAll = db.prepare(`
    SELECT teacher_id, day_of_week, COUNT(DISTINCT slot_index) AS daily_hours
    FROM timetable_slots
    WHERE institution_id = ? AND academic_year_id = ? AND teacher_id != '' AND slot_index <= ?
    GROUP BY teacher_id, day_of_week
  `).all(institutionId, yearId, timetableSchedule.periodCount)
  const monthScheduledByTeacher = new Map()
  for (const r of slotHoursAll) {
    monthScheduledByTeacher.set(
      r.teacher_id,
      (monthScheduledByTeacher.get(r.teacher_id) || 0) + Number(r.daily_hours || 0) * (weekdayCounts[Number(r.day_of_week)] || 0),
    )
  }
  const monthPrefix = `${String(calYear).padStart(4, '0')}-${String(calMonth).padStart(2, '0')}-`
  const missedMonthMap = new Map()
  for (const row of teacherHistoryRows) {
    if (!String(row.absence_date || '').startsWith(monthPrefix) || row.absence_type === 'late') continue
    missedMonthMap.set(row.staff_id, (missedMonthMap.get(row.staff_id) || 0) + Number(row.hours_missed || 0))
  }
  const teacherMonthlySummary = staffRows
    .filter((m) => m.category === 'teacher_permanent' || m.category === 'teacher_hourly')
    .map((m) => {
      const scheduled = monthScheduledByTeacher.get(m.id) || 0
      const missed = missedMonthMap.get(m.id) || 0
      return {
        staffId: m.id,
        fullName: m.full_name,
        category: m.category,
        scheduledHours: scheduled,
        missedHours: missed,
        attendedHours: Math.max(0, Math.round((scheduled - missed) * 100) / 100),
        workedPeriods: Math.max(0, scheduled - missed),
      }
    })

  const monthSlotRows = db.prepare(`
    SELECT timetable_slots.*,
      ${selectedLocale === 'fr' ? 'classes.name_fr' : 'classes.name_ar'} AS class_name
    FROM timetable_slots
    JOIN classes ON classes.id = timetable_slots.class_id
    WHERE timetable_slots.institution_id = ?
      AND timetable_slots.academic_year_id = ?
      AND timetable_slots.teacher_id != ''
      AND timetable_slots.slot_index <= ?
    ORDER BY timetable_slots.day_of_week, timetable_slots.slot_index
  `).all(institutionId, yearId, timetableSchedule.periodCount)

  const monthAbsencesByTeacher = new Map()
  for (const row of teacherHistoryRows) {
    if (!String(row.absence_date || '').startsWith(monthPrefix)) continue
    const list = monthAbsencesByTeacher.get(row.staff_id) || []
    list.push({
      id: row.id,
      absenceDate: row.absence_date,
      slotIndex: row.slot_index === null || row.slot_index === undefined ? null : Number(row.slot_index),
      absenceType: row.absence_type,
    })
    monthAbsencesByTeacher.set(row.staff_id, list)
  }

  const slotsByTeacherDay = new Map()
  for (const row of monthSlotRows) {
    const key = `${row.teacher_id}:${row.day_of_week}`
    const list = slotsByTeacherDay.get(key) || []
    list.push({
      slotIndex: Number(row.slot_index),
      className: row.class_name || '',
      subjectName: row.subject_name || '',
      subjectCode: subjectCodeById.get(row.subject_id) || subjectCodeByName.get(row.subject_name) || '',
    })
    slotsByTeacherDay.set(key, list)
  }

  const teacherMonthHistory = {}
  for (const member of staffRows) {
    if (!['teacher_permanent', 'teacher_hourly'].includes(member.category)) continue
    const absences = monthAbsencesByTeacher.get(member.id) || []
    const periods = []
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = `${String(calYear).padStart(4, '0')}-${String(calMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      const dow = new Date(Date.UTC(calYear, calMonth - 1, day)).getUTCDay()
      if (!timetableSchedule.days.includes(dow)) continue
      const scheduledSlots = slotsByTeacherDay.get(`${member.id}:${dow}`) || []
      for (const slot of scheduledSlots) {
        const slotAbsence = absences.find((absence) => absence.absenceDate === date && absence.slotIndex === slot.slotIndex)
        const fullDayAbsence = absences.find((absence) => absence.absenceDate === date && absence.slotIndex === null)
        const record = slotAbsence || fullDayAbsence || null
        const status = record ? record.absenceType : 'present'
        periods.push({
          date,
          slotIndex: slot.slotIndex,
          timeLabel: getTimetableSlotLabel(slot.slotIndex, timetableSchedule),
          className: slot.className,
          subjectName: slot.subjectName,
          subjectCode: slot.subjectCode,
          status,
          recordId: record?.id || '',
        })
      }
    }

    const scheduledHours = periods.length
    const missedHours = periods.filter((period) => period.status === 'justified' || period.status === 'unjustified').length
    const workedPeriods = periods.filter((period) => period.status === 'present' || period.status === 'late').length
    teacherMonthHistory[member.id] = {
      periods,
      totals: {
        scheduled: scheduledHours,
        worked: workedPeriods,
        missed: missedHours,
        present: periods.filter((period) => period.status === 'present').length,
        justified: periods.filter((period) => period.status === 'justified').length,
        unjustified: periods.filter((period) => period.status === 'unjustified').length,
        late: periods.filter((period) => period.status === 'late').length,
      },
    }
  }

  const reconciledTeacherMonthlySummary = teacherMonthlySummary.map((row) => {
    const detail = teacherMonthHistory[row.staffId]?.totals
    if (!detail) return row
    return {
      ...row,
      scheduledHours: detail.scheduled,
      missedHours: detail.missed,
      attendedHours: detail.worked,
      workedPeriods: detail.worked,
    }
  })

  return {
    date: activeDate,
    kpis: {
      totalStudents: studentRows.length,
      absentStudents: new Set(studentAbsences.map((absence) => absence.studentId)).size,
      unjustifiedStudents: countStudentsByAbsenceType('unjustified'),
      lateStudents: countStudentsByAbsenceType('late'),
      absentStaff: staffAbsenceRows.length,
    },
    students,
    studentAbsences,
    absenceHistory,
    teacherAbsenceHistory,
    teacherMonthlySummary: reconciledTeacherMonthlySummary,
    teacherMonthHistory,
    lessonAbsences,
    scheduledClasses: [...scheduledClassMap.values()],
    lessonSlots,
    staff,
    classes: settings.classes || [],
    timetableSchedule,
    institutionIdentity: {
      name: selectedLocale === 'ar' ? settings.institution.nameAr : settings.institution.nameFr,
      academicYear: settings.institution.academicYear || '',
      city: settings.institution.city || '',
      phone: settings.institution.phone || '',
      logo: settings.institutionLogo || '',
    },
  }
}

export function recordStudentAbsence(db, body, user) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Absence data must be an object.')
  }
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const studentId = String(body.studentId || '').trim()
  const classId = String(body.classId || '').trim()
  const absenceDate = String(body.absenceDate || now().slice(0, 10)).trim().slice(0, 10)
  const periodSlot = ['morning', 'afternoon', 'full_day'].includes(body.periodSlot) ? body.periodSlot : 'full_day'
  const rawSlotIndex = body.slotIndex
  const slotIndex = rawSlotIndex !== undefined && rawSlotIndex !== null && rawSlotIndex !== '' ? Number(rawSlotIndex) : null
  const absenceType = ['justified', 'unjustified', 'late'].includes(body.absenceType) ? body.absenceType : 'unjustified'
  const notes = String(body.notes || '').trim().slice(0, 300)

  if (!studentId || !classId) throw new SettingsError('Student and class are required.')
  if (slotIndex !== null && (!Number.isInteger(slotIndex) || slotIndex < 1 || slotIndex > 8)) {
    throw new SettingsError('Invalid time slot.')
  }
  if (slotIndex !== null) {
    const timetableSchedule = getSettingsSnapshot(db, 'ar').timetableSchedule
    const dayOfWeek = dayOfWeekForDate(absenceDate)
    const isScheduled = dayOfWeek !== null
      && timetableSchedule.days.includes(dayOfWeek)
      && slotIndex <= timetableSchedule.periodCount
      && Boolean(db.prepare(`
        SELECT 1 FROM timetable_slots
        WHERE institution_id = ? AND academic_year_id = ? AND class_id = ?
          AND day_of_week = ? AND slot_index = ?
      `).get(institutionId, yearId, classId, dayOfWeek, slotIndex))
    if (!isScheduled) throw new SettingsError('No lesson is scheduled for this class at the selected time.')
  }
  const timestamp = now()

  if (slotIndex !== null) {
    db.prepare(`
      UPDATE student_absences
      SET deleted_at = ?, updated_at = ?
      WHERE institution_id = ? AND academic_year_id = ? AND student_id = ? AND absence_date = ? AND slot_index = ? AND deleted_at IS NULL
    `).run(timestamp, timestamp, institutionId, yearId, studentId, absenceDate, slotIndex)
  } else {
    db.prepare(`
      UPDATE student_absences
      SET deleted_at = ?, updated_at = ?
      WHERE institution_id = ? AND academic_year_id = ? AND student_id = ? AND absence_date = ? AND slot_index IS NULL AND deleted_at IS NULL
    `).run(timestamp, timestamp, institutionId, yearId, studentId, absenceDate)
  }

  const id = crypto.randomUUID()
  db.prepare(`
    INSERT INTO student_absences (
      id, institution_id, academic_year_id, student_id, class_id, absence_date,
      period_slot, slot_index, absence_type, notes, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, institutionId, yearId, studentId, classId, absenceDate,
    periodSlot, slotIndex, absenceType, notes, user?.id || '', timestamp, timestamp,
  )
  return { id }
}

export function updateStudentAbsenceAction(db, absenceId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new SettingsError('Absence action data must be an object.')
  }
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const existing = db.prepare(
    'SELECT * FROM student_absences WHERE id = ? AND institution_id = ? AND academic_year_id = ? AND deleted_at IS NULL',
  ).get(absenceId, institutionId, yearId)
  if (!existing) throw new SettingsError('Absence record not found.', 404)

  const actionTaken = String(body.actionTaken ?? existing.action_taken ?? '').trim().slice(0, 120)
  const notes = String(body.notes ?? existing.notes ?? '').trim().slice(0, 300)
  const absenceType = ['justified', 'unjustified', 'late'].includes(body.absenceType)
    ? body.absenceType
    : existing.absence_type

  db.prepare(`
    UPDATE student_absences
    SET action_taken = ?, notes = ?, absence_type = ?, updated_at = ?
    WHERE id = ?
  `).run(actionTaken, notes, absenceType, now(), absenceId)
  return { ok: true }
}

export function deleteStudentAbsence(db, absenceId) {
  const { institutionId, yearId } = getInstitutionAndYear(db)
  const timestamp = now()
  db.prepare(
    'UPDATE student_absences SET deleted_at = ?, updated_at = ? WHERE id = ? AND institution_id = ? AND academic_year_id = ?',
  ).run(timestamp, timestamp, absenceId, institutionId, yearId)
  return { ok: true }
}
