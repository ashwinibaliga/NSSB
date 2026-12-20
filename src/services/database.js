import { get, limitToLast, onChildAdded, onChildChanged, onValue, orderByChild, query, ref, runTransaction, serverTimestamp, set, update } from 'firebase/database'
import { db } from '../firebase/config'
import { profileOnlyWorkerId, REQUESTED_WORKER_PROFILES } from './workerManagement'
import { INITIAL_SAFETY_GRAPH_COUNTS, isSafetyChartWorker } from './stockSafetyChart'

function logSensorSnapshot(path, value) {
  const fieldNames = value && typeof value === 'object' ? Object.keys(value) : []
  console.debug('[NSSB] Firebase sensor snapshot', { path, exists: value != null, fieldNames })
}

const sensorNumberFields = ['heartRate', 'motionG', 'latitude', 'longitude', 'altitude']
const sensorBooleanFields = ['fingerDetected', 'sos', 'fall', 'hrAlert', 'noMovement', 'no_movement', 'noMovementAlert', 'noMovementEmergency']
function mapSensorSnapshot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const mapped = { ...value }
  for (const key of sensorNumberFields) {
    if (typeof mapped[key] === 'string' && mapped[key].trim() !== '') {
      const number = Number(mapped[key])
      if (Number.isFinite(number)) mapped[key] = number
    }
  }
  for (const key of sensorBooleanFields) {
    if (mapped[key] === 0 || mapped[key] === 1) mapped[key] = Boolean(mapped[key])
    else if (typeof mapped[key] === 'string' && /^(true|false)$/i.test(mapped[key].trim())) mapped[key] = mapped[key].trim().toLowerCase() === 'true'
  }
  return mapped
}

function logSensorError(path, error) {
  console.error('[NSSB] Firebase sensor listener failed', { path, code: error?.code || 'unknown' })
}

export const watchUsers = (callback, onError) => onValue(ref(db, 'users'), snapshot => callback(snapshot.val() || {}), onError)
export const watchWorkerDirectory = (callback, onError) => onValue(ref(db, 'workerDirectory'), snapshot => callback(snapshot.val() || {}), onError)
export const watchBand = (callback, onError) => {
  const path = 'safety_band'
  return onValue(ref(db, path), snapshot => {
    const value = mapSensorSnapshot(snapshot.val())
    logSensorSnapshot(path, value)
    callback(value)
  }, error => {
    logSensorError(path, error)
    onError(error)
  })
}
export const watchProfile = (uid, callback, onError) => onValue(ref(db, `users/${uid}`), snapshot => callback(snapshot.val()), onError)
export const watchAdminFlag = (uid, callback, onError) => onValue(ref(db, `admins/${uid}`), snapshot => callback(snapshot.val() === true), onError)
export const watchWorkerBand = (uid, callback, onError) => {
  if (typeof uid !== 'string' || !uid) {
    onError(new Error('Cannot subscribe to the sensor feed without an authenticated worker UID.'))
    return () => {}
  }
  const path = `workerSensors/${uid}/latest`
  return onValue(ref(db, path), snapshot => {
    const value = mapSensorSnapshot(snapshot.val())
    logSensorSnapshot(path, value)
    callback(value)
  }, error => {
    logSensorError(path, error)
    onError(error)
  })
}
export const watchWorkerSafetyHistory = (uid, callback, onError) => onValue(
  ref(db, `workerSafetyHistory/${uid}/events`),
  snapshot => {
    const records = []
    snapshot.forEach(child => records.push({ ...child.val(), id: child.key }))
    callback(records)
  },
  onError,
)
export const watchWorkerSafetyGraphBaseline = (uid, callback, onError) => onValue(
  ref(db, `workerSafetyHistory/${uid}/baseline`),
  snapshot => callback(snapshot.val()),
  onError,
)

