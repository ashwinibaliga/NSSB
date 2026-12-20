const SAFETY_BAND_WORKER_ID = 'NSSB-LZK7NLJ4TMYONOGMJJM9JTB8FRI1'

function isApprovedWorker(profile) {
  if (profile?.role !== 'worker') return false
  const status = typeof profile.approvalStatus === 'string'
    ? profile.approvalStatus.trim().toLowerCase()
    : profile.approved === true ? 'approved' : 'pending'
  return status === 'approved'
}

function resolveSafetyBandWorker(users, record) {
  if (!record || typeof record !== 'object') return null
  if (record.workerId && record.workerId !== SAFETY_BAND_WORKER_ID) return null

  if (typeof record.workerUid === 'string' && record.workerUid) {
    const profile = users?.[record.workerUid]
    return isApprovedWorker(profile) && profile.workerId === SAFETY_BAND_WORKER_ID
      ? { uid: record.workerUid, profile }
      : null
  }

  const matches = Object.entries(users || {}).filter(([, profile]) => (
    profile?.workerId === SAFETY_BAND_WORKER_ID && isApprovedWorker(profile)
  ))
  return matches.length === 1 ? { uid: matches[0][0], profile: matches[0][1] } : null
}

module.exports = { SAFETY_BAND_WORKER_ID, resolveSafetyBandWorker }
