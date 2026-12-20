export const REQUESTED_WORKER_PROFILES = [
  { name: 'Sandeepan Boss', workerId: 'NSSB-LZK7NLJ4TMYONOGMJJM9JTB8FRI1' },
  { name: 'Rahul Kumar', workerId: 'NSSB-RK-2026-002' },
  { name: 'Arjun Shetty', workerId: 'NSSB-AS-2026-003' },
  { name: 'Priya Nair', workerId: 'NSSB-PN-2026-004' },
  { name: 'Ananya Rao', workerId: 'NSSB-AR-2026-005' },
  { name: 'Rohit Sharma', workerId: 'NSSB-RS-2026-006' },
  { name: 'Kiran Kumar', workerId: 'NSSB-KK-2026-007' },
  { name: 'Sneha Reddy', workerId: 'NSSB-SR-2026-008' },
  { name: 'Akash Gowda', workerId: 'NSSB-AG-2026-009' },
  { name: 'Pooja Sharma', workerId: 'NSSB-PS-2026-010' },
]

const normalize = value => String(value || '').trim().toLowerCase()
const normalizeId = value => String(value || '').trim().toUpperCase()
const approved = profile => profile?.approvalStatus === 'approved' || profile?.approved === true

export function mergeWorkerProfiles(users = {}, directory = {}) {
  const registered = Object.entries(users)
    .filter(([, profile]) => profile?.role === 'worker')
    .map(([uid, profile]) => ({ uid, profile, profileOnly: false }))
  const names = new Set(registered.map(worker => normalize(worker.profile.name)).filter(Boolean))
  const ids = new Set(registered.map(worker => normalizeId(worker.profile.workerId)).filter(Boolean))
  const profileOnly = Object.entries(directory)
    .filter(([, profile]) => profile?.role === 'worker')
    .filter(([, profile]) => !names.has(normalize(profile.name)) && !ids.has(normalizeId(profile.workerId)))
    .map(([uid, profile]) => ({ uid, profile, profileOnly: true }))
  return [...registered, ...profileOnly]
}

export function countUniqueAssignedWorkers(workers = [], assignments = {}) {
  const workerIds = new Set()
  for (const worker of workers) {
    const workerId = normalizeId(worker.profile?.workerId)
    if (
      worker.profile?.role !== 'worker'
      || !approved(worker.profile)
      || !workerId
      || worker.profile.approvalStatus === 'suspended'
      || !Object.values(assignments).some(supervisorMap => supervisorMap?.[worker.uid] === true)
    ) continue
    workerIds.add(workerId)
  }
  return workerIds.size
}

const configuredSensorTimeout = Number(import.meta.env?.VITE_SENSOR_OFFLINE_TIMEOUT_SECONDS)
const SENSOR_TIMEOUT_MS = Number.isFinite(configuredSensorTimeout) && configuredSensorTimeout > 0 ? configuredSensorTimeout * 1000 : 60_000

export function workerSafetyStatus(sensor, now = Date.now(), timeoutMs = SENSOR_TIMEOUT_MS) {
  const receivedAt = Number(sensor?.receivedAt ?? sensor?.timestampMs ?? sensor?.updatedAt)
  if (!Number.isFinite(receivedAt) || receivedAt <= 0 || receivedAt > now || now - receivedAt > timeoutMs) {
    return 'INACTIVE'
  }
  const truthy = value => value === true || value === 1 || (typeof value === 'string' && value.trim().toLowerCase() === 'true')
  const alert = truthy(sensor.sos) || truthy(sensor.fall) || truthy(sensor.hrAlert)
    || truthy(sensor.noMovement) || truthy(sensor.no_movement)
    || truthy(sensor.noMovementAlert) || truthy(sensor.noMovementEmergency)
  return alert ? 'ALERT' : 'ACTIVE'
}

export function profileOnlyWorkerId(profile) {
  return `directory-${normalizeId(profile.workerId).toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`
}