export async function ensureWorkerSafetyGraphBaseline(uid, workerId) {
  if (typeof uid !== 'string' || !uid || !isSafetyChartWorker(workerId)) {
    throw new Error('Starting totals can only be initialized for Sandeepan Boss’s verified profile.')
  }
  const baseline = {
    workerId,
    dataSource: 'BASELINE',
    initialCounts: { ...INITIAL_SAFETY_GRAPH_COUNTS },
    createdAt: Date.now(),
    version: 1,
  }
  const result = await runTransaction(
    ref(db, `workerSafetyHistory/${uid}/baseline`),
    current => current === null ? baseline : undefined,
    { applyLocally: false },
  )
  const saved = result.snapshot.val()
  if (
    !saved
    || saved.workerId !== workerId
    || saved.dataSource !== 'BASELINE'
    || !Object.entries(INITIAL_SAFETY_GRAPH_COUNTS).every(([key, count]) => saved.initialCounts?.[key] === count)
  ) {
    throw new Error('The saved safety graph starting totals are invalid.')
  }
  return saved
}

export const watchWorkerAlerts = (uid, callback, onError) => onValue(
  ref(db, `workerAlerts/${uid}`),
  snapshot => {
    const records = Object.values(snapshot.val() || {})
      .filter(alert => alert?.dataSource === 'REAL')
      .sort((left, right) => Number(right.activatedAt || right.receivedAt) - Number(left.activatedAt || left.receivedAt))
    callback(records)
  },
  onError,
)
export const watchSupervisorJoiningCode = (uid, callback, onError) => onValue(
  ref(db, `supervisorProfiles/${uid}/joiningCode`),
  snapshot => callback(snapshot.val() || ''),
  onError,
)

export function watchSupervisorWorkers(supervisorUid, callback, onError) {
  let active = true
  const workerStops = new Map()
  const workers = new Map()
  const emit = () => {
    if (active) callback([...workers.values()])
  }
  const onWorkerError = error => {
    if (active) onError(error)
  }
  const stopAssignments = onValue(ref(db, `supervisorAssignments/${supervisorUid}`), snapshot => {
    const assignedUids = new Set(
      Object.entries(snapshot.val() || {})
        .filter(([, assigned]) => assigned === true)
        .map(([uid]) => uid),
    )
    for (const [uid, stops] of workerStops) {
      if (assignedUids.has(uid)) continue
      stops.forEach(stop => stop())
      workerStops.delete(uid)
      workers.delete(uid)
    }
    for (const uid of assignedUids) {
      if (workerStops.has(uid)) continue
      workers.set(uid, { uid, profile: null, profileLoaded: false, latest: null, alerts: {}, history: [] })
      const updateWorker = (key, value) => {
        if (!active || !workers.has(uid)) return
        workers.set(uid, { ...workers.get(uid), [key]: value })
        emit()
      }
      const profile = {}
      const profileFieldsLoaded = new Set()
      const updateProfile = (key, value) => {
        profile[key] = value
        profileFieldsLoaded.add(key)
        updateWorker('profile', { ...profile })
        if (profileFieldsLoaded.size === 5) updateWorker('profileLoaded', true)
      }
      let userProfileStops = null
      function startUserProfileListeners() {
        userProfileStops = [
          onValue(ref(db, `users/${uid}/name`), child => updateProfile('name', child.val()), onWorkerError),
          onValue(ref(db, `users/${uid}/workerId`), child => updateProfile('workerId', child.val()), onWorkerError),
          onValue(ref(db, `users/${uid}/role`), child => updateProfile('role', child.val()), onWorkerError),
          onValue(ref(db, `users/${uid}/approvalStatus`), child => updateProfile('approvalStatus', child.val()), onWorkerError),
          onValue(ref(db, `users/${uid}/approved`), child => updateProfile('approved', child.val()), onWorkerError),
          watchWorkerBand(uid, value => updateWorker('latest', value), onWorkerError),
          onValue(ref(db, `workerAlerts/${uid}`), child => updateWorker('alerts', child.val() || {}), onWorkerError),
          onValue(ref(db, `workerSafetyHistory/${uid}/events`), child => {
            const history = []
            child.forEach(event => history.push({ ...event.val(), id: event.key }))
            updateWorker('history', history)
          }, onWorkerError),
        ]
      }
      const directoryStop = onValue(ref(db, `workerDirectory/${uid}`), snapshot => {
        if (snapshot.exists()) {
          if (userProfileStops) {
            userProfileStops.forEach(stop => stop())
            userProfileStops = null
          }
          workers.set(uid, {
            uid,
            profile: snapshot.val(),
            profileLoaded: true,
            latest: null,
            alerts: {},
            history: [],
            profileSource: 'DIRECTORY_PROFILE',
          })
          emit()
          return
        }
        if (userProfileStops) return
        startUserProfileListeners()
      }, onWorkerError)
      workerStops.set(uid, [() => {
        directoryStop()
        if (userProfileStops) userProfileStops.forEach(stop => stop())
      }])
    }
    emit()
  }, onWorkerError)

  return () => {
    active = false
    stopAssignments()
    workerStops.forEach(stops => stops.forEach(stop => stop()))
    workerStops.clear()
    workers.clear()
  }
}

