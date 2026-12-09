import { createServer } from 'node:http'
import { Buffer } from 'node:buffer'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { openDatabase } from './database.js'
import { getSessionUser, listPublicUsers, loginUser, logoutSession } from './authStore.js'
import { deleteSchoolExpense, deleteStudentPayment, getFinanceOverview, getStudentPayments, recordSchoolExpense, recordStudentPayment } from './paymentsStore.js'
import {
  createStaffMember,
  deletePayrollEntry,
  deleteStaffAbsence,
  deleteStaffDocument,
  deleteStaffMember,
  getPayrollOverview,
  getStaffProfile,
  importStaffMembers,
  listStaff,
  recordPayrollEntry,
  recordStaffAbsence,
  setMonthlyHours,
  updateStaffMember,
  upsertStaffDocument,
} from './staffStore.js'
import {
  deleteStudentAbsence,
  deleteTimetableSlot,
  getAttendanceOverview,
  getTimetableOverview,
  moveTimetableSlot,
  recordStudentAbsence,
  updateStudentAbsenceAction,
  upsertTimetableSlot,
} from './timetableStore.js'
import {
  createStudent,
  deleteStudent,
  getStudentProfile,
  getStudentPhoto,
  getStudents,
  importStudents,
  saveStudentPhoto,
  setStudentDocumentStatus,
  updateStudent,
} from './studentsStore.js'
import {
  getSettingsSnapshot,
  getSyncStatus,
  migrateLegacySettings,
  saveInstitution,
  saveInstitutionLogo,
  savePreferences,
  saveDocumentRequirements,
  savePricing,
  saveServices,
  saveStructure,
  saveSubjects,
  SettingsError,
} from './settingsStore.js'

const MAX_BODY_BYTES = 3 * 1024 * 1024
const LOCAL_HOSTS = new Set(['127.0.0.1', '::1', 'localhost'])
const projectDirectory = resolve(fileURLToPath(new URL('..', import.meta.url)))
const frontendDirectory = join(projectDirectory, 'dist')
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(payload))
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let size = 0
    let oversized = false
    const chunks = []
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES && !oversized) {
        oversized = true
        reject(new SettingsError('Request body exceeds the allowed size.', 413))
      }
      if (!oversized) chunks.push(chunk)
    })
    request.on('end', () => {
      if (oversized) return
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new SettingsError('Request body must contain valid JSON.'))
      }
    })
    request.on('error', reject)
  })
}

function routeError(error, response) {
  if (response.headersSent || response.destroyed) return
  if (error instanceof SettingsError) {
    sendJson(response, error.status, { error: error.message })
    return
  }
  if (String(error?.message || '').includes('UNIQUE constraint failed')) {
    sendJson(response, 409, { error: 'A record with the same code or name already exists.' })
    return
  }
  if (String(error?.message || '').includes('FOREIGN KEY constraint failed')) {
    sendJson(response, 409, { error: 'This record is still connected to another setting.' })
    return
  }
  console.error('Settings API error:', error)
  sendJson(response, 500, { error: 'The settings request could not be completed.' })
}

