// Worker accounts use Firebase Authentication email/password directly.
// Sarvam TTS is served server-side so its subscription key never reaches the browser.
const fs = require('node:fs')
const path = require('node:path')
const { initializeApp, getApps } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getDatabase } = require('firebase-admin/database')
const { onRequest } = require('firebase-functions/v2/https')
const { onValueWritten } = require('firebase-functions/v2/database')
const { createHash } = require('node:crypto')
const { createTtsHandler } = require('./sarvam-tts-core.cjs')
const { SAFETY_BAND_WORKER_ID, resolveSafetyBandWorker } = require('./safetyBandMapping.cjs')

const WORKER_SENSOR_FIELDS = [
  'heartRate', 'motionG', 'fingerDetected', 'sos', 'fall', 'hrAlert',
  'noMovement', 'no_movement', 'noMovementAlert', 'noMovementEmergency',
  'latitude', 'longitude', 'altitude', 'city', 'region', 'district', 'state',
  'country', 'address', 'location', 'formattedAddress', 'street', 'postalCode',
  'accuracy', 'locationSource', 'locationStatus', 'locationTimestamp',
]

// The Firebase Functions emulator runs from functions/. Load the existing root
// .env only in local emulator mode; deployed Functions use their own environment.
if (process.env.FUNCTIONS_EMULATOR === 'true' && typeof process.loadEnvFile === 'function') {
  const rootEnv = path.resolve(__dirname, '../.env')
  if (fs.existsSync(rootEnv)) {
    try { process.loadEnvFile(rootEnv) } catch { /* Missing or invalid local env is reported on request. */ }
  }
}

const firebaseConfig = (() => {
  try { return JSON.parse(process.env.FIREBASE_CONFIG || '{}') } catch { return {} }
})()
const databaseURL = process.env.VITE_FIREBASE_DATABASE_URL || firebaseConfig.databaseURL
if (!getApps().length) initializeApp(databaseURL ? { databaseURL } : undefined)

function authError(message, statusCode) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

