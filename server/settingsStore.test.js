import assert from 'node:assert/strict'
import test from 'node:test'
import { openDatabase } from './database.js'
import {
  getSettingsSnapshot,
  migrateLegacySettings,
  saveInstitution,
  saveDocumentRequirements,
  savePricing,
  savePreferences,
  saveServices,
  saveStructure,
} from './settingsStore.js'
import { createSettingsServer } from './server.js'
import {
  deleteTimetableSlot,
  getAttendanceOverview,
  getTimetableOverview,
  moveTimetableSlot,
  recordStudentAbsence,
  upsertTimetableSlot,
} from './timetableStore.js'
import {
  createStudent,
  deleteStudent,
  getStudentProfile,
  getStudents,
  importStudents,
  saveStudentPhoto,
  setStudentDocumentStatus,
  updateStudent,
} from './studentsStore.js'
import { createStaffMember, recordStaffAbsence } from './staffStore.js'

function withDatabase(callback) {
  const db = openDatabase(':memory:')
  try {
    callback(db)
  } finally {
    db.close()
  }
}

test('migrations seed the bilingual school structure and fee periods', () => {
  withDatabase((db) => {
    const snapshot = getSettingsSnapshot(db, 'ar')
    assert.equal(snapshot.cycles.length, 4)
    assert.equal(snapshot.levels.length, 14)
    assert.equal(snapshot.classes.length, 16)
    assert.equal(snapshot.cycles.find((cycle) => cycle.code === 'PRIM').name, 'الابتدائي')
    assert.equal(snapshot.levels.find((level) => level.code === 'CP').nameFr, 'Première année primaire')
    assert.equal(snapshot.documentRequirements.length, snapshot.levels.length)
    assert(snapshot.documentRequirements.every((item) => item.registrationType === 'new'))
    assert(snapshot.documentRequirements.every((item) => item.nameAr === 'شهادة المغادرة'))

    const feeTypes = db.prepare('SELECT code, billing_period FROM fee_types ORDER BY code').all()
      .map((row) => ({ ...row }))
    assert.deepEqual(feeTypes, [
      { code: 'REGISTRATION', billing_period: 'once_per_year' },
      { code: 'TUITION', billing_period: 'monthly' },
    ])
    assert.equal(snapshot.legacyMigrationRequired, true)
  })
})

