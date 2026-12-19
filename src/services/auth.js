import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { get, ref, serverTimestamp, set } from 'firebase/database'
import { auth, db } from '../firebase/config'

export class AccessError extends Error {
  constructor(code, message) { super(message); this.name = 'AccessError'; this.code = code }
}

export async function registerAdmin({ name, email, password }) {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
  try {
    await updateProfile(credential.user, { displayName: name.trim() })
    await set(ref(db, `users/${credential.user.uid}`), {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role: 'admin',
      requestedRole: 'admin',
      approvalStatus: 'pending',
      approved: false,
      registeredAt: serverTimestamp(),
    })
    await signOut(auth)
    return credential.user
  } catch (error) {
    try { if (auth.currentUser) await deleteUser(auth.currentUser) } catch { /* preserve the original failure */ }
    throw error
  }
}

export async function registerWorker({ name, age, email, password }) {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
  try {
    await updateProfile(credential.user, { displayName: name.trim() })
    await set(ref(db, `users/${credential.user.uid}`), {
      name: name.trim(),
      age: Number(age),
      email: email.trim().toLowerCase(),
      role: 'worker',
      requestedRole: 'worker',
      approvalStatus: 'pending',
      approved: false,
      registeredAt: serverTimestamp(),
    })
    await signOut(auth)
    return credential.user
  } catch (error) {
    try { if (auth.currentUser) await deleteUser(auth.currentUser) } catch { /* preserve the original failure */ }
    throw error
  }
}

export async function loginAdmin(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
  try {
    // Read the current UID's profile after every successful sign-in.
    const profileSnapshot = await get(ref(db, `users/${credential.user.uid}`))
    const profile = profileSnapshot.val()
    if (typeof profile?.role !== 'string' || profile.role.trim().toLowerCase() !== 'admin') {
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
    if (status !== 'approved') {
      throw new AccessError('auth/worker-pending', 'Worker registration is awaiting Admin approval.')
    }
    return credential.user
  } catch (error) {
    await signOut(auth)
    throw error
  }
}

export const logout = () => signOut(auth)