export function watchSupervisorAssignments(supervisorUids, callback, onError) {
  const assignments = {}
  const stops = new Map()
  const emit = () => callback({ ...assignments })
  for (const uid of supervisorUids) {
    if (stops.has(uid)) continue
    stops.set(uid, onValue(ref(db, `supervisorAssignments/${uid}`), snapshot => {
      assignments[uid] = snapshot.val() || {}
      emit()
    }, onError))
  }
  for (const [uid, stop] of stops) {
    if (supervisorUids.includes(uid)) continue
    stop()
    stops.delete(uid)
    delete assignments[uid]
  }
  emit()
  return () => stops.forEach(stop => stop())
}

export function watchWorkerSensors(workerUids, callback, onError) {
  const readings = {}
  const stops = new Map()
  const emit = () => callback({ ...readings })
  for (const uid of workerUids) {
    if (stops.has(uid)) continue
    stops.set(uid, watchWorkerBand(uid, value => {
      readings[uid] = value
      emit()
    }, onError))
  }
  for (const [uid, stop] of stops) {
    if (workerUids.includes(uid)) continue
    stop()
    stops.delete(uid)
    delete readings[uid]
  }
  emit()
  return () => stops.forEach(stop => stop())
}

const emergencyQuery = () => query(ref(db, 'emergencyAlerts'), orderByChild('receivedAt'), limitToLast(100))
export const getRecentEmergencyAlerts = () => get(emergencyQuery())
export const watchEmergencyAlertChildren = (onAdded, onChanged, onError) => {
  const target = emergencyQuery()
  const stopAdded = onChildAdded(target, onAdded, onError)
  const stopChanged = onChildChanged(target, onChanged, onError)
  return () => { stopAdded(); stopChanged() }
}

export async function recordDashboardAlertDelivery(id, deliveryMs) {
  const receipt = {
    dashboardReceivedAt: serverTimestamp(),
    deliveryStatus: 'delivered',
  }
  if (Number.isFinite(deliveryMs) && deliveryMs >= 0) {
    receipt.dashboardDeliveryMs = deliveryMs
    receipt.slaStatus = deliveryMs <= 10_000 ? 'pass' : 'fail'
  }
  await update(ref(db, `emergencyAlerts/${id}`), receipt)
  const slaStatus = receipt.slaStatus || 'not-tested'
  return slaStatus
}

export function setWorkerApproval(uid, status, adminUid, profileOnly = false) {
  const audit = status === 'approved'
    ? { approvalStatus: status, approved: true, approvedAt: serverTimestamp(), approvedBy: adminUid, rejectedAt: null, rejectedBy: null }
    : status === 'suspended'
      ? { approvalStatus: status, approved: false, suspendedAt: serverTimestamp(), suspendedBy: adminUid }
      : { approvalStatus: status, approved: false, rejectedAt: serverTimestamp(), rejectedBy: adminUid, approvedAt: null, approvedBy: null }
  return update(ref(db, `${profileOnly ? 'workerDirectory' : 'users'}/${uid}`), audit)
}
export const updateShift = (uid, active) => update(ref(db, `users/${uid}`), { shiftActive: active })