test('pricing stores exact minor units and returns decimal amounts', () => {
  withDatabase((db) => {
    savePricing(db, {
      prices: {
        'institution-registration-fee': '1250.25',
        '["PRIM","CP"]': '875.5',
      },
    })

    test('timetable preferences persist selected weekdays and daily periods', () => {
      withDatabase((db) => {
        const defaults = getSettingsSnapshot(db, 'ar').timetableSchedule
        assert.deepEqual(defaults.days, [1, 2, 3, 4, 5, 6])
        assert.equal(defaults.periodCount, 6)
        assert.deepEqual(defaults.periods[6], { id: 7, start: '16:30', end: '17:30' })
        assert.deepEqual(defaults.periods[7], { id: 8, start: '17:30', end: '18:30' })

        const timetableSchedule = {
          ...defaults,
          days: [1, 6],
          periodCount: 8,
          periods: defaults.periods.map((period) => (
            period.id === 1 ? { ...period, start: '08:15', end: '09:15' } : period
          )),
        }
        savePreferences(db, { timetableSchedule })
        assert.deepEqual(getSettingsSnapshot(db, 'ar').timetableSchedule, timetableSchedule)
        assert.throws(() => savePreferences(db, { timetableSchedule: { days: [], periodCount: 4 } }), /At least one valid timetable day/)
        assert.throws(() => savePreferences(db, { timetableSchedule: { ...timetableSchedule, periodCount: 9 } }), /daily period count/)
        assert.throws(() => savePreferences(db, {
          timetableSchedule: {
            ...timetableSchedule,
            periods: timetableSchedule.periods.map((period) => period.id === 8 ? { ...period, end: '16:00' } : period),
          },
        }), /valid, ordered start and end times/)
      })
    })

    test('double lessons occupy and move together across consecutive periods', () => {
      withDatabase((db) => {
        const classes = getSettingsSnapshot(db, 'ar').classes
        const classOne = classes.find((schoolClass) => schoolClass.name === 'CP-1')
        upsertTimetableSlot(db, {
          classId: classOne.id,
          dayOfWeek: 1,
          slotIndex: 1,
          durationPeriods: 2,
          subjectName: 'الرياضيات',
        })
        upsertTimetableSlot(db, {
          classId: classOne.id,
          dayOfWeek: 2,
          slotIndex: 4,
          subjectName: 'اللغة العربية',
        })

        let slots = getTimetableOverview(db, { classId: classOne.id }).slots
        const doubleLesson = slots.filter((slot) => slot.lessonGroupId)
        assert.equal(doubleLesson.length, 2)
        assert.deepEqual(doubleLesson.map((slot) => slot.slotIndex), [1, 2])
        assert.equal(doubleLesson[0].lessonGroupId, doubleLesson[1].lessonGroupId)
        assert.throws(() => moveTimetableSlot(db, {
          slotId: doubleLesson[0].id,
          targetDayOfWeek: 2,
          targetSlotIndex: 3,
        }), /target time already has a lesson/)

        moveTimetableSlot(db, {
          slotId: doubleLesson[1].id,
          targetDayOfWeek: 2,
          targetSlotIndex: 1,
        })
        slots = getTimetableOverview(db, { classId: classOne.id }).slots
        const movedLesson = slots.filter((slot) => slot.lessonGroupId)
        assert.deepEqual(movedLesson.map((slot) => [slot.dayOfWeek, slot.slotIndex]), [[2, 1], [2, 2]])

        deleteTimetableSlot(db, movedLesson[0].id)
        assert.equal(getTimetableOverview(db, { classId: classOne.id }).slots.some((slot) => slot.lessonGroupId), false)
      })
    })
    const snapshot = getSettingsSnapshot(db, 'ar')
    assert.equal(snapshot.pricing['institution-registration-fee'], '1250.25')
    assert.equal(snapshot.pricing['["PRIM","CP"]'], '875.5')
    assert.equal(db.prepare(`
      SELECT amount_minor FROM fee_rates
      JOIN fee_types ON fee_types.id = fee_rates.fee_type_id
      JOIN levels ON levels.id = fee_rates.level_id
      WHERE fee_types.code = 'TUITION' AND levels.code = 'CP'
    `).get().amount_minor, 87550)
  })
})

test('saving structure adds records and does not enqueue unchanged defaults', () => {
  withDatabase((db) => {
    const snapshot = getSettingsSnapshot(db, 'ar')
    saveStructure(db, {
      locale: 'ar',
      cycles: snapshot.cycles,
      levels: snapshot.levels,
      classes: [...snapshot.classes, {
        name: 'CP-3',
        cycle: 'الابتدائي',
        cycleCode: 'PRIM',
        level: 'الأول ابتدائي',
        levelCode: 'CP',
        capacity: 26,
      }],
    })
    const updated = getSettingsSnapshot(db, 'ar')
    assert.equal(updated.classes.length, 17)
    assert.equal(updated.classes.find((schoolClass) => schoolClass.name === 'CP-3').capacity, 26)
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM sync_outbox WHERE entity_type = ?').get('class').count, 1)
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM sync_outbox WHERE entity_type = ?').get('class_year').count, 1)
    saveStructure(db, {
      locale: 'ar',
      cycles: updated.cycles,
      levels: updated.levels,
      classes: updated.classes,
    })
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM sync_outbox').get().count, 2)
  })
})

