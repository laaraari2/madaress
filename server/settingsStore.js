import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { checksum, withTransaction, writeOutbox } from './database.js'
import { DEFAULT_TIMETABLE_SCHEDULE, TIMETABLE_DAYS, TIMETABLE_TIME_SLOTS } from '../src/data/timetableConstants.js'

const MAX_LOGO_BYTES = 2 * 1024 * 1024
const PRICE_REGISTRATION_KEY = 'institution-registration-fee'
const serviceKeys = {
  transport: 'TRANSPORT',
  canteen: 'CANTEEN',
  afterSchoolCare: 'AFTER_SCHOOL_CARE',
  extracurricular: 'EXTRACURRICULAR',
  clubs: 'CLUBS',
  healthSupport: 'HEALTH_SUPPORT',
  library: 'LIBRARY',
}
const legacyLevelCodeAliases = { MG1: 'MG', '1AC': '1APIC' }
const isValidClockTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const clockTimeToMinutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
const normalizeTimetableSchedule = (schedule) => {
  const validDays = Array.isArray(schedule?.days)
    ? TIMETABLE_DAYS.filter((day) => schedule.days.includes(day.id)).map((day) => day.id)
    : [...DEFAULT_TIMETABLE_SCHEDULE.days]
  const periodCount = Number(schedule?.periodCount)
  const periods = TIMETABLE_TIME_SLOTS.map((defaultPeriod) => {
    const savedPeriod = Array.isArray(schedule?.periods)
      ? schedule.periods.find((period) => period.id === defaultPeriod.id)
      : null
    const savedRangeIsValid = isValidClockTime(savedPeriod?.start)
      && isValidClockTime(savedPeriod?.end)
      && clockTimeToMinutes(savedPeriod.end) > clockTimeToMinutes(savedPeriod.start)
    const start = savedRangeIsValid ? savedPeriod.start : defaultPeriod.start
    const end = savedRangeIsValid ? savedPeriod.end : defaultPeriod.end
    return { id: defaultPeriod.id, start, end }
  })
  return {
    days: validDays.length ? validDays : [...DEFAULT_TIMETABLE_SCHEDULE.days],
    periodCount: Number.isInteger(periodCount) && periodCount >= 1 && periodCount <= TIMETABLE_TIME_SLOTS.length
      ? periodCount
      : DEFAULT_TIMETABLE_SCHEDULE.periodCount,
    periods,
  }
}

export class SettingsError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.name = 'SettingsError'
    this.status = status
  }
}

