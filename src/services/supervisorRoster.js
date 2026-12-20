export const SANDEEPAN_WORKER_ID = 'NSSB-LZK7NLJ4TMYONOGMJJM9JTB8FRI1'
const LOCAL_PROFILE_SUPERVISOR_EMAIL = 'ashwini01@gmail.com'

const LOCAL_WORKER_PROFILES = [
  { name: 'Sandeepan Boss', workerId: SANDEEPAN_WORKER_ID },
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

function normalizedName(worker) {
  return String(worker.profile?.name || '').trim().toLowerCase()
}

function normalizedWorkerId(worker) {
  return String(worker.profile?.workerId || '').trim().toUpperCase()
}

function isApprovedWorker(worker) {
  return worker.profile?.role === 'worker'
    && (worker.profile.approvalStatus === 'approved' || worker.profile.approved === true)
}

export function buildSupervisorRoster(registeredWorkers = [], supervisorEmail = '') {
  const registered = registeredWorkers.filter(isApprovedWorker)
  const registeredNames = new Set(registered.map(normalizedName))
  const registeredIds = new Set(registered.map(normalizedWorkerId))
  const isLocalProfileSupervisor = supervisorEmail.trim().toLowerCase() === LOCAL_PROFILE_SUPERVISOR_EMAIL
  const localProfiles = (isLocalProfileSupervisor ? LOCAL_WORKER_PROFILES : [])
    .filter(profile => (
      !registeredNames.has(profile.name.toLowerCase())
      && !registeredIds.has(profile.workerId.toUpperCase())
    ))
    .map(profile => ({
      uid: `local-${profile.workerId.toLowerCase()}`,
      profile: {
        ...profile,
        role: 'worker',
        approvalStatus: 'not-applicable',
        approved: false,
      },
      latest: null,
      alerts: {},
      history: [],
      profileLoaded: true,
      profileSource: 'LOCAL_PROFILE',
    }))

  return [...registered, ...localProfiles]
}