test('a new academic year carries class capacities and current prices forward', () => {
  withDatabase((db) => {
    savePricing(db, { prices: { 'institution-registration-fee': '250', '["PRIM","CP"]': '900' } })
    const current = getSettingsSnapshot(db, 'ar')
    saveInstitution(db, { ...current.institution, academicYear: '2027–2028' })
    const next = getSettingsSnapshot(db, 'ar')
    assert.equal(next.institution.academicYear, '2027–2028')
    assert.equal(next.classes.length, current.classes.length)
    assert.equal(next.classes.find((schoolClass) => schoolClass.name === 'CP-1').capacity, 28)
    assert.equal(next.pricing['institution-registration-fee'], '250')
    assert.equal(next.pricing['["PRIM","CP"]'], '900')
  })
})

test('legacy settings and imported sections migrate once without duplication', () => {
  withDatabase((db) => {
    const legacy = {
      pricing: { 'institution-registration-fee': '300', '["PRIM","CP"]': '800' },
      services: { transport: { enabled: true, amount: '150' } },
      importedSections: [{ name: 'CP-3', cycleCode: 'PRIM', levelCode: 'CP', capacity: 24 }],
      themeMode: 'dark',
      themePalette: 'teal',
    }
    assert.equal(migrateLegacySettings(db, legacy).migrated, true)
    assert.equal(migrateLegacySettings(db, legacy).migrated, false)
    const snapshot = getSettingsSnapshot(db, 'ar')
    assert.equal(snapshot.legacyMigrationRequired, false)
    assert.equal(snapshot.classes.filter((schoolClass) => schoolClass.name === 'CP-3').length, 1)
    assert.equal(snapshot.pricing['institution-registration-fee'], '300')
    assert.equal(snapshot.services.transport.enabled, true)
    assert.equal(snapshot.services.transport.amount, '150')
    assert.deepEqual(snapshot.preferences, { themeMode: 'dark', themePalette: 'teal' })
  })
})

test('invalid service prices roll back all changes', () => {
  withDatabase((db) => {
    const services = Object.fromEntries(
      Object.keys(getSettingsSnapshot(db, 'ar').services).map((key) => [key, { enabled: false, amount: '' }]),
    )
    services.transport = { enabled: true, amount: '-1' }
    assert.throws(() => saveServices(db, { services }), /non-negative/)
    assert.equal(getSettingsSnapshot(db, 'ar').services.transport.enabled, false)
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM sync_outbox').get().count, 0)
  })
})

test('student records persist with optional parent data and photo', () => {
  withDatabase((db) => {
    const schoolClass = getSettingsSnapshot(db, 'ar').classes.find((item) => item.name === 'CP-1')
    const student = createStudent(db, {
      massarNumber: 'M123456',
      surname: 'العلمي',
      firstName: 'سلمى',
      gender: 'أنثى',
      birthDate: '2018-04-12',
      birthPlace: 'الرباط',
      classId: schoolClass.id,
    })
    assert.equal(student.className, 'CP-1')
    assert.equal(typeof student.createdAt, 'string')
    assert.equal(getStudents(db).find((item) => item.id === student.id).createdAt, student.createdAt)
    assert.equal(student.fatherName, '')
    assert.equal(student.phone, '')
    assert.equal(getStudents(db).length, 1)

    assert.throws(() => createStudent(db, {
      massarNumber: ' M123456 ',
      surname: 'العلمي',
      firstName: 'سلمى',
      classId: schoolClass.id,
    }), /already enrolled/)

    const updated = saveStudentPhoto(db, student.id, { dataUrl: 'data:image/png;base64,eA==' })
    assert.equal(updated.hasPhoto, true)
    assert.equal(db.prepare('SELECT length(content) AS size FROM student_photos WHERE student_id = ?').get(student.id).size, 1)
  })
})