const now = () => new Date().toISOString()
const requireObject = (value, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SettingsError(`${label} must be an object.`)
  return value
}
const requireText = (value, label, maxLength = 500) => {
  if (typeof value !== 'string' || value.length > maxLength) throw new SettingsError(`${label} is invalid.`)
  return value.trim()
}
const amountToMinor = (value) => {
  if (value === '' || value === null || value === undefined) return null
  const text = String(value).trim()
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) throw new SettingsError('Amounts must be non-negative with at most two decimal places.')
  const minor = Math.round(Number(text) * 100)
  if (!Number.isSafeInteger(minor)) throw new SettingsError('Amount is outside the supported range.')
  return minor
}
const amountFromMinor = (value) => {
  if (value === null || value === undefined) return ''
  return (value / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}
const localName = (row, locale) => locale === 'fr' ? row.name_fr : row.name_ar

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

function initializeAcademicYear(db, institutionId, sourceYearId, targetYearId) {
  const timestamp = now()
  const classes = db.prepare(`
    SELECT classes.id AS class_id, class_years.capacity, class_years.sync_version
    FROM classes
    LEFT JOIN class_years ON class_years.class_id = classes.id
      AND class_years.academic_year_id = ? AND class_years.deleted_at IS NULL
    WHERE classes.institution_id = ? AND classes.is_active = 1 AND classes.deleted_at IS NULL
  `).all(sourceYearId, institutionId)
  for (const schoolClass of classes) {
    const existing = db.prepare('SELECT id FROM class_years WHERE class_id = ? AND academic_year_id = ?').get(schoolClass.class_id, targetYearId)
    if (existing) continue
    const id = randomUUID()
    const capacity = Number(schoolClass.capacity) || 30
    db.prepare(`
      INSERT INTO class_years (id, class_id, academic_year_id, capacity, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, schoolClass.class_id, targetYearId, capacity, timestamp, timestamp)
    addOutbox(db, institutionId, 'class_year', id, { classId: schoolClass.class_id, capacity })
  }

  const feeRates = db.prepare(`
    SELECT fee_types.code, fee_rates.level_id, fee_rates.amount_minor
    FROM fee_rates JOIN fee_types ON fee_types.id = fee_rates.fee_type_id
    WHERE fee_types.institution_id = ? AND fee_rates.academic_year_id = ? AND fee_rates.deleted_at IS NULL
  `).all(institutionId, sourceYearId)
  const targetFeeTypes = db.prepare('SELECT * FROM fee_types WHERE institution_id = ? AND deleted_at IS NULL').all(institutionId)
  for (const feeType of targetFeeTypes) {
    const activeLevels = feeType.category === 'tuition'
      ? db.prepare('SELECT id FROM levels WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL').all(institutionId)
      : [null]
    for (const level of activeLevels) {
      const levelId = level?.id ?? null
      const sourceRate = feeRates.find((rate) => rate.code === feeType.code && rate.level_id === levelId)
      const alreadyExists = db.prepare(`
        SELECT 1 FROM fee_rates
        WHERE fee_type_id = ? AND academic_year_id = ? AND level_id IS ?
      `).get(feeType.id, targetYearId, levelId)
      if (alreadyExists) continue
      const id = randomUUID()
      db.prepare(`
        INSERT INTO fee_rates (id, fee_type_id, academic_year_id, level_id, amount_minor, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, feeType.id, targetYearId, levelId, sourceRate?.amount_minor ?? null, timestamp, timestamp)
      addOutbox(db, institutionId, 'fee_rate', id, { feeTypeCode: feeType.code, levelId, amountMinor: sourceRate?.amount_minor ?? null })
    }
  }

  const sourceServiceRates = db.prepare(`
    SELECT services.code, service_rates.amount_minor
    FROM services LEFT JOIN service_rates ON service_rates.service_id = services.id
      AND service_rates.academic_year_id = ? AND service_rates.deleted_at IS NULL
    WHERE services.institution_id = ? AND services.deleted_at IS NULL
  `).all(sourceYearId, institutionId)
  const targetServices = db.prepare('SELECT * FROM services WHERE institution_id = ? AND deleted_at IS NULL').all(institutionId)
  for (const service of targetServices) {
    const existing = db.prepare('SELECT 1 FROM service_rates WHERE service_id = ? AND academic_year_id = ?')
      .get(service.id, targetYearId)
    if (existing) continue
    const amount = sourceServiceRates.find((rate) => rate.code === service.code)?.amount_minor ?? null
    const id = randomUUID()
    db.prepare(`
      INSERT INTO service_rates (id, service_id, academic_year_id, amount_minor, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, service.id, targetYearId, amount, timestamp, timestamp)
    addOutbox(db, institutionId, 'service_rate', id, { serviceCode: service.code, amountMinor: amount })
  }
}

function addOutbox(db, institutionId, entityType, entityId, payload, baseVersion = null, operation = 'upsert') {
  writeOutbox(db, institutionId, entityType, entityId, operation, baseVersion, payload)
}

function setPreference(db, institutionId, key, value) {
  const existing = db.prepare(`
    SELECT * FROM user_preferences
    WHERE institution_id = ? AND user_key = 'local-admin' AND preference_key = ?
  `).get(institutionId, key)
  const updatedAt = now()
  const serialized = JSON.stringify(value)
  if (existing?.value_json === serialized) return
  if (existing) {
    db.prepare(`
      UPDATE user_preferences SET value_json = ?, updated_at = ?, sync_version = sync_version + 1
      WHERE id = ?
    `).run(serialized, updatedAt, existing.id)
    addOutbox(db, institutionId, 'user_preference', existing.id, { key, value }, existing.sync_version)
  } else {
    const id = randomUUID()
    db.prepare(`
      INSERT INTO user_preferences (id, institution_id, user_key, preference_key, value_json, updated_at)
      VALUES (?, ?, 'local-admin', ?, ?, ?)
    `).run(id, institutionId, key, serialized, updatedAt)
    addOutbox(db, institutionId, 'user_preference', id, { key, value }, null)
  }
}

function saveLogo(db, institutionId, dataUrl) {
  if (dataUrl === null || dataUrl === '') {
    const existing = db.prepare(`
      SELECT * FROM institution_assets
      WHERE institution_id = ? AND asset_type = 'logo' AND deleted_at IS NULL
    `).get(institutionId)
    if (!existing) return
    db.prepare('UPDATE institution_assets SET deleted_at = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
      .run(now(), now(), existing.id)
    addOutbox(db, institutionId, 'institution_asset', existing.id, { assetType: 'logo' }, existing.sync_version, 'delete')
    return
  }

  if (typeof dataUrl !== 'string') throw new SettingsError('Logo data must be an image data URL.')
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
  if (!match) throw new SettingsError('Logo must be a PNG, JPEG, or WebP image.')
  const [, mimeType, encoded] = match
  const content = Buffer.from(encoded, 'base64')
  if (!content.length || content.length > MAX_LOGO_BYTES) throw new SettingsError('Logo must not exceed 2 MiB.')
  const digest = checksum(content)
  const existing = db.prepare(`
    SELECT * FROM institution_assets
    WHERE institution_id = ? AND asset_type = 'logo'
  `).get(institutionId)
  const updatedAt = now()
  if (existing && existing.checksum === digest && existing.deleted_at === null) return
  if (existing) {
    db.prepare(`
      UPDATE institution_assets
      SET mime_type = ?, content = ?, checksum = ?, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1
      WHERE id = ?
    `).run(mimeType, content, digest, updatedAt, existing.id)
    addOutbox(db, institutionId, 'institution_asset', existing.id, { assetType: 'logo', mimeType, checksum: digest, dataUrl }, existing.sync_version)
  } else {
    const id = randomUUID()
    db.prepare(`
      INSERT INTO institution_assets (id, institution_id, asset_type, mime_type, content, checksum, created_at, updated_at)
      VALUES (?, ?, 'logo', ?, ?, ?, ?, ?)
    `).run(id, institutionId, mimeType, content, digest, updatedAt, updatedAt)
    addOutbox(db, institutionId, 'institution_asset', id, { assetType: 'logo', mimeType, checksum: digest, dataUrl })
  }
}

export function getSettingsSnapshot(db, locale = 'ar') {
  const selectedLocale = locale === 'fr' ? 'fr' : 'ar'
  const institution = getInstitution(db)
  const year = currentYear(db, institution.id)
  const cycles = db.prepare(`
    SELECT * FROM cycles
    WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL
    ORDER BY sort_order, code
  `).all(institution.id)
  const levels = db.prepare(`
    SELECT levels.*, cycles.code AS cycle_code, cycles.name_ar AS cycle_name_ar, cycles.name_fr AS cycle_name_fr
    FROM levels JOIN cycles ON cycles.id = levels.cycle_id
    WHERE levels.institution_id = ? AND levels.is_active = 1 AND levels.deleted_at IS NULL
      AND cycles.is_active = 1 AND cycles.deleted_at IS NULL
    ORDER BY cycles.sort_order, levels.sort_order, levels.code
  `).all(institution.id)
  const classes = db.prepare(`
    SELECT classes.*, levels.code AS level_code, levels.name_ar AS level_name_ar, levels.name_fr AS level_name_fr,
      cycles.code AS cycle_code, cycles.name_ar AS cycle_name_ar, cycles.name_fr AS cycle_name_fr,
      class_years.capacity
    FROM classes
    JOIN levels ON levels.id = classes.level_id
    JOIN cycles ON cycles.id = levels.cycle_id
    JOIN class_years ON class_years.class_id = classes.id
    WHERE classes.institution_id = ? AND classes.is_active = 1 AND classes.deleted_at IS NULL
      AND levels.is_active = 1 AND levels.deleted_at IS NULL
      AND cycles.is_active = 1 AND cycles.deleted_at IS NULL
      AND class_years.academic_year_id = ? AND class_years.is_active = 1 AND class_years.deleted_at IS NULL
    ORDER BY cycles.sort_order, levels.sort_order, classes.name_ar
  `).all(institution.id, year.id)
  const documentRequirements = db.prepare(`
    SELECT enrollment_document_requirements.*, levels.code AS level_code
    FROM enrollment_document_requirements
    JOIN levels ON levels.id = enrollment_document_requirements.level_id
    WHERE enrollment_document_requirements.institution_id = ?
      AND enrollment_document_requirements.is_active = 1
      AND enrollment_document_requirements.deleted_at IS NULL
      AND levels.is_active = 1 AND levels.deleted_at IS NULL
    ORDER BY levels.sort_order, enrollment_document_requirements.registration_type,
      enrollment_document_requirements.sort_order, enrollment_document_requirements.name_ar
  `).all(institution.id)

  const registrationType = db.prepare(`
    SELECT id FROM fee_types WHERE institution_id = ? AND code = 'REGISTRATION' AND deleted_at IS NULL
  `).get(institution.id)
  const tuitionType = db.prepare(`
    SELECT id FROM fee_types WHERE institution_id = ? AND code = 'TUITION' AND deleted_at IS NULL
  `).get(institution.id)
  const pricing = {}
  if (registrationType) {
    const rate = db.prepare(`
      SELECT amount_minor FROM fee_rates
      WHERE fee_type_id = ? AND academic_year_id = ? AND level_id IS NULL AND deleted_at IS NULL
    `).get(registrationType.id, year.id)
    pricing[PRICE_REGISTRATION_KEY] = amountFromMinor(rate?.amount_minor)
  }
  if (tuitionType) {
    const rates = db.prepare(`
      SELECT fee_rates.amount_minor, levels.code AS level_code, cycles.code AS cycle_code
      FROM fee_rates
      JOIN levels ON levels.id = fee_rates.level_id
      JOIN cycles ON cycles.id = levels.cycle_id
      WHERE fee_rates.fee_type_id = ? AND fee_rates.academic_year_id = ? AND fee_rates.deleted_at IS NULL
    `).all(tuitionType.id, year.id)
    for (const rate of rates) {
      pricing[JSON.stringify([rate.cycle_code, rate.level_code])] = amountFromMinor(rate.amount_minor)
    }
  }

  const subjectRows = db.prepare(`
    SELECT * FROM subjects
    WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL
    ORDER BY sort_order, name_ar
  `).all(institution.id)

  const services = {}
  const serviceRows = db.prepare(`
    SELECT services.code, services.is_enabled, service_rates.amount_minor
    FROM services
    LEFT JOIN service_rates ON service_rates.service_id = services.id
      AND service_rates.academic_year_id = ? AND service_rates.deleted_at IS NULL
    WHERE services.institution_id = ? AND services.deleted_at IS NULL
  `).all(year.id, institution.id)
  for (const [serviceKey, code] of Object.entries(serviceKeys)) {
    const service = serviceRows.find((row) => row.code === code)
    services[serviceKey] = {
      enabled: service?.is_enabled === 1,
      amount: amountFromMinor(service?.amount_minor),
    }
  }

  const preferences = {}
  for (const row of db.prepare(`
    SELECT preference_key, value_json FROM user_preferences
    WHERE institution_id = ? AND user_key = 'local-admin'
  `).all(institution.id)) {
    preferences[row.preference_key] = JSON.parse(row.value_json)
  }
  const logo = db.prepare(`
    SELECT mime_type, content FROM institution_assets
    WHERE institution_id = ? AND asset_type = 'logo' AND deleted_at IS NULL
  `).get(institution.id)
  const legacyMigrationRequired = !db.prepare(`
    SELECT 1 FROM settings_migrations WHERE migration_key = 'local-storage-v1'
  `).get()

  return {
    institution: {
      identifier: institution.identifier,
      nameAr: institution.name_ar,
      nameFr: institution.name_fr,
      type: institution.type,
      founder: institution.founder,
      director: institution.director,
      region: institution.region,
      directorate: institution.directorate,
      customDirectorate: institution.custom_directorate,
      phone: institution.phone,
      email: institution.email,
      city: institution.city,
      address: institution.address,
      academicYear: year.label,
    },
    cycles: cycles.map((cycle) => ({
      id: cycle.id,
      name: localName(cycle, selectedLocale),
      nameAr: cycle.name_ar,
      nameFr: cycle.name_fr,
      code: cycle.code,
      desc: selectedLocale === 'fr' ? cycle.description_fr : cycle.description_ar,
      descAr: cycle.description_ar,
      descFr: cycle.description_fr,
    })),
    levels: levels.map((level) => ({
      id: level.id,
      name: selectedLocale === 'fr' ? level.name_fr : level.name_ar,
      nameAr: level.name_ar,
      nameFr: level.name_fr,
      cycle: selectedLocale === 'fr' ? level.cycle_name_fr : level.cycle_name_ar,
      cycleCode: level.cycle_code,
      code: level.code,
    })),
    documentRequirements: documentRequirements.map((requirement) => ({
      id: requirement.id,
      levelId: requirement.level_id,
      levelCode: requirement.level_code,
      registrationType: requirement.registration_type,
      nameAr: requirement.name_ar,
      nameFr: requirement.name_fr,
      sortOrder: requirement.sort_order,
    })),
    classes: classes.map((schoolClass) => ({
      id: schoolClass.id,
      name: selectedLocale === 'fr' ? schoolClass.name_fr : schoolClass.name_ar,
      nameAr: schoolClass.name_ar,
      nameFr: schoolClass.name_fr,
      cycle: selectedLocale === 'fr' ? schoolClass.cycle_name_fr : schoolClass.cycle_name_ar,
      cycleCode: schoolClass.cycle_code,
      level: selectedLocale === 'fr' ? schoolClass.level_name_fr : schoolClass.level_name_ar,
      levelCode: schoolClass.level_code,
      capacity: schoolClass.capacity,
    })),
    subjects: subjectRows.map((subject) => ({
      id: subject.id,
      code: subject.code,
      name: selectedLocale === 'fr' ? (subject.name_fr || subject.name_ar) : subject.name_ar,
      nameAr: subject.name_ar,
      nameFr: subject.name_fr,
    })),
    pricing,
    services,
    institutionLogo: logo ? `data:${logo.mime_type};base64,${Buffer.from(logo.content).toString('base64')}` : '',
    preferences: {
      themeMode: preferences.themeMode === 'dark' ? 'dark' : 'light',
      themePalette: ['violet', 'blue', 'teal'].includes(preferences.themePalette) ? preferences.themePalette : 'blue',
    },
    timetableSchedule: normalizeTimetableSchedule(preferences.timetableSchedule),
    legacyMigrationRequired,
    pendingSyncCount: db.prepare(`
      SELECT COUNT(*) AS count FROM sync_outbox WHERE institution_id = ? AND status = 'pending'
    `).get(institution.id).count,
  }
}

export function saveDocumentRequirements(db, body) {
  const input = requireObject(body, 'Document requirements')
  if (!Array.isArray(input.documentRequirements) || input.documentRequirements.length > 2000) {
    throw new SettingsError('Document requirements must be an array with at most 2000 records.')
  }

  const requirements = input.documentRequirements.map((requirement, index) => {
    requireObject(requirement, 'Document requirement')
    const levelId = requireText(requirement.levelId, 'Level', 100)
    const registrationType = requireText(requirement.registrationType, 'Registration type', 20)
    const nameAr = requireText(requirement.nameAr, 'Arabic document name', 150)
    const nameFr = requireText(requirement.nameFr, 'French document name', 150)
    const sortOrder = requirement.sortOrder === undefined ? index : Number(requirement.sortOrder)
    const id = typeof requirement.id === 'string' ? requirement.id.trim() : ''
    if (!levelId || !nameAr || !nameFr) throw new SettingsError('Level and both document names are required.')
    if (!['new', 'renewal'].includes(registrationType)) throw new SettingsError('Registration type is invalid.')
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 5000) throw new SettingsError('Document order is invalid.')
    if (id.length > 100) throw new SettingsError('Document identifier is invalid.')
    return { id, levelId, registrationType, nameAr, nameFr, sortOrder }
  })

  const submittedIds = new Set()
  for (const requirement of requirements) {
    if (!requirement.id) continue
    if (submittedIds.has(requirement.id)) throw new SettingsError('A document requirement was submitted more than once.')
    submittedIds.add(requirement.id)
  }

  withTransaction(db, () => {
    const institution = getInstitution(db)
    const levels = new Set(db.prepare(`
      SELECT id FROM levels
      WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL
    `).all(institution.id).map((level) => level.id))
    const existingRows = db.prepare(`
      SELECT * FROM enrollment_document_requirements
      WHERE institution_id = ? AND is_active = 1 AND deleted_at IS NULL
    `).all(institution.id)
    const existingById = new Map(existingRows.map((row) => [row.id, row]))
    const activeIds = new Set()
    const timestamp = now()

    for (const requirement of requirements) {
      if (!levels.has(requirement.levelId)) throw new SettingsError('The selected level is not active.', 409)
      const existing = requirement.id ? existingById.get(requirement.id) : null
      if (requirement.id && !existing) throw new SettingsError('Document requirement was not found.', 404)
      const id = existing?.id || randomUUID()
      activeIds.add(id)
      if (existing && existing.level_id === requirement.levelId
        && existing.registration_type === requirement.registrationType
        && existing.name_ar === requirement.nameAr && existing.name_fr === requirement.nameFr
        && existing.sort_order === requirement.sortOrder) continue

      if (existing) {
        db.prepare(`
          UPDATE enrollment_document_requirements
          SET level_id = ?, registration_type = ?, name_ar = ?, name_fr = ?, sort_order = ?,
            is_active = 1, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1
          WHERE id = ?
        `).run(
          requirement.levelId, requirement.registrationType, requirement.nameAr,
          requirement.nameFr, requirement.sortOrder, timestamp, id,
        )
        addOutbox(db, institution.id, 'enrollment_document_requirement', id, {
          levelId: requirement.levelId,
          registrationType: requirement.registrationType,
          nameAr: requirement.nameAr,
          nameFr: requirement.nameFr,
          sortOrder: requirement.sortOrder,
        }, existing.sync_version)
      } else {
        db.prepare(`
          INSERT INTO enrollment_document_requirements (
            id, institution_id, level_id, registration_type, name_ar, name_fr,
            sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id, institution.id, requirement.levelId, requirement.registrationType,
          requirement.nameAr, requirement.nameFr, requirement.sortOrder, timestamp, timestamp,
        )
        addOutbox(db, institution.id, 'enrollment_document_requirement', id, {
          levelId: requirement.levelId,
          registrationType: requirement.registrationType,
          nameAr: requirement.nameAr,
          nameFr: requirement.nameFr,
          sortOrder: requirement.sortOrder,
        })
      }
    }

    for (const existing of existingRows) {
      if (activeIds.has(existing.id)) continue
      db.prepare(`
        UPDATE enrollment_document_requirements
        SET is_active = 0, deleted_at = ?, updated_at = ?, sync_version = sync_version + 1
        WHERE id = ?
      `).run(timestamp, timestamp, existing.id)
      addOutbox(db, institution.id, 'enrollment_document_requirement', existing.id, {
        levelId: existing.level_id,
        registrationType: existing.registration_type,
      }, existing.sync_version, 'delete')
    }
  })
}

