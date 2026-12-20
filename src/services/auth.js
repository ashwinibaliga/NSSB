import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { get, ref, remove, set } from 'firebase/database'
import { auth, db } from '../firebase/config'

export class AccessError extends Error {
  constructor(code, message) { super(message); this.name = 'AccessError'; this.code = code }
}

const REGISTERING_SESSION_KEY = 'nssb-registration-in-progress'

function approvalStatus(profile) {
  return typeof profile?.approvalStatus === 'string'
    ? profile.approvalStatus.trim().toLowerCase()
    : profile?.approved === true ? 'approved' : 'pending'
}

function isPermissionDenied(error) {
  return ['PERMISSION_DENIED', 'permission_denied', 'database/permission-denied'].includes(error?.code)
}

function newJoiningCode() {
  if (!globalThis.crypto?.getRandomValues) {
    throw new AccessError('crypto/unavailable', 'Secure random code generation is unavailable in this browser.')
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8))
  return `NSSB-${Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('')}`
}

async function ensureSupervisorJoiningCode(uid, regenerate = false) {
  const profile = (await get(ref(db, `users/${uid}`))).val()
  const status = approvalStatus(profile)
  if (profile?.role !== 'supervisor' || status === 'rejected' || (regenerate && status !== 'approved')) {
    throw new AccessError('auth/supervisor-code-forbidden', 'An approved Supervisor account is required to manage its joining code.')
  }

  const codeRef = ref(db, `supervisorProfiles/${uid}/joiningCode`)
  const currentCode = (await get(codeRef)).val()
  if (currentCode && !regenerate) {
    const mapping = (await get(ref(db, `supervisorCodes/${currentCode}`))).val()
    if (mapping?.supervisorUid === uid) return currentCode
  }

  if (currentCode) await remove(ref(db, `supervisorCodes/${currentCode}`))

  let lastCollision
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = newJoiningCode()
    const mappingRef = ref(db, `supervisorCodes/${code}`)
    try {
      await set(mappingRef, { supervisorUid: uid })
    } catch (error) {
      if (isPermissionDenied(error)) {
        lastCollision = error
        continue
      }
      throw error
    }

    try {
      await set(codeRef, code)
      return code
    } catch (error) {
      try {
        await remove(mappingRef)
      } catch (cleanupError) {
        error.cleanupCode = cleanupError.code || 'unknown'
      }
      throw error
    }
  }
  if (lastCollision) throw lastCollision
  throw new AccessError('database/failed-precondition', 'Could not reserve a unique Supervisor joining code.')
}

async function ensureWorkerAssignment(uid, profile) {
  if (profile?.role !== 'worker' || !profile.supervisorUid) return
  await set(ref(db, `supervisorAssignments/${profile.supervisorUid}/${uid}`), true)
}

function matchesRegistration(profile, role, email) {
  return profile?.role === role
    && profile?.requestedRole === role
    && profile?.email === email
}

export async function registerPortalAccount({ role, name, email, password, age, supervisorCode }) {
  if (!['worker', 'supervisor', 'admin'].includes(role)) {
    throw new AccessError('auth/invalid-role', 'Choose Worker, Supervisor, or Admin.')
  }
  if (!auth || !db) {
    throw new AccessError('firebase/configuration-error', 'Firebase Authentication or Realtime Database is not configured.')
  }
  sessionStorage.setItem(REGISTERING_SESSION_KEY, 'true')
  let credential
  let createdAccount = false
  const normalizedEmail = email.trim().toLowerCase()
  try {
    try {
      credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
      createdAccount = true
    } catch (error) {
      if (error.code !== 'auth/email-already-in-use') throw error
      credential = await signInWithEmailAndPassword(auth, email.trim(), password)
    }
    if (createdAccount) await updateProfile(credential.user, { displayName: name.trim() })

    const uid = credential.user.uid
    const profileRef = ref(db, `users/${uid}`)
    const existing = (await get(profileRef)).val()
    if (existing) {
      if (!matchesRegistration(existing, role, normalizedEmail)) {
        throw new AccessError('auth/already-registered', 'This account already has a different registered role. Sign in using its existing portal.')
      }
      await ensureWorkerAssignment(uid, existing)
      if (role === 'supervisor') await ensureSupervisorJoiningCode(uid)
      await signOut(auth)
      return { role, status: approvalStatus(existing) }
    }

    let supervisorUid = null
    let normalizedCode = null
    if (role === 'worker') {
      normalizedCode = typeof supervisorCode === 'string'
        ? supervisorCode.trim().replace(/\s+/g, '').toUpperCase()
        : ''
      if (!/^NSSB-[A-Z0-9]{8}$/.test(normalizedCode)) {
        throw new AccessError('auth/invalid-supervisor-code', 'Invalid Supervisor Code.')
      }
      let codeSnapshot
      try {
        codeSnapshot = await get(ref(db, `supervisorCodes/${normalizedCode}`))
      } catch (error) {
        if (isPermissionDenied(error)) {
          throw new AccessError('auth/invalid-supervisor-code', 'Invalid Supervisor Code.')
        }
        throw error
      }
      supervisorUid = codeSnapshot.val()?.supervisorUid || null
      if (!supervisorUid) {
        throw new AccessError('auth/invalid-supervisor-code', 'Invalid Supervisor Code.')
      }
    }

    const profile = {
      name: name.trim(),
      email: normalizedEmail,
      role,
      requestedRole: role,
      ...(role === 'worker' ? { age: Number(age) } : {}),
      workerId: role === 'worker' ? `NSSB-${uid.toUpperCase()}` : null,
      approvalStatus: 'pending',
      approved: false,
      registeredAt: Date.now(),
      ...(supervisorUid ? { supervisorUid, supervisorCode: normalizedCode } : {}),
    }
    await set(profileRef, profile)
    if (role === 'worker') await ensureWorkerAssignment(uid, profile)
    if (role === 'supervisor') await ensureSupervisorJoiningCode(uid)
    await signOut(auth)
    return { role, status: 'pending' }
  } catch (error) {
    if (credential?.user && auth.currentUser?.uid === credential.user.uid) {
      let savedProfile
      let verifiedProfileRead = false
      try {
        savedProfile = (await get(ref(db, `users/${credential.user.uid}`))).val()
        verifiedProfileRead = true
        if (matchesRegistration(savedProfile, role, normalizedEmail)) {
          await ensureWorkerAssignment(credential.user.uid, savedProfile)
          if (role === 'supervisor') await ensureSupervisorJoiningCode(credential.user.uid)
          await signOut(auth)
          return { role, status: approvalStatus(savedProfile) }
        }
      } catch {
        await signOut(auth)
        throw error
      }
      if (createdAccount && verifiedProfileRead && !savedProfile) {
        try {
          await deleteUser(credential.user)
        } catch (cleanupError) {
          await signOut(auth)
          throw new AccessError(
            'auth/registration-cleanup-failed',
            `Registration failed (${error.code || 'unknown'}), and the incomplete Auth account could not be removed (${cleanupError.code || 'unknown'}). Retry with the same email and password.`,
          )
        }
      } else {
        await signOut(auth)
      }
    }
    throw error
  } finally {
    sessionStorage.removeItem(REGISTERING_SESSION_KEY)
  }
}