test('attendance overview scopes student absences and KPIs to the selected class', () => {
  withDatabase((db) => {
    const classes = getSettingsSnapshot(db, 'ar').classes
    const classOne = classes.find((item) => item.name === 'CP-1')
    const classTwo = classes.find((item) => item.name === 'CP-2')
    const studentOne = createStudent(db, {
      massarNumber: 'ATTENDANCE-1',
      surname: 'الأول',
      firstName: 'تلميذ',
      classId: classOne.id,
    })
    const studentTwo = createStudent(db, {
      massarNumber: 'ATTENDANCE-2',
      surname: 'الثاني',
      firstName: 'تلميذ',
      classId: classTwo.id,
    })
    const date = '2026-12-08'
    recordStudentAbsence(db, {
      studentId: studentOne.id,
      classId: classOne.id,
      absenceDate: date,
      absenceType: 'unjustified',
    })
    recordStudentAbsence(db, {
      studentId: studentTwo.id,
      classId: classTwo.id,
      absenceDate: date,
      absenceType: 'late',
    })

    const classOverview = getAttendanceOverview(db, { date, classId: classOne.id })
    assert.equal(classOverview.kpis.totalStudents, 1)
    assert.equal(classOverview.kpis.absentStudents, 1)
    assert.equal(classOverview.kpis.unjustifiedStudents, 1)
    assert.equal(classOverview.kpis.lateStudents, 0)
    assert.deepEqual(classOverview.studentAbsences.map((absence) => absence.studentId), [studentOne.id])

    const allClassesOverview = getAttendanceOverview(db, { date })
    assert.equal(allClassesOverview.kpis.totalStudents, 2)
    assert.equal(allClassesOverview.kpis.absentStudents, 2)
    assert.equal(allClassesOverview.kpis.unjustifiedStudents, 1)
    assert.equal(allClassesOverview.kpis.lateStudents, 1)
  })
})

test('student lesson attendance follows the selected day timetable and persists per slot', () => {
  withDatabase((db) => {
    const classes = getSettingsSnapshot(db, 'ar').classes
    const classOne = classes.find((item) => item.name === 'CP-1')
    const classTwo = classes.find((item) => item.name === 'CP-2')
    const student = createStudent(db, {
      massarNumber: 'LESSON-ATTENDANCE-1',
      surname: 'الأول',
      firstName: 'تلميذ',
      classId: classOne.id,
    })
    const date = '2026-12-08'
    upsertTimetableSlot(db, {
      classId: classOne.id,
      dayOfWeek: 2,
      slotIndex: 2,
      subjectName: 'الرياضيات',
    })
    upsertTimetableSlot(db, {
      classId: classOne.id,
      dayOfWeek: 2,
      slotIndex: 3,
      subjectName: 'اللغة العربية',
    })

    const dayOverview = getAttendanceOverview(db, { date })
    assert.deepEqual(dayOverview.scheduledClasses.map((schoolClass) => schoolClass.id), [classOne.id])
    assert.deepEqual(dayOverview.lessonSlots, [])

    const classOverview = getAttendanceOverview(db, { date, classId: classOne.id })
    assert.deepEqual(classOverview.lessonSlots.map((slot) => slot.slotIndex), [2, 3])
    assert.deepEqual(classOverview.students.map((item) => item.id), [student.id])
    assert.equal(getAttendanceOverview(db, { date, classId: classTwo.id }).lessonSlots.length, 0)

    recordStudentAbsence(db, {
      studentId: student.id,
      classId: classOne.id,
      absenceDate: date,
      slotIndex: 2,
      absenceType: 'unjustified',
    })
    recordStudentAbsence(db, {
      studentId: student.id,
      classId: classOne.id,
      absenceDate: date,
      slotIndex: 3,
      absenceType: 'late',
    })
    recordStudentAbsence(db, {
      studentId: student.id,
      classId: classOne.id,
      absenceDate: date,
      slotIndex: 2,
      absenceType: 'justified',
    })

    const updatedOverview = getAttendanceOverview(db, { date, classId: classOne.id })
    assert.equal(updatedOverview.lessonAbsences.length, 2)
    assert.equal(updatedOverview.kpis.absentStudents, 1)
    assert.deepEqual(
      updatedOverview.lessonAbsences.map(({ slotIndex, absenceType }) => [slotIndex, absenceType]).sort(),
      [[2, 'justified'], [3, 'late']],
    )
    assert.throws(() => recordStudentAbsence(db, {
      studentId: student.id,
      classId: classOne.id,
      absenceDate: date,
      slotIndex: 4,
    }), /No lesson is scheduled/)
  })
})

