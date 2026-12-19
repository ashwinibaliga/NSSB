import { get, limitToLast, onChildAdded, onChildChanged, onValue, orderByChild, push, query, ref, serverTimestamp, set, update } from 'firebase/database'
import { db } from '../firebase/config'

export const watchUsers = (callback, onError) => onValue(ref(db, 'users'), snapshot => callback(snapshot.val() || {}), onError)
export const watchBand = (callback, onError) => onValue(ref(db, 'safety_band'), snapshot => callback(snapshot.val()), onError)
export const watchProfile = (uid, callback, onError) => onValue(ref(db, `users/${uid}`), snapshot => callback(snapshot.val()), onError)
export const watchAdminFlag = (uid, callback, onError) => onValue(ref(db, `admins/${uid}`), snapshot => callback(snapshot.val() === true), onError)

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

export async function createEmergencyDemoAlert(details) {
  const alertRef = push(ref(db, 'emergencyAlerts'))
  await set(alertRef, {
    ...details,
    alertId: alertRef.key,
    source: 'admin-demo',
    testOnly: true,
    status: 'confirmed',
    deliveryStatus: 'sent',
    receivedAt: serverTimestamp(),
  })
  return alertRef.key
}

export function setWorkerApproval(uid, status, adminUid) {
  const audit = status === 'approved'
    ? { approvalStatus: status, approved: true, approvedAt: serverTimestamp(), approvedBy: adminUid, rejectedAt: null, rejectedBy: null }
    : { approvalStatus: status, approved: false, rejectedAt: serverTimestamp(), rejectedBy: adminUid, approvedAt: null, approvedBy: null }
  return update(ref(db, `users/${uid}`), audit)
}
export const updateShift = (uid, active) => update(ref(db, `users/${uid}`), { shiftActive: active })