function serveFrontend(request, response, pathname) {
  const indexFile = join(frontendDirectory, 'index.html')
  if (!existsSync(indexFile)) return false
  let decodedPath
  try {
    decodedPath = decodeURIComponent(pathname)
  } catch {
    sendJson(response, 400, { error: 'Request path is invalid.' })
    return true
  }
  const requestedFile = resolve(frontendDirectory, `.${decodedPath}`)
  const safePrefix = `${frontendDirectory}${sep}`
  if (requestedFile !== frontendDirectory && !requestedFile.startsWith(safePrefix)) {
    sendJson(response, 404, { error: 'File not found.' })
    return true
  }
  const file = existsSync(requestedFile) && statSync(requestedFile).isFile() ? requestedFile : indexFile
  response.writeHead(200, {
    'Content-Type': mimeTypes[extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': file === indexFile ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  })
  const stream = createReadStream(file)
  stream.on('error', (error) => {
    if (response.headersSent) response.destroy(error)
    else routeError(error, response)
  })
  stream.pipe(response)
  return true
}

function extractAuthToken(request) {
  const headerToken = request.headers['x-auth-token']
  if (typeof headerToken === 'string' && headerToken.trim()) return headerToken.trim()
  return ''
}

function redactSettingsForRole(snapshot, role) {
  if (role !== 'secretary' || !snapshot) return snapshot
  const redactedServices = {}
  for (const [key, cfg] of Object.entries(snapshot.services || {})) {
    redactedServices[key] = { enabled: Boolean(cfg?.enabled) }
  }
  return {
    ...snapshot,
    pricing: {},
    services: redactedServices,
  }
}

function redactStudentForRole(student, role) {
  if (role !== 'secretary' || !student) return student
  return {
    ...student,
    discountType: 'none',
    discountValue: 0,
    discountScope: 'tuition',
    discountReason: '',
  }
}

export function createSettingsServer({
  databasePath,
  host = process.env.HOST || '127.0.0.1',
  port = Number(process.env.API_PORT || 4174),
} = {}) {
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error('The settings API only binds to localhost until authenticated network access is implemented.')
  }
  const db = openDatabase(databasePath)
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`)
      const authToken = extractAuthToken(request)
      const sessionUser = getSessionUser(db, authToken)

      if (request.method === 'GET' && url.pathname === '/api/health') {
        sendJson(response, 200, { status: 'ok' })
        return
      }
      if (request.method === 'GET' && !url.pathname.startsWith('/api/')) {
        if (serveFrontend(request, response, url.pathname)) return
      }
      if (request.method === 'GET' && url.pathname === '/api/auth/users') {
        sendJson(response, 200, { users: listPublicUsers(db) })
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/auth/login') {
        const result = loginUser(db, await readJson(request))
        sendJson(response, 200, result)
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/auth/me') {
        if (!sessionUser) {
          sendJson(response, 401, { error: 'Authentication required.' })
          return
        }
        sendJson(response, 200, { user: sessionUser })
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
        logoutSession(db, authToken)
        sendJson(response, 200, { ok: true })
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/settings') {
        const snapshot = getSettingsSnapshot(db, url.searchParams.get('locale'))
        sendJson(response, 200, redactSettingsForRole(snapshot, sessionUser?.role))
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/sync/status') {
        sendJson(response, 200, getSyncStatus(db))
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/finance/expenses') {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        sendJson(response, 201, recordSchoolExpense(db, await readJson(request), sessionUser))
        return
      }
      const expenseDeleteMatch = url.pathname.match(/^\/api\/finance\/expenses\/([^/]+)$/)
      if (request.method === 'DELETE' && expenseDeleteMatch) {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        sendJson(response, 200, deleteSchoolExpense(db, decodeURIComponent(expenseDeleteMatch[1])))
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/finance/overview') {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        sendJson(
          response,
          200,
          getFinanceOverview(db, url.searchParams.get('period') || '09', url.searchParams.get('locale') || 'ar'),
        )
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/payroll/overview') {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        sendJson(
          response,
          200,
          getPayrollOverview(db, url.searchParams.get('period') || '09', url.searchParams.get('locale') || 'ar'),
        )
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/payroll/entries') {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        sendJson(response, 201, recordPayrollEntry(db, await readJson(request), sessionUser))
        return
      }
      const payrollDeleteMatch = url.pathname.match(/^\/api\/payroll\/entries\/([^/]+)$/)
      if (request.method === 'DELETE' && payrollDeleteMatch) {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        sendJson(response, 200, deletePayrollEntry(db, decodeURIComponent(payrollDeleteMatch[1])))
        return
      }
      const staffHoursMatch = url.pathname.match(/^\/api\/staff\/([^/]+)\/hours$/)
      if (request.method === 'PUT' && staffHoursMatch) {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        const payload = await readJson(request)
        sendJson(response, 200, setMonthlyHours(db, decodeURIComponent(staffHoursMatch[1]), payload?.periodKey, payload?.hoursWorked))
        return
      }
      const staffDocDeleteMatch = url.pathname.match(/^\/api\/staff\/([^/]+)\/documents\/([^/]+)$/)
      if (request.method === 'DELETE' && staffDocDeleteMatch) {
        const documents = deleteStaffDocument(
          db,
          decodeURIComponent(staffDocDeleteMatch[1]),
          decodeURIComponent(staffDocDeleteMatch[2]),
        )
        sendJson(response, 200, { documents })
        return
      }
      const staffDocsMatch = url.pathname.match(/^\/api\/staff\/([^/]+)\/documents$/)
      if (request.method === 'POST' && staffDocsMatch) {
        const documents = upsertStaffDocument(db, decodeURIComponent(staffDocsMatch[1]), await readJson(request))
        sendJson(response, 200, { documents })
        return
      }
      const staffAbsDeleteMatch = url.pathname.match(/^\/api\/staff\/([^/]+)\/absences\/([^/]+)$/)
      if (request.method === 'DELETE' && staffAbsDeleteMatch) {
        const absences = deleteStaffAbsence(
          db,
          decodeURIComponent(staffAbsDeleteMatch[1]),
          decodeURIComponent(staffAbsDeleteMatch[2]),
        )
        sendJson(response, 200, { absences })
        return
      }
      const staffAbsMatch = url.pathname.match(/^\/api\/staff\/([^/]+)\/absences$/)
      if (request.method === 'POST' && staffAbsMatch) {
        const absences = recordStaffAbsence(
          db,
          decodeURIComponent(staffAbsMatch[1]),
          await readJson(request),
          sessionUser,
        )
        sendJson(response, 201, { absences })
        return
      }
      const staffItemMatch = url.pathname.match(/^\/api\/staff\/([^/]+)$/)
      if (request.method === 'GET' && staffItemMatch) {
        sendJson(response, 200, getStaffProfile(db, decodeURIComponent(staffItemMatch[1]), sessionUser?.role))
        return
      }
      if (request.method === 'PUT' && staffItemMatch) {
        sendJson(response, 200, updateStaffMember(db, decodeURIComponent(staffItemMatch[1]), await readJson(request), sessionUser?.role))
        return
      }
      if (request.method === 'DELETE' && staffItemMatch) {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        sendJson(response, 200, deleteStaffMember(db, decodeURIComponent(staffItemMatch[1])))
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/staff') {
        sendJson(response, 200, listStaff(db, sessionUser?.role, url.searchParams.get('locale') || 'ar'))
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/staff/import') {
        const payload = await readJson(request)
        sendJson(response, 201, importStaffMembers(db, payload?.rows, sessionUser?.role))
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/staff') {
        sendJson(response, 201, createStaffMember(db, await readJson(request), sessionUser?.role))
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/timetables') {
        sendJson(response, 200, getTimetableOverview(db, {
          classId: url.searchParams.get('classId') || '',
          teacherId: url.searchParams.get('teacherId') || '',
          locale: url.searchParams.get('locale') || 'ar',
        }))
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/timetables/slot') {
        sendJson(response, 200, upsertTimetableSlot(db, await readJson(request)))
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/timetables/move') {
        sendJson(response, 200, moveTimetableSlot(db, await readJson(request)))
        return
      }
      const timetableSlotDeleteMatch = url.pathname.match(/^\/api\/timetables\/slot\/([^/]+)$/)
      if (request.method === 'DELETE' && timetableSlotDeleteMatch) {
        sendJson(response, 200, deleteTimetableSlot(db, decodeURIComponent(timetableSlotDeleteMatch[1])))
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/attendance/overview') {
        sendJson(response, 200, getAttendanceOverview(db, {
          date: url.searchParams.get('date') || '',
          classId: url.searchParams.get('classId') || '',
          locale: url.searchParams.get('locale') || 'ar',
        }))
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/attendance/students') {
        sendJson(response, 201, recordStudentAbsence(db, await readJson(request), sessionUser))
        return
      }
      const studentAbsenceActionMatch = url.pathname.match(/^\/api\/attendance\/students\/([^/]+)\/action$/)
      if (request.method === 'PUT' && studentAbsenceActionMatch) {
        sendJson(response, 200, updateStudentAbsenceAction(db, decodeURIComponent(studentAbsenceActionMatch[1]), await readJson(request)))
        return
      }
      const studentAbsenceDeleteMatch = url.pathname.match(/^\/api\/attendance\/students\/([^/]+)$/)
      if (request.method === 'DELETE' && studentAbsenceDeleteMatch) {
        sendJson(response, 200, deleteStudentAbsence(db, decodeURIComponent(studentAbsenceDeleteMatch[1])))
        return
      }
      const studentPaymentDeleteMatch = url.pathname.match(/^\/api\/students\/([^/]+)\/payments\/([^/]+)$/)
      if (request.method === 'DELETE' && studentPaymentDeleteMatch) {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        const payments = deleteStudentPayment(
          db,
          decodeURIComponent(studentPaymentDeleteMatch[1]),
          decodeURIComponent(studentPaymentDeleteMatch[2]),
        )
        sendJson(response, 200, { payments })
        return
      }
      const studentPaymentsMatch = url.pathname.match(/^\/api\/students\/([^/]+)\/payments$/)
      if (request.method === 'GET' && studentPaymentsMatch) {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        const payments = getStudentPayments(db, decodeURIComponent(studentPaymentsMatch[1]))
        sendJson(response, 200, { payments })
        return
      }
      if (request.method === 'POST' && studentPaymentsMatch) {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        const payments = recordStudentPayment(
          db,
          decodeURIComponent(studentPaymentsMatch[1]),
          await readJson(request),
          sessionUser,
        )
        sendJson(response, 201, { payments })
        return
      }
      const studentPhotoMatch = url.pathname.match(/^\/api\/students\/([^/]+)\/photo$/)
      const studentDocumentMatch = url.pathname.match(/^\/api\/students\/([^/]+)\/documents\/([^/]+)$/)
      if (request.method === 'PUT' && studentDocumentMatch) {
        const student = setStudentDocumentStatus(
          db,
          decodeURIComponent(studentDocumentMatch[1]),
          decodeURIComponent(studentDocumentMatch[2]),
          (await readJson(request)).status,
          url.searchParams.get('locale'),
        )
        sendJson(response, 200, { student })
        return
      }
      const studentProfileMatch = url.pathname.match(/^\/api\/students\/([^/]+)$/)
      if (request.method === 'GET' && studentProfileMatch) {
        const student = getStudentProfile(db, decodeURIComponent(studentProfileMatch[1]), url.searchParams.get('locale'))
        sendJson(response, 200, { student: redactStudentForRole(student, sessionUser?.role) })
        return
      }
      if (request.method === 'GET' && studentPhotoMatch) {
        const { mimeType, content } = getStudentPhoto(db, decodeURIComponent(studentPhotoMatch[1]))
        response.writeHead(200, {
          'Content-Type': mimeType,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        })
        response.end(content)
        return
      }
      if (request.method === 'PUT' && studentPhotoMatch) {
        const student = saveStudentPhoto(db, decodeURIComponent(studentPhotoMatch[1]), await readJson(request), url.searchParams.get('locale'))
        sendJson(response, 200, { student })
        return
      }
      if (request.method === 'GET' && url.pathname === '/api/students') {
        const list = getStudents(db, url.searchParams.get('locale')).map((s) => redactStudentForRole(s, sessionUser?.role))
        sendJson(response, 200, { students: list })
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/students') {
        const body = await readJson(request)
        const safeBody = sessionUser?.role === 'secretary'
          ? { ...body, discountType: 'none', discountValue: 0, discountScope: 'tuition', discountReason: '' }
          : body
        const student = createStudent(db, safeBody, url.searchParams.get('locale'))
        sendJson(response, 201, { student: redactStudentForRole(student, sessionUser?.role) })
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/students/import') {
        sendJson(response, 200, importStudents(db, await readJson(request), url.searchParams.get('locale')))
        return
      }
      const studentMatch = url.pathname.match(/^\/api\/students\/([^/]+)$/)
      if (request.method === 'PUT' && studentMatch) {
        const student = updateStudent(
          db,
          decodeURIComponent(studentMatch[1]),
          await readJson(request),
          url.searchParams.get('locale'),
          { preserveDiscounts: sessionUser?.role === 'secretary' },
        )
        sendJson(response, 200, { student: redactStudentForRole(student, sessionUser?.role) })
        return
      }
      if (request.method === 'DELETE' && studentMatch) {
        const deleted = deleteStudent(db, decodeURIComponent(studentMatch[1]))
        sendJson(response, 200, { deleted })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/institution') {
        saveInstitution(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/structure') {
        saveStructure(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/subjects') {
        saveSubjects(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/document-requirements') {
        saveDocumentRequirements(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/pricing') {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        savePricing(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/services') {
        if (sessionUser?.role === 'secretary') throw new SettingsError('Access denied for secretary role.', 403)
        saveServices(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/logo') {
        saveInstitutionLogo(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'PUT' && url.pathname === '/api/settings/preferences') {
        savePreferences(db, await readJson(request))
        sendJson(response, 200, { settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      if (request.method === 'POST' && url.pathname === '/api/settings/migrate-legacy') {
        const result = migrateLegacySettings(db, await readJson(request))
        sendJson(response, 200, { ...result, settings: getSettingsSnapshot(db, url.searchParams.get('locale')) })
        return
      }
      sendJson(response, 404, { error: 'Endpoint not found.' })
    } catch (error) {
      routeError(error, response)
    }
  })

  return {
    db,
    server,
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, host, () => {
          server.removeListener('error', reject)
          resolve(server.address())
        })
      })
    },
    close() {
      return new Promise((resolve, reject) => {
        db.close()
        if (!server.listening) {
          resolve()
          return
        }
        server.close((error) => error ? reject(error) : resolve())
      })
    },
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const app = createSettingsServer()
  app.listen().then((address) => {
    console.log(`Settings API listening on http://${address.address}:${address.port}`)
  }).catch((error) => {
    console.error('Failed to start settings API:', error)
    app.db.close()
    process.exitCode = 1
  })
}