test('teacher month history expands double lessons and reconciles monthly totals', () => {
  withDatabase((db) => {
    const timetable = getTimetableOverview(db, { locale: 'ar' })
    const schoolClass = timetable.classes.find((item) => item.name === 'CP-1') || timetable.classes[0]
    const teacher = createStaffMember(db, {
      fullName: 'أستاذ اختبار الحصص',
      category: 'teacher_permanent',
      roleTitle: 'الرياضيات',
      baseSalary: 4000,
    })
    assert.ok(schoolClass)
    assert.ok(teacher)

    upsertTimetableSlot(db, {
      classId: schoolClass.id,
      dayOfWeek: 2,
      slotIndex: 1,
      durationPeriods: 2,
      subjectName: 'الرياضيات',
      teacherId: teacher.id,
      teacherName: teacher.fullName,
    })

    recordStaffAbsence(db, teacher.id, {
      absenceDate: '2026-12-08',
      absenceType: 'unjustified',
      hoursMissed: 2,
    })
    recordStaffAbsence(db, teacher.id, {
      absenceDate: '2026-12-15',
      slotIndex: 1,
      absenceType: 'late',
      hoursMissed: 1,
    })

    const overview = getAttendanceOverview(db, { date: '2026-12-15', locale: 'ar' })
    const detail = overview.teacherMonthHistory[teacher.id]
    assert.equal(detail.periods.length, 10)
    assert.deepEqual(detail.totals, {
      scheduled: 10,
      worked: 8,
      missed: 2,
      present: 7,
      justified: 0,
      unjustified: 2,
      late: 1,
    })
    const summary = overview.teacherMonthlySummary.find((row) => row.staffId === teacher.id)
    assert.equal(summary.scheduledHours, 10)
    assert.equal(summary.missedHours, 2)
    assert.equal(summary.workedPeriods, 8)
  })
})

test('student status can be pending and soft deletion preserves database records', () => {
  withDatabase((db) => {
    const schoolClass = getSettingsSnapshot(db, 'ar').classes.find((item) => item.name === 'CP-1')
    const student = createStudent(db, {
      massarNumber: 'M-STATUS-1',
      surname: 'المنصوري',
      firstName: 'يوسف',
      gender: 'ذكر',
      classId: schoolClass.id,
      status: 'pending',
    })
    assert.equal(student.status, 'pending')

    const updated = updateStudent(db, student.id, {
      massarNumber: student.massarNumber,
      surname: student.surname,
      firstName: student.firstName,
      gender: student.gender,
      birthDate: '',
      birthPlace: '',
      fatherName: '',
      phone: '',
      classId: schoolClass.id,
      status: 'active',
    })
    assert.equal(updated.status, 'active')

    saveStudentPhoto(db, student.id, { dataUrl: 'data:image/png;base64,eA==' })
    deleteStudent(db, student.id)
    assert.equal(getStudents(db).length, 0)
    assert.equal(db.prepare('SELECT deleted_at FROM students WHERE id = ?').get(student.id).deleted_at ? true : false, true)
    assert.equal(db.prepare('SELECT deleted_at FROM student_enrollments WHERE student_id = ?').get(student.id).deleted_at ? true : false, true)
    assert.equal(db.prepare('SELECT deleted_at FROM student_photos WHERE student_id = ?').get(student.id).deleted_at ? true : false, true)
    assert.equal(db.prepare(`SELECT COUNT(*) AS count FROM sync_outbox WHERE entity_type = 'student' AND operation = 'delete'`).get().count, 1)
    assert.equal(db.prepare(`SELECT COUNT(*) AS count FROM sync_outbox WHERE entity_type = 'student_photo' AND operation = 'delete'`).get().count, 1)
  })
})

