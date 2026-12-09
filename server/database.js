import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const serverDirectory = dirname(fileURLToPath(import.meta.url))
const defaultDatabasePath = join(serverDirectory, '..', 'data', 'school.sqlite')
const migrationFiles = [
  { version: 1, name: 'settings', path: join(serverDirectory, 'migrations', '001_settings.sql') },
  { version: 2, name: 'students', path: join(serverDirectory, 'migrations', '002_students.sql') },
  { version: 3, name: 'enrollment-documents', path: join(serverDirectory, 'migrations', '003_enrollment_documents.sql') },
  { version: 4, name: 'registration-details', path: join(serverDirectory, 'migrations', '004_registration_details.sql') },
  { version: 5, name: 'standard-documents', path: join(serverDirectory, 'migrations', '005_standard_documents.sql') },
  { version: 6, name: 'users-and-roles', path: join(serverDirectory, 'migrations', '006_users_and_roles.sql') },
  { version: 7, name: 'receipt-and-stage', path: join(serverDirectory, 'migrations', '007_receipt_and_stage.sql') },
  { version: 8, name: 'student-discounts', path: join(serverDirectory, 'migrations', '008_student_discounts.sql') },
  { version: 9, name: 'student-payments', path: join(serverDirectory, 'migrations', '009_student_payments.sql') },
  { version: 10, name: 'school-expenses', path: join(serverDirectory, 'migrations', '010_school_expenses.sql') },
  { version: 11, name: 'staff-and-payroll', path: join(serverDirectory, 'migrations', '011_staff_and_payroll.sql') },
  { version: 12, name: 'staff-details', path: join(serverDirectory, 'migrations', '012_staff_details.sql') },
  { version: 13, name: 'school-subjects', path: join(serverDirectory, 'migrations', '013_school_subjects.sql') },
  { version: 14, name: 'timetables-and-attendance', path: join(serverDirectory, 'migrations', '014_timetables_and_attendance.sql') },
  { version: 15, name: 'student-lesson-attendance', path: join(serverDirectory, 'migrations', '015_student_lesson_attendance.sql') },
  { version: 16, name: 'absence-actions', path: join(serverDirectory, 'migrations', '016_absence_actions.sql') },
  { version: 17, name: 'staff-lesson-attendance', path: join(serverDirectory, 'migrations', '017_staff_lesson_attendance.sql') },
  { version: 18, name: 'timetable-lesson-groups', path: join(serverDirectory, 'migrations', '018_timetable_lesson_groups.sql') },
]
const timestamp = () => new Date().toISOString()

const defaultCycles = [
  { code: 'PRES', nameAr: 'التعليم الأولي', nameFr: 'Préscolaire', descriptionAr: 'مرحلة التعليم الأولي', descriptionFr: 'Éducation préscolaire' },
  { code: 'PRIM', nameAr: 'الابتدائي', nameFr: 'Primaire', descriptionAr: 'تعليم المستوى الابتدائي', descriptionFr: 'Cycle primaire' },
  { code: 'COLL', nameAr: 'الثانوي الإعدادي', nameFr: 'Collège', descriptionAr: 'السلك الثانوي الإعدادي', descriptionFr: 'Cycle secondaire collégial' },
  { code: 'LYCE', nameAr: 'الثانوي التأهيلي', nameFr: 'Lycée', descriptionAr: 'السلك الثانوي التأهيلي', descriptionFr: 'Cycle secondaire qualifiant' },
]