export function saveInstitution(db, body) {
  const input = requireObject(body, 'Institution')
  const fields = {
    identifier: requireText(input.identifier, 'Identifier', 100),
    name_ar: requireText(input.nameAr, 'Arabic name', 200),
    name_fr: requireText(input.nameFr, 'French name', 200),
    type: requireText(input.type, 'Institution type', 50),
    founder: requireText(input.founder || '', 'Founder', 200),
    director: requireText(input.director || '', 'Director', 200),
    region: requireText(input.region || '', 'Region', 100),
    directorate: requireText(input.directorate || '', 'Directorate', 100),
    custom_directorate: requireText(input.customDirectorate || '', 'Custom directorate', 200),
    phone: requireText(input.phone || '', 'Phone', 50),
    email: requireText(input.email || '', 'Email', 200),
    city: requireText(input.city || '', 'City', 100),
    address: requireText(input.address || '', 'Address', 500),
  }
  if (!fields.name_ar || !fields.name_fr || !fields.identifier) throw new SettingsError('Institution names and identifier are required.')
  if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) throw new SettingsError('Email address is invalid.')
  const yearLabel = requireText(input.academicYear, 'Academic year', 30)
  if (!yearLabel) throw new SettingsError('Academic year is required.')

  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const updatedAt = now()
    const changed = Object.entries(fields).some(([column, value]) => institution[column] !== value)
    if (changed) {
      try {
        db.prepare(`
          UPDATE institutions SET identifier = ?, name_ar = ?, name_fr = ?, type = ?, founder = ?,
            director = ?, region = ?, directorate = ?, custom_directorate = ?, phone = ?, email = ?,
            city = ?, address = ?, updated_at = ?, sync_version = sync_version + 1
          WHERE id = ?
        `).run(
          fields.identifier, fields.name_ar, fields.name_fr, fields.type, fields.founder, fields.director,
          fields.region, fields.directorate, fields.custom_directorate, fields.phone, fields.email,
          fields.city, fields.address, updatedAt, institution.id,
        )
      } catch (error) {
        if (String(error.message).includes('UNIQUE constraint failed')) throw new SettingsError('Institution identifier is already in use.', 409)
        throw error
      }
      addOutbox(db, institution.id, 'institution', institution.id, fields, institution.sync_version)
    }

    if (year.label !== yearLabel) {
      db.prepare('UPDATE academic_years SET is_current = 0, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
        .run(updatedAt, year.id)
      addOutbox(db, institution.id, 'academic_year', year.id, { label: year.label, isCurrent: false }, year.sync_version)
      let nextYear = db.prepare('SELECT * FROM academic_years WHERE institution_id = ? AND label = ?').get(institution.id, yearLabel)
      if (nextYear) {
        db.prepare('UPDATE academic_years SET is_current = 1, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
          .run(updatedAt, nextYear.id)
      } else {
        const id = randomUUID()
        db.prepare(`
          INSERT INTO academic_years (id, institution_id, label, is_current, created_at, updated_at)
          VALUES (?, ?, ?, 1, ?, ?)
        `).run(id, institution.id, yearLabel, updatedAt, updatedAt)
        nextYear = { id, label: yearLabel, sync_version: null }
      }
      addOutbox(db, institution.id, 'academic_year', nextYear.id, { label: yearLabel, isCurrent: true }, nextYear.sync_version)
      initializeAcademicYear(db, institution.id, year.id, nextYear.id)
    }
  })
}