test('student imports skip duplicates and reject missing active classes', () => {
  withDatabase((db) => {
    const schoolClass = getSettingsSnapshot(db, 'ar').classes.find((item) => item.name === 'CP-1')
    const row = {
      massarNumber: 'M222222',
      surname: 'العلوي',
      firstName: 'آدم',
      gender: 'ذكر',
      classId: schoolClass.id,
    }
    const result = importStudents(db, { students: [row, row] })
    assert.equal(result.imported.length, 1)
    assert.equal(result.duplicates, 1)
    assert.throws(() => importStudents(db, { students: [{ ...row, massarNumber: 'M333333', classId: 'missing' }] }), /not active/)
    assert.equal(getStudents(db).length, 1)
  })
})

test('document requirements are separated by level and registration type and checklist status persists', () => {
  withDatabase((db) => {
    const snapshot = getSettingsSnapshot(db, 'ar')
    const level = snapshot.levels.find((item) => item.code === 'CP')
    const schoolClass = snapshot.classes.find((item) => item.levelCode === 'CP')
    const newStudent = createStudent(db, {
      massarNumber: 'DOC-NEW-1',
      surname: 'العلوي',
      firstName: 'ليلى',
      classId: schoolClass.id,
      registrationType: 'new',
    })
    const departureDocument = snapshot.documentRequirements.find((item) => item.levelId === level.id)
    let profile = getStudentProfile(db, newStudent.id)
    assert.equal(profile.documentChecklist.length, 1)
    assert.equal(profile.documentChecklist[0].status, 'missing')
    const listedStudent = getStudents(db).find((item) => item.id === newStudent.id)
    assert.equal(listedStudent.requiredDocumentsCount, 1)
    assert.equal(listedStudent.missingDocumentsCount, 1)

    profile = setStudentDocumentStatus(db, newStudent.id, departureDocument.id, 'received')
    assert.equal(profile.documentChecklist[0].status, 'received')
    assert.equal(profile.missingDocumentsCount, 0)

    saveDocumentRequirements(db, {
      documentRequirements: [
        ...snapshot.documentRequirements,
        {
          levelId: level.id,
          registrationType: 'renewal',
          nameAr: 'نسخة من عقد الازدياد',
          nameFr: 'Copie de l’acte de naissance',
          sortOrder: 0,
        },
      ],
    })
    const renewalStudent = createStudent(db, {
      massarNumber: 'DOC-RENEWAL-1',
      surname: 'العلوي',
      firstName: 'مريم',
      classId: schoolClass.id,
      registrationType: 'renewal',
    })
    const renewalProfile = getStudentProfile(db, renewalStudent.id)
    assert.deepEqual(renewalProfile.documentChecklist.map((item) => item.name), ['نسخة من عقد الازدياد'])
    assert.equal(renewalProfile.documentChecklist[0].status, 'missing')
    assert.equal(getStudentProfile(db, newStudent.id).documentChecklist[0].status, 'received')
    assert.equal(db.prepare('SELECT status FROM student_enrollment_documents WHERE requirement_id = ?').get(departureDocument.id).status, 'received')
  })
})

test('legacy enrollment types can be classified manually and Excel imports keep their chosen type', () => {
  withDatabase((db) => {
    const schoolClass = getSettingsSnapshot(db, 'ar').classes.find((item) => item.name === 'CP-1')
    const legacy = createStudent(db, {
      massarNumber: 'DOC-LEGACY-1',
      surname: 'المنصوري',
      firstName: 'يوسف',
      classId: schoolClass.id,
    })
    db.prepare("UPDATE student_enrollments SET registration_type = 'unassigned' WHERE student_id = ?").run(legacy.id)
    assert.equal(getStudents(db)[0].registrationType, 'unassigned')
    const classified = updateStudent(db, legacy.id, {
      massarNumber: legacy.massarNumber,
      surname: legacy.surname,
      firstName: legacy.firstName,
      classId: schoolClass.id,
      registrationType: 'renewal',
    })
    assert.equal(classified.registrationType, 'renewal')

    const result = importStudents(db, {
      students: [{
        massarNumber: 'DOC-IMPORT-1',
        surname: 'بناني',
        firstName: 'آدم',
        classId: schoolClass.id,
        registrationType: 'new',
      }],
    })
    assert.equal(result.imported[0].registrationType, 'new')
    assert.equal(db.prepare(`
      SELECT registration_type FROM student_enrollments WHERE student_id = ?
    `).get(result.imported[0].id).registration_type, 'new')
  })
})