const defaultLevels = [
  { cycle: 'PRES', code: 'MG', nameAr: 'المستوى الأول ما قبل التمدرس', nameFr: 'Première année préscolaire' },
  { cycle: 'PRES', code: 'GS', nameAr: 'المستوى الثاني ما قبل التمدرس', nameFr: 'Deuxième année préscolaire' },
  { cycle: 'PRIM', code: 'CP', nameAr: 'الأول ابتدائي', nameFr: 'Première année primaire' },
  { cycle: 'PRIM', code: 'CE1', nameAr: 'الثاني ابتدائي', nameFr: 'Deuxième année primaire' },
  { cycle: 'PRIM', code: 'CE2', nameAr: 'الثالث ابتدائي', nameFr: 'Troisième année primaire' },
  { cycle: 'PRIM', code: 'CM1', nameAr: 'الرابع ابتدائي', nameFr: 'Quatrième année primaire' },
  { cycle: 'PRIM', code: 'CM2', nameAr: 'الخامس ابتدائي', nameFr: 'Cinquième année primaire' },
  { cycle: 'PRIM', code: '6AP', nameAr: 'السادس ابتدائي', nameFr: 'Sixième année primaire' },
  { cycle: 'COLL', code: '1APIC', nameAr: 'السنة الأولى إعدادي', nameFr: '1re année du collège' },
  { cycle: 'COLL', code: '2APIC', nameAr: 'السنة الثانية إعدادي', nameFr: '2e année du collège' },
  { cycle: 'COLL', code: '3APIC', nameAr: 'السنة الثالثة إعدادي', nameFr: '3e année du collège' },
  { cycle: 'LYCE', code: 'TC', nameAr: 'الجذع المشترك', nameFr: 'Tronc commun' },
  { cycle: 'LYCE', code: '1BAC', nameAr: 'السنة الأولى باكالوريا', nameFr: '1re année du baccalauréat' },
  { cycle: 'LYCE', code: '2BAC', nameAr: 'السنة الثانية باكالوريا', nameFr: '2e année du baccalauréat' },
]

const defaultClasses = [
  { level: 'MG', name: 'MG-1', capacity: 22 },
  { level: 'GS', name: 'GS-1', capacity: 22 },
  { level: 'CP', name: 'CP-1', capacity: 28 },
  { level: 'CP', name: 'CP-2', capacity: 28 },
  { level: 'CE1', name: 'CE1-1', capacity: 28 },
  { level: 'CE1', name: 'CE1-2', capacity: 28 },
  { level: 'CE2', name: 'CE2-1', capacity: 28 },
  { level: 'CE2', name: 'CE2-2', capacity: 28 },
  { level: 'CM1', name: 'CM1-1', capacity: 28 },
  { level: 'CM1', name: 'CM1-2', capacity: 28 },
  { level: 'CM2', name: 'CM2-1', capacity: 28 },
  { level: 'CM2', name: 'CM2-2', capacity: 28 },
  { level: '6AP', name: '6AP-1', capacity: 28 },
  { level: '6AP', name: '6AP-2', capacity: 28 },
  { level: '1APIC', nameAr: 'الإعدادي الأول أ', nameFr: '1APIC', capacity: 30 },
  { level: '2BAC', nameAr: 'بكالوريا علوم أ', nameFr: '2BAC Sciences A', capacity: 32 },
]

const defaultServices = [
  { code: 'TRANSPORT', nameAr: 'النقل المدرسي', nameFr: 'Transport scolaire', period: 'monthly', sort: 1 },
  { code: 'CANTEEN', nameAr: 'المطعم المدرسي', nameFr: 'Cantine scolaire', period: 'monthly', sort: 2 },
  { code: 'AFTER_SCHOOL_CARE', nameAr: 'الحراسة التربوية', nameFr: 'Garde pédagogique', period: 'monthly', sort: 3 },
  { code: 'EXTRACURRICULAR', nameAr: 'الأنشطة الموازية', nameFr: 'Activités parascolaires', period: 'annual', sort: 4 },
  { code: 'CLUBS', nameAr: 'الأندية والورشات', nameFr: 'Clubs et ateliers', period: 'annual', sort: 5 },
  { code: 'HEALTH_SUPPORT', nameAr: 'الصحة والرفاه', nameFr: 'Santé et bien-être', period: 'annual', sort: 6 },
  { code: 'LIBRARY', nameAr: 'المكتبة', nameFr: 'Bibliothèque', period: 'annual', sort: 7 },
]

