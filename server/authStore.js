import { Buffer } from 'node:buffer'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { SettingsError } from './settingsStore.js'

const now = () => new Date().toISOString()

export function hashPin(pin, salt = randomBytes(16).toString('hex')) {
  const digest = createHash('sha256').update(`${salt}:${pin}`).digest('hex')
  return `${salt}:${digest}`
}

export function verifyPin(pin, storedHash) {
  const [salt, expected] = String(storedHash || '').split(':')
  if (!salt || !expected) return false
  const actual = createHash('sha256').update(`${salt}:${pin}`).digest('hex')
  const a = Buffer.from(actual, 'hex')
  const b = Buffer.from(expected, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

export function ensureDefaultUsers(db) {
  const institution = db.prepare('SELECT id FROM institutions WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1').get()
  if (!institution) return
  const existingCount = db.prepare('SELECT COUNT(*) AS total FROM users').get()?.total || 0
  if (existingCount > 0) return

  const timestamp = now()
  const defaults = [
    { username: 'director', nameAr: 'المدير', nameFr: 'Directeur', role: 'director', pin: '1234' },
    { username: 'accountant', nameAr: 'المكلفة بالحسابات', nameFr: 'Comptable', role: 'accountant', pin: '1234' },
    { username: 'secretary', nameAr: 'الكاتبة', nameFr: 'Secrétaire', role: 'secretary', pin: '1234' },
  ]
  const insert = db.prepare(`
    INSERT INTO users (id, institution_id, username, display_name_ar, display_name_fr, role, pin_hash, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `)
  for (const item of defaults) {
    insert.run(randomUUID(), institution.id, item.username, item.nameAr, item.nameFr, item.role, hashPin(item.pin), timestamp, timestamp)
  }
}

function toPublicUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayNameAr: row.display_name_ar,
    displayNameFr: row.display_name_fr,
    role: row.role,
  }
}

export function listPublicUsers(db) {
  ensureDefaultUsers(db)
  return db.prepare(`
    SELECT id, username, display_name_ar, display_name_fr, role
    FROM users
    WHERE is_active = 1
    ORDER BY CASE role WHEN 'director' THEN 1 WHEN 'accountant' THEN 2 ELSE 3 END
  `).all().map(toPublicUser)
}

export function loginUser(db, body) {
  ensureDefaultUsers(db)
  const username = String(body?.username ?? '').trim()
  const pin = String(body?.pin ?? '').trim()
  if (!username || !pin) throw new SettingsError('Username and PIN are required.', 400)

  const user = db.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1').get(username)
  if (!user || !verifyPin(pin, user.pin_hash)) {
    throw new SettingsError('Invalid credentials.', 401)
  }

  const token = randomBytes(32).toString('hex')
  const createdAt = now()
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
  db.prepare(`
    INSERT INTO user_sessions (token, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(token, user.id, expiresAt, createdAt)

  return { token, user: toPublicUser(user) }
}

export function getSessionUser(db, token) {
  if (!token || typeof token !== 'string') return null
  const row = db.prepare(`
    SELECT users.id, users.username, users.display_name_ar, users.display_name_fr, users.role, user_sessions.expires_at
    FROM user_sessions
    JOIN users ON users.id = user_sessions.user_id
    WHERE user_sessions.token = ? AND users.is_active = 1
  `).get(token)
  if (!row) return null
  if (row.expires_at <= now()) {
    db.prepare('DELETE FROM user_sessions WHERE token = ?').run(token)
    return null
  }
  return toPublicUser(row)
}

export function logoutSession(db, token) {
  if (!token) return
  db.prepare('DELETE FROM user_sessions WHERE token = ?').run(token)
}