test('HTTP API serves settings and persists updates on localhost', async () => {
  const app = createSettingsServer({ databasePath: ':memory:', port: 0 })
  try {
    const address = await app.listen()
    const baseUrl = `http://127.0.0.1:${address.port}`
    const health = await fetch(`${baseUrl}/api/health`)
    assert.equal(health.status, 200)
    const response = await fetch(`${baseUrl}/api/settings?locale=fr`)
    assert.equal(response.status, 200)
    const snapshot = await response.json()
    assert.equal(snapshot.levels.find((level) => level.code === 'CP').name, 'Première année primaire')

    const updated = await fetch(`${baseUrl}/api/settings/institution?locale=fr`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...snapshot.institution, nameFr: 'École mise à jour' }),
    })
    assert.equal(updated.status, 200)
    assert.equal((await updated.json()).settings.institution.nameFr, 'École mise à jour')

    const studentsResponse = await fetch(`${baseUrl}/api/students?locale=fr`)
    assert.equal(studentsResponse.status, 200)
    assert.deepEqual((await studentsResponse.json()).students, [])

    const classId = snapshot.classes.find((schoolClass) => schoolClass.name === 'CP-1').id
    const createdStudentResponse = await fetch(`${baseUrl}/api/students?locale=fr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ massarNumber: 'API-1', surname: 'Martin', firstName: 'Lina', classId }),
    })
    assert.equal(createdStudentResponse.status, 201)
    const createdStudent = (await createdStudentResponse.json()).student
    assert.equal(createdStudent.className, 'CP-1')
    const profileResponse = await fetch(`${baseUrl}/api/students/${createdStudent.id}?locale=fr`)
    assert.equal(profileResponse.status, 200)
    const studentProfile = (await profileResponse.json()).student
    assert.equal(studentProfile.documentChecklist[0].status, 'missing')
    const documentStatusResponse = await fetch(
      `${baseUrl}/api/students/${createdStudent.id}/documents/${studentProfile.documentChecklist[0].requirementId}?locale=fr`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'received' }),
      },
    )
    assert.equal(documentStatusResponse.status, 200)
    assert.equal((await documentStatusResponse.json()).student.documentChecklist[0].status, 'received')

    const pendingUpdate = await fetch(`${baseUrl}/api/students/${createdStudent.id}?locale=fr`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        massarNumber: createdStudent.massarNumber,
        surname: createdStudent.surname,
        firstName: createdStudent.firstName,
        gender: '',
        birthDate: '',
        birthPlace: '',
        fatherName: '',
        phone: '',
        classId,
        status: 'pending',
      }),
    })
    assert.equal(pendingUpdate.status, 200)
    assert.equal((await pendingUpdate.json()).student.status, 'pending')

    const photoResponse = await fetch(`${baseUrl}/api/students/${createdStudent.id}/photo?locale=fr`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: 'data:image/png;base64,eA==' }),
    })
    assert.equal(photoResponse.status, 200)
    assert.equal((await photoResponse.json()).student.hasPhoto, true)
    const photoDownload = await fetch(`${baseUrl}/api/students/${createdStudent.id}/photo`)
    assert.equal(photoDownload.status, 200)
    assert.equal(photoDownload.headers.get('content-type'), 'image/png')
    const deleted = await fetch(`${baseUrl}/api/students/${createdStudent.id}?locale=fr`, { method: 'DELETE' })
    assert.equal(deleted.status, 200)
    const activeStudents = await (await fetch(`${baseUrl}/api/students?locale=fr`)).json()
    assert.equal(activeStudents.students.length, 0)
  } finally {
    await app.close()
  }
})

test('API refuses unauthenticated network binding', () => {
  assert.throws(() => createSettingsServer({ databasePath: ':memory:', host: '0.0.0.0' }), /only binds to localhost/)
})
