// Worker accounts use Firebase Authentication email/password directly.
// Sarvam TTS is served server-side so its subscription key never reaches the browser.
const fs = require('node:fs')
const path = require('node:path')
const { initializeApp, getApps } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { getDatabase } = require('firebase-admin/database')
const { onRequest } = require('firebase-functions/v2/https')
const { createTtsHandler } = require('./sarvam-tts-core.cjs')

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
  const allowedRole = role === 'admin' || (role === 'worker' && adminSnapshot.val() !== true)
  if (!approved || !allowedRole) throw authError('An approved Worker or Admin account is required.', 403)
}

exports.tts = onRequest({ region: 'us-central1', maxInstances: 5 }, createTtsHandler({
  apiKey: () => process.env.SARVAM_API_KEY,
  verifyAuthorizedUser,
}))