export function withTransaction(db, callback) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = callback()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )
  `)

  const hasMigration = db.prepare('SELECT 1 FROM schema_migrations WHERE version = ?')
  const markMigration = db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')

  for (const migration of migrationFiles) {
    if (hasMigration.get(migration.version)) continue
    const sql = readFileSync(migration.path, 'utf8')
    withTransaction(db, () => {
      db.exec(sql)
      markMigration.run(migration.version, migration.name, timestamp())
    })
  }
}

function seedDefaultSettings(db) {
  if (db.prepare('SELECT 1 FROM institutions LIMIT 1').get()) return

  withTransaction(db, () => {
    const now = timestamp()
    const institutionId = randomUUID()
    const yearId = randomUUID()

    db.prepare(`
      INSERT INTO institutions (
        id, identifier, name_ar, name_fr, type, founder, director, region,
        directorate, custom_directorate, phone, email, city, address, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      institutionId, 'MRK-024-2026', 'المؤسسة التعليمية', 'Établissement scolaire', 'multi-cycle', '', '', '',
      '', '', '+212 5 22 45 18 20', 'contact@school.ma', 'الدار البيضاء',
      '18 شارع المسيرة، الدار البيضاء', now, now,
    )

    db.prepare(`
      INSERT INTO academic_years (id, institution_id, label, starts_on, ends_on, is_current, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `).run(yearId, institutionId, '2026–2027', '2026-09-01', '2027-06-30', now, now)

    const insertCycle = db.prepare(`
      INSERT INTO cycles (
        id, institution_id, code, name_ar, name_fr, description_ar, description_fr, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const cycleIds = new Map()
    defaultCycles.forEach((cycle, index) => {
      const id = randomUUID()
      cycleIds.set(cycle.code, id)
      insertCycle.run(id, institutionId, cycle.code, cycle.nameAr, cycle.nameFr, cycle.descriptionAr, cycle.descriptionFr, index, now, now)
    })

    const insertLevel = db.prepare(`
      INSERT INTO levels (id, institution_id, cycle_id, code, name_ar, name_fr, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const levelIds = new Map()
    defaultLevels.forEach((level, index) => {
      const id = randomUUID()
      levelIds.set(level.code, id)
      insertLevel.run(id, institutionId, cycleIds.get(level.cycle), level.code, level.nameAr, level.nameFr, index, now, now)
    })

    const insertClass = db.prepare(`
      INSERT INTO classes (id, institution_id, level_id, code, name_ar, name_fr, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const insertClassYear = db.prepare(`
      INSERT INTO class_years (id, class_id, academic_year_id, capacity, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    defaultClasses.forEach((schoolClass) => {
      const id = randomUUID()
      const nameAr = schoolClass.nameAr || schoolClass.name
      const nameFr = schoolClass.nameFr || schoolClass.name
      const aliases = { GS1: 'GS', '1AC': '1APIC' }
      const levelId = levelIds.get(schoolClass.level) || levelIds.get(aliases[schoolClass.level.toUpperCase()])
      if (!levelId) throw new Error(`Default class references unknown level: ${schoolClass.level}`)
      insertClass.run(id, institutionId, levelId, null, nameAr, nameFr, now, now)
      insertClassYear.run(randomUUID(), id, yearId, schoolClass.capacity, now, now)
    })

    const insertFeeType = db.prepare(`
      INSERT INTO fee_types (
        id, institution_id, code, category, name_ar, name_fr, billing_period, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const registrationFeeId = randomUUID()
    const tuitionFeeId = randomUUID()
    insertFeeType.run(registrationFeeId, institutionId, 'REGISTRATION', 'registration', 'واجب التسجيل', 'Frais d’inscription', 'once_per_year', 1, now, now)
    insertFeeType.run(tuitionFeeId, institutionId, 'TUITION', 'tuition', 'الواجب الشهري', 'Frais de scolarité', 'monthly', 2, now, now)
    db.prepare(`
      INSERT INTO fee_rates (id, fee_type_id, academic_year_id, level_id, amount_minor, created_at, updated_at)
      VALUES (?, ?, ?, NULL, NULL, ?, ?)
    `).run(randomUUID(), registrationFeeId, yearId, now, now)
    const insertTuitionRate = db.prepare(`
      INSERT INTO fee_rates (id, fee_type_id, academic_year_id, level_id, amount_minor, created_at, updated_at)
      VALUES (?, ?, ?, ?, NULL, ?, ?)
    `)
    for (const levelId of levelIds.values()) insertTuitionRate.run(randomUUID(), tuitionFeeId, yearId, levelId, now, now)

    const insertService = db.prepare(`
      INSERT INTO services (
        id, institution_id, code, name_ar, name_fr, billing_period, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const insertServiceRate = db.prepare(`
      INSERT INTO service_rates (id, service_id, academic_year_id, amount_minor, created_at, updated_at)
      VALUES (?, ?, ?, NULL, ?, ?)
    `)
    for (const service of defaultServices) {
      const id = randomUUID()
      insertService.run(id, institutionId, service.code, service.nameAr, service.nameFr, service.period, service.sort, now, now)
      insertServiceRate.run(randomUUID(), id, yearId, now, now)
    }

    const insertPreference = db.prepare(`
      INSERT INTO user_preferences (id, institution_id, user_key, preference_key, value_json, updated_at)
      VALUES (?, ?, 'local-admin', ?, ?, ?)
    `)
    insertPreference.run(randomUUID(), institutionId, 'themeMode', JSON.stringify('light'), now)
    insertPreference.run(randomUUID(), institutionId, 'themePalette', JSON.stringify('violet'), now)
  })
}

function seedDefaultEnrollmentDocuments(db) {
  const seedKey = 'enrollment-documents-v1'
  if (db.prepare('SELECT 1 FROM settings_migrations WHERE migration_key = ?').get(seedKey)) return

  withTransaction(db, () => {
    const now = timestamp()
    const institutions = db.prepare('SELECT id FROM institutions WHERE deleted_at IS NULL').all()
    const insertRequirement = db.prepare(`
      INSERT INTO enrollment_document_requirements (
        id, institution_id, level_id, registration_type, name_ar, name_fr,
        sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, 'new', ?, ?, 0, ?, ?)
    `)
    for (const institution of institutions) {
      const levels = db.prepare(`
        SELECT id FROM levels
        WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL
      `).all(institution.id)
      for (const level of levels) {
        insertRequirement.run(randomUUID(), institution.id, level.id, 'شهادة المغادرة', 'Certificat de départ', now, now)
      }
    }
    db.prepare('INSERT INTO settings_migrations (migration_key, completed_at) VALUES (?, ?)')
      .run(seedKey, now)
  })
}

const defaultSubjects = [
  { code: 'AR', nameAr: 'اللغة العربية', nameFr: 'Langue arabe' },
  { code: 'FR', nameAr: 'اللغة الفرنسية', nameFr: 'Langue française' },
  { code: 'MATH', nameAr: 'الرياضيات', nameFr: 'Mathématiques' },
  { code: 'SCI', nameAr: 'النشاط العلمي', nameFr: 'Éveil scientifique' },
  { code: 'PC', nameAr: 'الفيزياء والكيمياء', nameFr: 'Physique-Chimie' },
  { code: 'SVT', nameAr: 'علوم الحياة والأرض', nameFr: 'SVT' },
  { code: 'HG', nameAr: 'التاريخ والجغرافيا', nameFr: 'Histoire-Géographie' },
  { code: 'ISL', nameAr: 'التربية الإسلامية', nameFr: 'Éducation islamique' },
  { code: 'ANG', nameAr: 'اللغة الإنجليزية', nameFr: 'Anglais' },
  { code: 'INFO', nameAr: 'المعلوميات', nameFr: 'Informatique' },
  { code: 'EPS', nameAr: 'التربية البدنية', nameFr: 'Éducation physique' },
]

function seedDefaultSubjects(db) {
  const seedKey = 'default-school-subjects-v1'
  if (db.prepare('SELECT 1 FROM settings_migrations WHERE migration_key = ?').get(seedKey)) return
  const institutions = db.prepare('SELECT id FROM institutions WHERE deleted_at IS NULL').all()
  if (!institutions.length) return

  withTransaction(db, () => {
    const now = timestamp()
    const insertSubject = db.prepare(`
      INSERT INTO subjects (
        id, institution_id, code, name_ar, name_fr, sort_order, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `)
    for (const institution of institutions) {
      defaultSubjects.forEach((subject, index) => {
        insertSubject.run(
          randomUUID(),
          institution.id,
          subject.code,
          subject.nameAr,
          subject.nameFr,
          index,
          now,
          now,
        )
      })
    }
    db.prepare('INSERT INTO settings_migrations (migration_key, completed_at) VALUES (?, ?)')
      .run(seedKey, now)
  })
}

function seedDemoTimetable(db) {
  const seedKey = 'demo-timetable-seed-v2'
  if (db.prepare('SELECT 1 FROM settings_migrations WHERE migration_key = ?').get(seedKey)) return
  const institution = db.prepare('SELECT id FROM institutions WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1').get()
  if (!institution) return
  const year = db.prepare(
    'SELECT id FROM academic_years WHERE institution_id = ? AND is_current = 1 AND deleted_at IS NULL LIMIT 1',
  ).get(institution.id)
  if (!year) return

  withTransaction(db, () => {
    const now = timestamp()
    // Clean up any over-seeded v1 demo slots that caused teacher conflicts
    db.prepare("DELETE FROM timetable_slots WHERE institution_id = ? AND room LIKE 'قاعة %'").run(institution.id)
    let teachers = db.prepare(`
      SELECT id, full_name FROM staff_members
      WHERE institution_id = ? AND deleted_at IS NULL AND category IN ('teacher_permanent', 'teacher_hourly')
      ORDER BY created_at
    `).all(institution.id)

    if (!teachers.length) {
      const demoTeachers = [
        { name: 'الأستاذة سلمى العلمي', cat: 'teacher_permanent', role: 'اللغة العربية', sal: 4500 },
        { name: 'الأستاذ كريم بناني', cat: 'teacher_permanent', role: 'الرياضيات', sal: 4800 },
        { name: 'الأستاذة نادية الإدريسي', cat: 'teacher_permanent', role: 'اللغة الفرنسية', sal: 4600 },
        { name: 'الأستاذ يوسف التازي', cat: 'teacher_hourly', role: 'النشاط العلمي', sal: 120 },
      ]
      const insertStaff = db.prepare(`
        INSERT INTO staff_members (
          id, institution_id, full_name, category, role_title, details_json, status,
          salary_type, base_salary, payment_method, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, '{}', 'active', ?, ?, 'cash', ?, ?)
      `)
      for (const dt of demoTeachers) {
        const id = randomUUID()
        insertStaff.run(id, institution.id, dt.name, dt.cat, dt.role, dt.cat === 'teacher_hourly' ? 'hourly' : 'monthly', dt.sal, now, now)
      }
      teachers = db.prepare(`
        SELECT id, full_name FROM staff_members
        WHERE institution_id = ? AND deleted_at IS NULL AND category IN ('teacher_permanent', 'teacher_hourly')
        ORDER BY created_at
      `).all(institution.id)
    }

    const subjects = db.prepare(`
      SELECT id, name_ar FROM subjects
      WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL
      ORDER BY sort_order LIMIT 6
    `).all(institution.id)

    const classes = db.prepare(`
      SELECT id FROM classes
      WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL
      ORDER BY name_ar
    `).all(institution.id)

    if (subjects.length && teachers.length && classes.length) {
      const insertSlot = db.prepare(`
        INSERT OR IGNORE INTO timetable_slots (
          id, institution_id, academic_year_id, class_id, day_of_week, slot_index,
          subject_id, subject_name, teacher_id, teacher_name, room, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      const parallelClasses = classes.slice(0, teachers.length)
      parallelClasses.forEach((cls, classOffset) => {
        for (let day = 1; day <= 6; day += 1) {
          const maxSlots = day === 6 ? 4 : 6
          for (let slot = 1; slot <= maxSlots; slot += 1) {
            const idx = (slot + classOffset) % teachers.length
            const subj = subjects[(day + slot + classOffset) % subjects.length]
            const tch = teachers[idx]
            const room = `قاعة ${classOffset + 1}`
            insertSlot.run(
              randomUUID(), institution.id, year.id, cls.id, day, slot,
              subj.id, subj.name_ar, tch.id, tch.full_name, room, now, now,
            )
          }
        }
      })
    }

    db.prepare('INSERT INTO settings_migrations (migration_key, completed_at) VALUES (?, ?)')
      .run(seedKey, now)
  })
}

export function openDatabase(databasePath = process.env.DATABASE_PATH || defaultDatabasePath) {
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true })
  const db = new DatabaseSync(databasePath)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  if (databasePath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;')
  migrate(db)
  seedDefaultSettings(db)
  seedDefaultEnrollmentDocuments(db)
  seedDefaultSubjects(db)
  if (databasePath !== ':memory:') seedDemoTimetable(db)
  return db
}

export function writeOutbox(db, institutionId, entityType, entityId, operation, baseVersion, payload) {
  db.prepare(`
    INSERT INTO sync_outbox (
      id, institution_id, entity_type, entity_id, operation, base_version, payload_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), institutionId, entityType, entityId, operation, baseVersion, JSON.stringify(payload), timestamp())
}

export function checksum(content) {
  return createHash('sha256').update(content).digest('hex')
}