export const registerAdmin = details => registerPortalAccount({ ...details, role: 'admin' })
export const registerSupervisor = details => registerPortalAccount({ ...details, role: 'supervisor' })
export const registerWorker = details => registerPortalAccount({ ...details, role: 'worker' })

export async function resetPassword(email) {
  if (!email.trim()) throw new AccessError('auth/missing-email', 'Enter your email address first.')
  await sendPasswordResetEmail(auth, email.trim())
}

export async function regenerateSupervisorJoiningCode() {
  if (!auth?.currentUser || !db) {
    throw new AccessError('auth/unauthenticated', 'Sign in as an approved Supervisor to manage its joining code.')
  }
  return ensureSupervisorJoiningCode(auth.currentUser.uid, true)
}

export async function loginAdmin(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
  try {
    const [profileSnapshot, adminSnapshot] = await Promise.all([
      get(ref(db, `users/${credential.user.uid}`)),
      get(ref(db, `admins/${credential.user.uid}`)),
    ])
    const profile = profileSnapshot.val()
    const profileRole = typeof profile?.role === 'string' ? profile.role.trim().toLowerCase() : ''
    if (profileRole !== 'admin' && adminSnapshot.val() !== true) {
      throw new AccessError('auth/role-mismatch', 'This account is not an authorized Admin account.')
    }
    const approvalStatus = typeof profile.approvalStatus === 'string'
      ? profile.approvalStatus.trim().toLowerCase()
      : profile.approved === true ? 'approved' : 'pending'
    if (approvalStatus === 'rejected') {
      throw new AccessError('auth/admin-rejected', 'Admin registration was rejected. Contact an authorized administrator for help.')
    }
    if (approvalStatus === 'pending') {
      throw new AccessError('auth/admin-pending', 'Admin registration is awaiting approval from an authorized Admin or project owner.')
    }
    if (approvalStatus !== 'approved') {
      throw new AccessError('auth/role-mismatch', 'This account does not have a valid Admin approval status.')
    }
    return credential.user
  } catch (error) {
    await signOut(auth)
    throw error
  }
}

export async function loginWorker(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
  try {
    const snapshot = await get(ref(db, `users/${credential.user.uid}`))
    const profile = snapshot.val()
    if (profile?.role !== 'worker') {
      throw new AccessError('auth/role-mismatch', 'This account is not registered as a Worker.')
    }
    const status = profile.approvalStatus || (profile.approved === true ? 'approved' : 'pending')
    if (status === 'rejected') {
      throw new AccessError('auth/worker-rejected', 'Worker registration was rejected. Contact your administrator for help.')
    }
    if (status === 'suspended') {
      throw new AccessError('auth/worker-suspended', 'Worker access has been suspended. Contact your administrator for help.')
    }
    if (status !== 'approved') {
      throw new AccessError('auth/worker-pending', 'Worker registration is awaiting Admin approval.')
    }
    return credential.user
  } catch (error) {
    await signOut(auth)
    throw error
  }
}

export async function loginSupervisor(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
  try {
    const snapshot = await get(ref(db, `users/${credential.user.uid}`))
    const profile = snapshot.val()
    if (profile?.role !== 'supervisor') {
      throw new AccessError('auth/role-mismatch', 'This account is not registered as a Supervisor.')
    }
    const status = profile.approvalStatus || (profile.approved === true ? 'approved' : 'pending')
    if (status === 'rejected') {
      throw new AccessError('auth/supervisor-rejected', 'Supervisor access was rejected. Contact your administrator.')
    }
    if (status !== 'approved') {
      throw new AccessError('auth/supervisor-pending', 'Supervisor access is awaiting administrator approval.')
    }
    return credential.user
  } catch (error) {
    await signOut(auth)
    throw error
  }
}

export const logout = () => signOut(auth)