export function saveStructure(db, body) {
  const input = requireObject(body, 'Structure')
  const locale = input.locale === 'fr' ? 'fr' : 'ar'
  for (const key of ['cycles', 'levels', 'classes']) {
    if (!Array.isArray(input[key])) throw new SettingsError(`${key} must be an array.`)
    if (input[key].length > 500) throw new SettingsError(`${key} contains too many records.`)
  }

  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const timestamp = now()
    const cycleIds = new Map()
    const cycleNameLookup = new Map()
    const activeCycleIds = new Set()
    const seenCycleCodes = new Set()
    const existingCycles = db.prepare('SELECT * FROM cycles WHERE institution_id = ?').all(institution.id)

    input.cycles.forEach((cycle, index) => {
      requireObject(cycle, 'Cycle')
      const code = requireText(cycle.code, 'Cycle code', 30).toUpperCase()
      if (seenCycleCodes.has(code)) throw new SettingsError(`Cycle code ${code} is duplicated in the submitted structure.`, 409)
      seenCycleCodes.add(code)
      const nameAr = requireText(cycle.nameAr || (locale === 'ar' ? cycle.name : ''), 'Cycle Arabic name', 100)
      const nameFr = requireText(cycle.nameFr || (locale === 'fr' ? cycle.name : ''), 'Cycle French name', 100)
      if (!code || !nameAr || !nameFr) throw new SettingsError('Cycle code and both names are required.')
      const existing = existingCycles.find((row) => row.id === cycle.id || row.code === code)
      const id = existing?.id || randomUUID()
      const descriptionAr = requireText(cycle.descAr || (locale === 'ar' ? cycle.desc : existing?.description_ar || ''), 'Cycle description', 200)
      const descriptionFr = requireText(cycle.descFr || (locale === 'fr' ? cycle.desc : existing?.description_fr || ''), 'Cycle description', 200)
      const cycleChanged = !existing || existing.code !== code || existing.name_ar !== nameAr
        || existing.name_fr !== nameFr || existing.description_ar !== descriptionAr
        || existing.description_fr !== descriptionFr || existing.sort_order !== index
        || existing.is_active !== 1 || existing.deleted_at !== null
      if (existing && cycleChanged) {
        db.prepare(`
          UPDATE cycles SET code = ?, name_ar = ?, name_fr = ?, description_ar = ?, description_fr = ?,
            sort_order = ?, is_active = 1, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1
          WHERE id = ?
        `).run(code, nameAr, nameFr, descriptionAr, descriptionFr, index, timestamp, id)
      } else if (!existing) {
        db.prepare(`
          INSERT INTO cycles (id, institution_id, code, name_ar, name_fr, description_ar, description_fr, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, institution.id, code, nameAr, nameFr, descriptionAr, descriptionFr, index, timestamp, timestamp)
      }
      cycleIds.set(code, id)
      cycleNameLookup.set(nameAr, id)
      cycleNameLookup.set(nameFr, id)
      activeCycleIds.add(id)
      if (cycleChanged) addOutbox(db, institution.id, 'cycle', id, { code, nameAr, nameFr, descriptionAr, descriptionFr }, existing?.sync_version ?? null)
    })

    const activeLevelIds = new Set()
    const levelIdsByCode = new Map()
    const levelNameLookup = new Map()
    const seenLevelCodes = new Set()
    const existingLevels = db.prepare('SELECT * FROM levels WHERE institution_id = ?').all(institution.id)
    input.levels.forEach((level, index) => {
      requireObject(level, 'Level')
      const code = requireText(level.code, 'Level code', 30).toUpperCase()
      const cycleCode = level.cycleCode ? String(level.cycleCode).toUpperCase() : ''
      const nameAr = requireText(level.nameAr || (locale === 'ar' ? level.name : ''), 'Level Arabic name', 150)
      const nameFr = requireText(level.nameFr || (locale === 'fr' ? level.name : ''), 'Level French name', 150)
      const cycleId = cycleCode ? cycleIds.get(cycleCode) : cycleNameLookup.get(level.cycle)
      if (!code || !nameAr || !nameFr || !cycleId) throw new SettingsError('Each level must have a code, both names, and a valid cycle.')
      const levelKey = `${cycleId}:${code}`
      if (seenLevelCodes.has(levelKey)) throw new SettingsError(`Level code ${code} is duplicated in its cycle.`, 409)
      seenLevelCodes.add(levelKey)
      const existing = existingLevels.find((row) => row.id === level.id || (row.code === code && row.cycle_id === cycleId))
      const id = existing?.id || randomUUID()
      const levelChanged = !existing || existing.cycle_id !== cycleId || existing.code !== code
        || existing.name_ar !== nameAr || existing.name_fr !== nameFr || existing.sort_order !== index
        || existing.is_active !== 1 || existing.deleted_at !== null
      if (existing && levelChanged) {
        db.prepare(`
          UPDATE levels SET cycle_id = ?, code = ?, name_ar = ?, name_fr = ?, sort_order = ?,
            is_active = 1, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1
          WHERE id = ?
        `).run(cycleId, code, nameAr, nameFr, index, timestamp, id)
      } else if (!existing) {
        db.prepare(`
          INSERT INTO levels (id, institution_id, cycle_id, code, name_ar, name_fr, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, institution.id, cycleId, code, nameAr, nameFr, index, timestamp, timestamp)
        const requirementId = randomUUID()
        db.prepare(`
          INSERT INTO enrollment_document_requirements (
            id, institution_id, level_id, registration_type, name_ar, name_fr,
            sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, 'new', ?, ?, 0, ?, ?)
        `).run(requirementId, institution.id, id, 'شهادة المغادرة', 'Certificat de départ', timestamp, timestamp)
        addOutbox(db, institution.id, 'enrollment_document_requirement', requirementId, {
          levelId: id,
          registrationType: 'new',
          nameAr: 'شهادة المغادرة',
          nameFr: 'Certificat de départ',
          sortOrder: 0,
        })
      }
      activeLevelIds.add(id)
      levelIdsByCode.set(code, id)
      levelNameLookup.set(`${cycleId}:${nameAr}`, id)
      levelNameLookup.set(`${cycleId}:${nameFr}`, id)
      if (levelChanged) addOutbox(db, institution.id, 'level', id, { cycleId, code, nameAr, nameFr }, existing?.sync_version ?? null)
    })

    const activeClassIds = new Set()
    const seenClassNames = new Set()
    const existingClasses = db.prepare('SELECT * FROM classes WHERE institution_id = ?').all(institution.id)
    input.classes.forEach((schoolClass) => {
      requireObject(schoolClass, 'Class')
      const name = requireText(schoolClass.name, 'Class name', 100)
      const cycleId = schoolClass.cycleCode
        ? cycleIds.get(String(schoolClass.cycleCode).toUpperCase())
        : cycleNameLookup.get(schoolClass.cycle)
      const levelId = schoolClass.levelCode
        ? levelIdsByCode.get(String(schoolClass.levelCode).toUpperCase())
        : (cycleId ? levelNameLookup.get(`${cycleId}:${schoolClass.level}`) : null)
      const capacity = Number(schoolClass.capacity)
      if (!name || !levelId || !Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
        throw new SettingsError('Each class must have a name, valid level, and capacity between 1 and 500.')
      }
      const classKey = `${levelId}:${name.toLocaleLowerCase()}`
      if (seenClassNames.has(classKey)) throw new SettingsError(`Class ${name} is duplicated in its level.`, 409)
      seenClassNames.add(classKey)
      const existing = existingClasses.find((row) => row.id === schoolClass.id || (row.level_id === levelId && row.name_ar === name))
      const id = existing?.id || randomUUID()
      const nameAr = requireText(schoolClass.nameAr || name, 'Class Arabic name', 100)
      const nameFr = requireText(schoolClass.nameFr || name, 'Class French name', 100)
      const classChanged = !existing || existing.level_id !== levelId || existing.code !== (schoolClass.code || null)
        || existing.name_ar !== nameAr || existing.name_fr !== nameFr || existing.is_active !== 1 || existing.deleted_at !== null
      if (existing && classChanged) {
        db.prepare(`
          UPDATE classes SET level_id = ?, code = ?, name_ar = ?, name_fr = ?, is_active = 1, deleted_at = NULL,
            updated_at = ?, sync_version = sync_version + 1 WHERE id = ?
        `).run(levelId, schoolClass.code || null, nameAr, nameFr, timestamp, id)
      } else if (!existing) {
        db.prepare(`
          INSERT INTO classes (id, institution_id, level_id, code, name_ar, name_fr, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, institution.id, levelId, schoolClass.code || null, nameAr, nameFr, timestamp, timestamp)
      }
      const classYear = db.prepare('SELECT * FROM class_years WHERE class_id = ? AND academic_year_id = ?').get(id, year.id)
      if (classYear && (classYear.capacity !== capacity || classYear.is_active !== 1 || classYear.deleted_at !== null)) {
        db.prepare(`
          UPDATE class_years SET capacity = ?, is_active = 1, deleted_at = NULL, updated_at = ?, sync_version = sync_version + 1
          WHERE id = ?
        `).run(capacity, timestamp, classYear.id)
        addOutbox(db, institution.id, 'class_year', classYear.id, { classId: id, capacity }, classYear.sync_version)
      } else if (!classYear) {
        const classYearId = randomUUID()
        db.prepare(`
          INSERT INTO class_years (id, class_id, academic_year_id, capacity, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(classYearId, id, year.id, capacity, timestamp, timestamp)
        addOutbox(db, institution.id, 'class_year', classYearId, { classId: id, capacity })
      }
      activeClassIds.add(id)
      if (classChanged) addOutbox(db, institution.id, 'class', id, { levelId, nameAr, nameFr }, existing?.sync_version ?? null)
    })

    for (const cycle of existingCycles) {
      if (activeCycleIds.has(cycle.id) || cycle.deleted_at) continue
      const hasActiveLevels = db.prepare('SELECT 1 FROM levels WHERE cycle_id = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1').get(cycle.id)
      if (hasActiveLevels) throw new SettingsError(`Cannot remove cycle ${cycle.code} while it still has active levels.`, 409)
      db.prepare('UPDATE cycles SET is_active = 0, deleted_at = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
        .run(timestamp, timestamp, cycle.id)
      addOutbox(db, institution.id, 'cycle', cycle.id, { code: cycle.code }, cycle.sync_version, 'delete')
    }
    for (const level of existingLevels) {
      if (activeLevelIds.has(level.id) || level.deleted_at) continue
      const hasActiveClasses = db.prepare('SELECT 1 FROM classes WHERE level_id = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1').get(level.id)
      if (hasActiveClasses) throw new SettingsError(`Cannot remove level ${level.code} while it still has active classes.`, 409)
      db.prepare('UPDATE levels SET is_active = 0, deleted_at = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
        .run(timestamp, timestamp, level.id)
      addOutbox(db, institution.id, 'level', level.id, { code: level.code }, level.sync_version, 'delete')
    }
    for (const schoolClass of existingClasses) {
      if (activeClassIds.has(schoolClass.id) || schoolClass.deleted_at) continue
      db.prepare('UPDATE classes SET is_active = 0, deleted_at = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
        .run(timestamp, timestamp, schoolClass.id)
      db.prepare('UPDATE class_years SET is_active = 0, deleted_at = ?, updated_at = ?, sync_version = sync_version + 1 WHERE class_id = ? AND academic_year_id = ?')
        .run(timestamp, timestamp, schoolClass.id, year.id)
      addOutbox(db, institution.id, 'class', schoolClass.id, { code: schoolClass.code }, schoolClass.sync_version, 'delete')
    }

    if (Array.isArray(input.subjects)) {
      const existingSubjects = db.prepare('SELECT * FROM subjects WHERE institution_id = ?').all(institution.id)
      const activeSubjectIds = new Set()
      const seenSubjectCodes = new Set()
      input.subjects.forEach((subject, index) => {
        requireObject(subject, 'Subject')
        const code = requireText(subject.code, 'Subject code', 30).toUpperCase()
        if (seenSubjectCodes.has(code)) throw new SettingsError(`Subject code ${code} is duplicated.`, 409)
        seenSubjectCodes.add(code)
        const nameAr = requireText(subject.nameAr || subject.name, 'Subject name', 120)
        const nameFr = String(subject.nameFr || subject.name || nameAr).trim().slice(0, 120)
        const existing = existingSubjects.find((row) => row.id === subject.id)
          || existingSubjects.find((row) => row.code === code && !row.deleted_at)
        const id = existing?.id || randomUUID()
        db.prepare(
          'DELETE FROM subjects WHERE institution_id = ? AND code = ? AND id != ? AND deleted_at IS NOT NULL',
        ).run(institution.id, code, id)
        if (existing) {
          db.prepare(`
            UPDATE subjects
            SET code = ?, name_ar = ?, name_fr = ?, sort_order = ?, is_active = 1, deleted_at = NULL, updated_at = ?
            WHERE id = ?
          `).run(code, nameAr, nameFr, index, timestamp, id)
        } else {
          db.prepare(`
            INSERT INTO subjects (id, institution_id, code, name_ar, name_fr, sort_order, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
          `).run(id, institution.id, code, nameAr, nameFr, index, timestamp, timestamp)
        }
        activeSubjectIds.add(id)
      })
      for (const subject of existingSubjects) {
        if (activeSubjectIds.has(subject.id) || subject.deleted_at) continue
        db.prepare('UPDATE subjects SET is_active = 0, deleted_at = ?, updated_at = ? WHERE id = ?')
          .run(timestamp, timestamp, subject.id)
      }
    }

    const tuitionType = db.prepare('SELECT id FROM fee_types WHERE institution_id = ? AND code = ?').get(institution.id, 'TUITION')
    if (tuitionType) {
      for (const levelId of activeLevelIds) {
        const rate = db.prepare('SELECT id FROM fee_rates WHERE fee_type_id = ? AND academic_year_id = ? AND level_id = ?').get(tuitionType.id, year.id, levelId)
        if (!rate) {
          const rateId = randomUUID()
          db.prepare(`
            INSERT INTO fee_rates (id, fee_type_id, academic_year_id, level_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(rateId, tuitionType.id, year.id, levelId, timestamp, timestamp)
          addOutbox(db, institution.id, 'fee_rate', rateId, { feeTypeCode: 'TUITION', levelId, amountMinor: null })
        }
      }
    }
  })
}

export function saveSubjects(db, body) {
  const input = requireObject(body, 'Subjects')
  if (!Array.isArray(input.subjects)) throw new SettingsError('subjects must be an array.')
  if (input.subjects.length > 500) throw new SettingsError('subjects contains too many records.')

  withTransaction(db, () => {
    const institution = getInstitution(db)
    const timestamp = now()
    const existingSubjects = db.prepare('SELECT * FROM subjects WHERE institution_id = ?').all(institution.id)
    const activeSubjectIds = new Set()
    const seenSubjectCodes = new Set()

    input.subjects.forEach((subject, index) => {
      requireObject(subject, 'Subject')
      const code = requireText(subject.code, 'Subject code', 30).toUpperCase()
      if (seenSubjectCodes.has(code)) throw new SettingsError(`الرمز ${code} مكرر في لائحة المواد.`, 409)
      seenSubjectCodes.add(code)
      const nameAr = requireText(subject.nameAr || subject.name, 'Subject name', 120)
      const nameFr = String(subject.nameFr || subject.name || nameAr).trim().slice(0, 120)
      const existing = existingSubjects.find((row) => row.id === subject.id)
        || existingSubjects.find((row) => row.code === code && !row.deleted_at)
      const id = existing?.id || randomUUID()
      db.prepare(
        'DELETE FROM subjects WHERE institution_id = ? AND code = ? AND id != ? AND deleted_at IS NOT NULL',
      ).run(institution.id, code, id)
      if (existing) {
        db.prepare(`
          UPDATE subjects
          SET code = ?, name_ar = ?, name_fr = ?, sort_order = ?, is_active = 1, deleted_at = NULL, updated_at = ?
          WHERE id = ?
        `).run(code, nameAr, nameFr, index, timestamp, id)
      } else {
        db.prepare(`
          INSERT INTO subjects (id, institution_id, code, name_ar, name_fr, sort_order, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
        `).run(id, institution.id, code, nameAr, nameFr, index, timestamp, timestamp)
      }
      activeSubjectIds.add(id)
    })

    for (const subject of existingSubjects) {
      if (activeSubjectIds.has(subject.id) || subject.deleted_at) continue
      db.prepare('UPDATE subjects SET is_active = 0, deleted_at = ?, updated_at = ? WHERE id = ?')
        .run(timestamp, timestamp, subject.id)
    }
  })
}

export function savePricing(db, body) {
  const input = requireObject(body, 'Pricing')
  const prices = requireObject(input.prices, 'Prices')
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const registration = db.prepare('SELECT * FROM fee_types WHERE institution_id = ? AND code = ?').get(institution.id, 'REGISTRATION')
    const tuition = db.prepare('SELECT * FROM fee_types WHERE institution_id = ? AND code = ?').get(institution.id, 'TUITION')
    const rateFor = db.prepare('SELECT * FROM fee_rates WHERE fee_type_id = ? AND academic_year_id = ? AND level_id IS ?')
    const updateRate = db.prepare('UPDATE fee_rates SET amount_minor = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
    const nowAt = now()
    const registrationAmount = amountToMinor(prices[PRICE_REGISTRATION_KEY])
    if (registration) {
      const rate = rateFor.get(registration.id, year.id, null)
      if (rate && rate.amount_minor !== registrationAmount) {
        updateRate.run(registrationAmount, nowAt, rate.id)
        addOutbox(db, institution.id, 'fee_rate', rate.id, { amountMinor: registrationAmount }, rate.sync_version)
      }
    }
    if (tuition) {
      const rates = db.prepare(`
        SELECT fee_rates.*, levels.code AS level_code, cycles.code AS cycle_code
        FROM fee_rates JOIN levels ON levels.id = fee_rates.level_id
        JOIN cycles ON cycles.id = levels.cycle_id
        WHERE fee_rates.fee_type_id = ? AND fee_rates.academic_year_id = ? AND fee_rates.deleted_at IS NULL
      `).all(tuition.id, year.id)
      for (const rate of rates) {
        const amount = amountToMinor(prices[JSON.stringify([rate.cycle_code, rate.level_code])])
        if (rate.amount_minor === amount) continue
        updateRate.run(amount, nowAt, rate.id)
        addOutbox(db, institution.id, 'fee_rate', rate.id, { amountMinor: amount }, rate.sync_version)
      }
    }
  })
}

export function saveServices(db, body) {
  const input = requireObject(body, 'Services')
  const serviceSettings = requireObject(input.services, 'Services')
  withTransaction(db, () => {
    const institution = getInstitution(db)
    const year = currentYear(db, institution.id)
    const updateService = db.prepare(`
      UPDATE services SET is_enabled = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?
    `)
    const updateRate = db.prepare(`
      UPDATE service_rates SET amount_minor = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?
    `)
    const timestamp = now()
    for (const [key, code] of Object.entries(serviceKeys)) {
      const value = requireObject(serviceSettings[key] || { enabled: false, amount: '' }, `Service ${key}`)
      if (typeof value.enabled !== 'boolean') throw new SettingsError(`Service ${key} enabled flag must be boolean.`)
      const amount = amountToMinor(value.amount)
      if (value.enabled && amount === null) throw new SettingsError(`An amount is required for enabled service ${key}.`)
      const service = db.prepare('SELECT * FROM services WHERE institution_id = ? AND code = ?').get(institution.id, code)
      if (!service) continue
      const enabled = value.enabled ? 1 : 0
      if (service.is_enabled !== enabled) {
        updateService.run(enabled, timestamp, service.id)
        addOutbox(db, institution.id, 'service', service.id, { code, enabled: value.enabled }, service.sync_version)
      }
      let rate = db.prepare('SELECT * FROM service_rates WHERE service_id = ? AND academic_year_id = ?').get(service.id, year.id)
      if (!rate) {
        const rateId = randomUUID()
        db.prepare(`
          INSERT INTO service_rates (id, service_id, academic_year_id, amount_minor, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(rateId, service.id, year.id, amount, timestamp, timestamp)
        rate = { id: rateId, sync_version: null }
        addOutbox(db, institution.id, 'service_rate', rate.id, { serviceCode: code, amountMinor: amount })
      } else if (rate.amount_minor !== amount) {
        updateRate.run(amount, timestamp, rate.id)
        addOutbox(db, institution.id, 'service_rate', rate.id, { serviceCode: code, amountMinor: amount }, rate.sync_version)
      }
    }
  })
}

export function saveInstitutionLogo(db, body) {
  const input = requireObject(body, 'Logo')
  withTransaction(db, () => {
    const institution = getInstitution(db)
    saveLogo(db, institution.id, input.dataUrl)
  })
}

export function savePreferences(db, body) {
  const input = requireObject(body, 'Preferences')
  if (input.themeMode !== undefined && !['light', 'dark'].includes(input.themeMode)) throw new SettingsError('Theme mode is invalid.')
  if (input.themePalette !== undefined && !['violet', 'blue', 'teal'].includes(input.themePalette)) throw new SettingsError('Theme palette is invalid.')
  let timetableSchedule
  if (input.timetableSchedule !== undefined) {
    requireObject(input.timetableSchedule, 'Timetable schedule')
    const { days, periodCount, periods } = input.timetableSchedule
    if (!Array.isArray(days) || days.length === 0 || days.length > TIMETABLE_DAYS.length
      || days.some((day) => !Number.isInteger(day) || !TIMETABLE_DAYS.some((item) => item.id === day))
      || new Set(days).size !== days.length) {
      throw new SettingsError('At least one valid timetable day must be selected.')
    }
    if (!Number.isInteger(periodCount) || periodCount < 1 || periodCount > TIMETABLE_TIME_SLOTS.length) {
      throw new SettingsError('The daily period count is invalid.')
    }
    if (!Array.isArray(periods) || periods.length !== TIMETABLE_TIME_SLOTS.length
      || periods.some((period, index) => (
        !period || period.id !== TIMETABLE_TIME_SLOTS[index].id
        || !isValidClockTime(period.start) || !isValidClockTime(period.end)
        || clockTimeToMinutes(period.end) <= clockTimeToMinutes(period.start)
        || index > 0 && clockTimeToMinutes(period.start) < clockTimeToMinutes(periods[index - 1].end)
      ))) {
      throw new SettingsError('Timetable periods must have valid, ordered start and end times.')
    }
    timetableSchedule = normalizeTimetableSchedule({ days, periodCount, periods })
  }
  withTransaction(db, () => {
    const institution = getInstitution(db)
    for (const key of ['themeMode', 'themePalette']) {
      if (input[key] !== undefined) setPreference(db, institution.id, key, input[key])
    }
    if (timetableSchedule) setPreference(db, institution.id, 'timetableSchedule', timetableSchedule)
  })
}

export function migrateLegacySettings(db, body) {
  const input = requireObject(body, 'Legacy settings')
  let migrated = false
  withTransaction(db, () => {
    if (db.prepare('SELECT 1 FROM settings_migrations WHERE migration_key = ?').get('local-storage-v1')) return
    const institution = getInstitution(db)
    if (input.pricing && typeof input.pricing === 'object' && !Array.isArray(input.pricing)) {
      const prices = input.pricing
      const registrationType = db.prepare('SELECT id FROM fee_types WHERE institution_id = ? AND code = ?').get(institution.id, 'REGISTRATION')
      if (registrationType && Object.prototype.hasOwnProperty.call(prices, PRICE_REGISTRATION_KEY)) {
        const rate = db.prepare('SELECT * FROM fee_rates WHERE fee_type_id = ? AND level_id IS NULL').get(registrationType.id)
        if (rate) {
          const amount = amountToMinor(prices[PRICE_REGISTRATION_KEY])
          db.prepare('UPDATE fee_rates SET amount_minor = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?').run(amount, now(), rate.id)
          addOutbox(db, institution.id, 'fee_rate', rate.id, { amountMinor: amount }, rate.sync_version)
        }
      }
      const tuition = db.prepare('SELECT id FROM fee_types WHERE institution_id = ? AND code = ?').get(institution.id, 'TUITION')
      if (tuition) {
        const rates = db.prepare(`
          SELECT fee_rates.*, levels.code AS level_code, cycles.code AS cycle_code
          FROM fee_rates JOIN levels ON levels.id = fee_rates.level_id
          JOIN cycles ON cycles.id = levels.cycle_id
          WHERE fee_rates.fee_type_id = ?
        `).all(tuition.id)
        for (const rate of rates) {
          const key = JSON.stringify([rate.cycle_code, rate.level_code])
          if (!Object.prototype.hasOwnProperty.call(prices, key)) continue
          const amount = amountToMinor(prices[key])
          db.prepare('UPDATE fee_rates SET amount_minor = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?').run(amount, now(), rate.id)
          addOutbox(db, institution.id, 'fee_rate', rate.id, { amountMinor: amount }, rate.sync_version)
        }
      }
    }
    if (input.services && typeof input.services === 'object' && !Array.isArray(input.services)) {
      for (const [key, code] of Object.entries(serviceKeys)) {
        const value = input.services[key]
        if (!value || typeof value !== 'object') continue
        const service = db.prepare('SELECT * FROM services WHERE institution_id = ? AND code = ?').get(institution.id, code)
        if (!service) continue
        const enabled = value.enabled === true
        const amount = amountToMinor(value.amount)
        if (enabled && amount === null) continue
        db.prepare('UPDATE services SET is_enabled = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?')
          .run(enabled ? 1 : 0, now(), service.id)
        addOutbox(db, institution.id, 'service', service.id, { code, enabled }, service.sync_version)
        const rate = db.prepare('SELECT * FROM service_rates WHERE service_id = ?').get(service.id)
        if (rate) {
          db.prepare('UPDATE service_rates SET amount_minor = ?, updated_at = ?, sync_version = sync_version + 1 WHERE id = ?').run(amount, now(), rate.id)
          addOutbox(db, institution.id, 'service_rate', rate.id, { serviceCode: code, amountMinor: amount }, rate.sync_version)
        }
      }
    }
    if (['light', 'dark'].includes(input.themeMode)) setPreference(db, institution.id, 'themeMode', input.themeMode)
    if (['violet', 'blue', 'teal'].includes(input.themePalette)) setPreference(db, institution.id, 'themePalette', input.themePalette)
    if (typeof input.logoDataUrl === 'string' && input.logoDataUrl.startsWith('data:image/')) {
      try {
        saveLogo(db, institution.id, input.logoDataUrl)
      } catch (error) {
        if (!(error instanceof SettingsError)) throw error
      }
    }
    if (input.importedSections && Array.isArray(input.importedSections)) {
      const sections = input.importedSections.slice(0, 500).filter((section) => (
        section && typeof section.name === 'string' && typeof section.levelCode === 'string' && typeof section.cycleCode === 'string'
      ))
      const year = currentYear(db, institution.id)
      for (const section of sections) {
        const name = section.name.trim()
        const levelCode = legacyLevelCodeAliases[section.levelCode] || section.levelCode
        const level = db.prepare(`
          SELECT levels.id FROM levels
          JOIN cycles ON cycles.id = levels.cycle_id
          WHERE levels.institution_id = ? AND levels.code = ? AND cycles.code = ?
            AND levels.deleted_at IS NULL AND cycles.deleted_at IS NULL
        `).get(institution.id, levelCode, section.cycleCode)
        if (!name || !level) continue
        const existing = db.prepare(`
          SELECT id FROM classes WHERE level_id = ? AND lower(name_ar) = lower(?) AND deleted_at IS NULL
        `).get(level.id, name)
        if (existing) continue
        const classId = randomUUID()
        const createdAt = now()
        const capacity = Number.isInteger(Number(section.capacity)) && Number(section.capacity) > 0
          ? Number(section.capacity)
          : 30
        db.prepare(`
          INSERT INTO classes (id, institution_id, level_id, code, name_ar, name_fr, created_at, updated_at)
          VALUES (?, ?, ?, NULL, ?, ?, ?, ?)
        `).run(classId, institution.id, level.id, name, name, createdAt, createdAt)
        db.prepare(`
          INSERT INTO class_years (id, class_id, academic_year_id, capacity, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(randomUUID(), classId, year.id, capacity, createdAt, createdAt)
        addOutbox(db, institution.id, 'class', classId, { levelId: level.id, nameAr: name, nameFr: name, capacity })
      }
    }
    db.prepare('INSERT INTO settings_migrations (migration_key, completed_at) VALUES (?, ?)').run('local-storage-v1', now())
    migrated = true
  })
  return { migrated }
}

export function getSyncStatus(db) {
  const institution = getInstitution(db)
  const pending = db.prepare(`
    SELECT COUNT(*) AS count FROM sync_outbox WHERE institution_id = ? AND status = 'pending'
  `).get(institution.id).count
  const openConflicts = db.prepare(`
    SELECT COUNT(*) AS count FROM sync_conflicts
    JOIN sync_outbox ON sync_outbox.id = sync_conflicts.outbox_id
    WHERE sync_outbox.institution_id = ? AND sync_conflicts.status = 'open'
  `).get(institution.id).count
  return { pending, openConflicts, syncEnabled: false }
}