export async function assignWorkerSupervisor(uid, supervisorUid, profileOnly = false) {
  const workerPath = `${profileOnly ? 'workerDirectory' : 'users'}/${uid}`
  const workerSnapshot = await get(ref(db, workerPath))
  const worker = workerSnapshot.val()
  if (!worker || worker.role !== 'worker' || worker.approvalStatus === 'suspended') {
    throw new Error('Only an active worker profile can be assigned.')
  }
  if (supervisorUid) {
    const supervisorSnapshot = await get(ref(db, `users/${supervisorUid}`))
    const supervisor = supervisorSnapshot.val()
    if (supervisor?.role !== 'supervisor' || (supervisor.approvalStatus || (supervisor.approved ? 'approved' : 'pending')) !== 'approved') {
      throw new Error('Select an approved Supervisor.')
    }
  }

  let supervisorCode = null
  if (supervisorUid && !profileOnly) {
    const codeSnapshot = await get(ref(db, `supervisorProfiles/${supervisorUid}/joiningCode`))
    supervisorCode = codeSnapshot.val()
    if (typeof supervisorCode !== 'string' || !supervisorCode) {
      throw new Error('The selected Supervisor does not have a joining code.')
    }
  }
  const updates = {}
  if (worker.supervisorUid && worker.supervisorUid !== supervisorUid) {
    updates[`supervisorAssignments/${worker.supervisorUid}/${uid}`] = null
  }
  if (supervisorUid) updates[`supervisorAssignments/${supervisorUid}/${uid}`] = true
  updates[`${workerPath}/supervisorUid`] = supervisorUid || null
  if (!profileOnly) updates[`${workerPath}/supervisorCode`] = supervisorCode
  await update(ref(db), updates)
}

export async function ensureRequestedWorkerProfiles(preferredSupervisorEmail = '', adminUid) {
  const [usersSnapshot, directorySnapshot] = await Promise.all([
    get(ref(db, 'users')),
    get(ref(db, 'workerDirectory')),
  ])
  const users = usersSnapshot.val() || {}
  const directory = directorySnapshot.val() || {}
  const registeredWorkers = Object.entries(users).filter(([, profile]) => profile?.role === 'worker')
  const approvedSupervisor = Object.entries(users).find(([, profile]) => (
    profile?.role === 'supervisor'
    && profile.email?.trim().toLowerCase() === preferredSupervisorEmail.trim().toLowerCase()
    && (profile.approvalStatus === 'approved' || profile.approved === true)
  ))
  const registeredNames = new Set(registeredWorkers.map(([, profile]) => profile.name?.trim().toLowerCase()).filter(Boolean))
  const registeredIds = new Set(registeredWorkers.map(([, profile]) => profile.workerId?.trim().toUpperCase()).filter(Boolean))
  const directoryNames = new Set(Object.values(directory).map(profile => profile?.name?.trim().toLowerCase()).filter(Boolean))
  const directoryIds = new Set(Object.values(directory).map(profile => profile?.workerId?.trim().toUpperCase()).filter(Boolean))
  const created = []

  for (const requested of REQUESTED_WORKER_PROFILES) {
    const normalizedName = requested.name.toLowerCase()
    const normalizedId = requested.workerId.toUpperCase()
    if (registeredNames.has(normalizedName) || directoryNames.has(normalizedName)) continue

    let profile = { ...requested }
    if (registeredIds.has(normalizedId) || directoryIds.has(normalizedId)) {
      if (profile.name === 'Sandeepan Boss') {
        throw new Error(`The required worker identifier for ${profile.name} is already used by another profile.`)
      }
      const suffix = globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 12).toUpperCase()
      if (!suffix) throw new Error('Secure worker identifier generation is unavailable in this browser.')
      profile.workerId = `NSSB-${suffix}`
    }
    const uid = profileOnlyWorkerId(profile)
    if (directory[uid]) continue
    const directoryProfile = {
      ...profile,
      role: 'worker',
      approvalStatus: 'approved',
      approved: true,
      profileOnly: true,
      approvedAt: Date.now(),
      createdAt: Date.now(),
      ...(typeof adminUid === 'string' && adminUid ? { approvedBy: adminUid } : {}),
      ...(approvedSupervisor ? { supervisorUid: approvedSupervisor[0] } : {}),
    }
    const result = await runTransaction(ref(db, `workerDirectory/${uid}`), current => current === null ? directoryProfile : undefined)
    if (!result.committed) continue
    directory[uid] = directoryProfile
    directoryNames.add(normalizedName)
    directoryIds.add(profile.workerId.toUpperCase())
    if (approvedSupervisor) {
      await set(ref(db, `supervisorAssignments/${approvedSupervisor[0]}/${uid}`), true)
    }
    created.push(directoryProfile.name)
  }
  return created
}