async function verifyAuthorizedUser(req) {
  const authorization = req.get('Authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) throw authError('Sign in to use speech generation.', 401)

  let decoded
  try { decoded = await getAuth().verifyIdToken(token) }
  catch { throw authError('Your sign-in could not be verified. Sign in again.', 401) }

  const uid = decoded.uid
  const database = getDatabase()
  const [profileSnapshot, adminSnapshot] = await Promise.all([
    database.ref(`users/${uid}`).get(),
    database.ref(`admins/${uid}`).get(),
  ])
  const profile = profileSnapshot.val() || {}
  const role = typeof profile.role === 'string' ? profile.role.trim().toLowerCase() : ''
  const approvalStatus = typeof profile.approvalStatus === 'string'
    ? profile.approvalStatus.trim().toLowerCase()
    : profile.approved === true ? 'approved' : 'pending'
  const approved = approvalStatus === 'approved'
  const isAdmin = role === 'admin' || adminSnapshot.val() === true
  const allowedRole = isAdmin || ((role === 'worker' || role === 'supervisor') && adminSnapshot.val() !== true)
  if (!approved || !allowedRole) throw authError('An approved Worker, Supervisor, or Admin account is required.', 403)
}

exports.tts = onRequest({ region: 'us-central1', maxInstances: 5 }, createTtsHandler({
  apiKey: () => process.env.SARVAM_API_KEY,
  verifyAuthorizedUser,
}))

function approvalStatus(profile) {
  return typeof profile?.approvalStatus === 'string'
    ? profile.approvalStatus.trim().toLowerCase()
    : profile?.approved === true ? 'approved' : 'pending'
}

function isApprovedWorker(profile) {
  return profile?.role === 'worker' && approvalStatus(profile) === 'approved'
}

async function getApprovedWorker(uid, workerId) {
  if (typeof uid !== 'string' || !uid) return null
  const snapshot = await getDatabase().ref(`users/${uid}`).get()
  const profile = snapshot.val()
  if (!isApprovedWorker(profile)) return null
  if (workerId && profile.workerId && workerId !== profile.workerId) return null
  return profile
}

function historyKey(eventId) {
  return createHash('sha256').update(String(eventId)).digest('hex')
}

function eventTime(record, fallback) {
  for (const value of [record.timestampMs, record.activatedAt, record.receivedAt]) {
    const timestamp = Number(value)
    if (Number.isFinite(timestamp) && timestamp > 0) return timestamp
  }
  return fallback
}

async function writeHistoryEvent(uid, eventId, event) {
  if (typeof eventId !== 'string' || !eventId) return
  const eventRef = getDatabase().ref(`workerSafetyHistory/${uid}/events/${historyKey(eventId)}`)
  await eventRef.transaction(existing => existing || event)
}

exports.mirrorSafetyBandToWorkers = onValueWritten('/safety_band', async event => {
  const record = event.data.after.val()
  if (!record || typeof record !== 'object' || record.dataSource === 'DEMO') return
  const path = '/safety_band'
  console.debug('[NSSB] Firebase sensor update received', { path, fieldNames: Object.keys(record) })
  let users
  if (typeof record.workerUid === 'string' && record.workerUid) {
    const snapshot = await getDatabase().ref(`users/${record.workerUid}`).get()
    users = snapshot.exists() ? { [record.workerUid]: snapshot.val() } : {}
  } else if (!record.workerId || record.workerId === SAFETY_BAND_WORKER_ID) {
    const snapshot = await getDatabase().ref('users')
      .orderByChild('workerId')
      .equalTo(SAFETY_BAND_WORKER_ID)
      .get()
    users = snapshot.val() || {}
  } else {
    users = {}
  }
  const mappedWorker = resolveSafetyBandWorker(users, record)
  if (!mappedWorker) {
    console.warn('[NSSB] Sensor update has no unique approved worker mapping', { path })
    return
  }
  const { uid: workerUid, profile } = mappedWorker

  const receivedAt = Date.parse(event.time)
  const latest = {
    ...Object.fromEntries(WORKER_SENSOR_FIELDS
      .filter(field => record[field] !== undefined)
      .map(field => [field, record[field]])),
    workerId: profile.workerId || record.workerId || null,
    receivedAt: Number.isFinite(receivedAt) ? receivedAt : Date.now(),
    dataSource: 'REAL',
  }
  if (!latest.location && typeof record.formattedAddress === 'string') latest.location = record.formattedAddress
  const latestRef = getDatabase().ref(`workerSensors/${workerUid}/latest`)
  await latestRef.transaction(current => (
    !current || Number(current.receivedAt) <= latest.receivedAt ? { ...current, ...latest } : current
  ))

  const eventType = typeof record.eventType === 'string' ? record.eventType.toUpperCase() : ''
  const category = record.fall === true || eventType === 'FALL_DETECTED'
    ? 'FALL_DETECTED'
    : record.normalActivity === true || eventType === 'NORMAL_ACTIVITY'
      ? 'NORMAL_ACTIVITY'
      : null
  const eventId = record.alertId || record.eventId
  if (category && typeof eventId === 'string' && eventId) {
    await writeHistoryEvent(workerUid, eventId, {
      category,
      dataSource: 'REAL',
      timestampMs: eventTime(record, latest.receivedAt),
      workerId: latest.workerId,
    })
  }
})

exports.mirrorEmergencyAlertsToWorkers = onValueWritten('/emergencyAlerts/{alertId}', async event => {
  const before = event.data.before.val()
  const alert = event.data.after.val()
  if (!alert || alert.testOnly === true || alert.source === 'admin-demo' || alert.alertType === 'simulated_fall') return
  const workerUid = alert.workerUid
  const profile = await getApprovedWorker(workerUid, alert.workerId)
  if (!profile) return

  const alertId = event.params.alertId
  const workerAlert = {
    ...alert,
    id: alertId,
    workerId: profile.workerId || alert.workerId || null,
    dataSource: 'REAL',
  }
  await getDatabase().ref(`workerAlerts/${workerUid}/${alertId}`).set(workerAlert)

  const becameCancelled = alert.status === 'cancelled' && before?.status !== 'cancelled'
  if (becameCancelled) {
    await writeHistoryEvent(workerUid, `cancelled:${alertId}`, {
      category: 'ALERT_CANCELLED',
      dataSource: 'REAL',
      timestampMs: Date.now(),
      workerId: workerAlert.workerId,
      alertId,
    })
    return
  }

  const becameConfirmed = alert.status === 'confirmed' && before?.status !== 'confirmed'
  if (becameConfirmed && alert.alertType === 'fall') {
    await writeHistoryEvent(workerUid, alertId, {
      category: 'FALL_DETECTED',
      dataSource: 'REAL',
      timestampMs: eventTime(alert, Date.now()),
      workerId: workerAlert.workerId,
      alertId,
      latitude: alert.latitude,
      longitude: alert.longitude,
    })
  }
})
