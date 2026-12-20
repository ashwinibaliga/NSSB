import test from 'node:test'
import assert from 'node:assert/strict'
import {
  countUniqueAssignedWorkers,
  mergeWorkerProfiles,
  profileOnlyWorkerId,
  REQUESTED_WORKER_PROFILES,
  workerSafetyStatus,
} from '../src/services/workerManagement.js'

test('requested worker IDs are unique and preserve Sandeepan’s ID', () => {
  assert.equal(REQUESTED_WORKER_PROFILES.length, 10)
  assert.equal(REQUESTED_WORKER_PROFILES[0].workerId, 'NSSB-LZK7NLJ4TMYONOGMJJM9JTB8FRI1')
  assert.equal(new Set(REQUESTED_WORKER_PROFILES.map(profile => profile.workerId)).size, 10)
})

test('registered accounts replace duplicate directory records without overwriting IDs', () => {
  const merged = mergeWorkerProfiles(
    { real: { name: 'Sandeepan Boss', role: 'worker', workerId: 'NSSB-REAL-ID' } },
    {
      localMatch: { name: 'sandeepan boss', role: 'worker', workerId: 'NSSB-LZK7NLJ4TMYONOGMJJM9JTB8FRI1' },
      directoryOnly: { name: 'Rahul Kumar', role: 'worker', workerId: 'NSSB-RK-2026-002', approvalStatus: 'approved' },
    },
  )

  assert.equal(merged.length, 2)
  assert.equal(merged.find(worker => worker.uid === 'real').profile.workerId, 'NSSB-REAL-ID')
  assert.equal(merged.find(worker => worker.uid === 'directoryOnly').profileOnly, true)
})

test('joined worker count includes only unique approved assigned worker IDs', () => {
  const profiles = [
    { uid: 'a', profile: { role: 'worker', approvalStatus: 'approved', workerId: 'NSSB-ONE' } },
    { uid: 'duplicate', profile: { role: 'worker', approved: true, workerId: 'nssb-one' } },
    { uid: 'pending', profile: { role: 'worker', approvalStatus: 'pending', workerId: 'NSSB-TWO' } },
    { uid: 'suspended', profile: { role: 'worker', approvalStatus: 'suspended', workerId: 'NSSB-THREE' } },
    { uid: 'unassigned', profile: { role: 'worker', approved: true, workerId: 'NSSB-FOUR' } },
    { uid: 'supervisor', profile: { role: 'supervisor', approved: true, workerId: 'NSSB-FIVE' } },
  ]
  const assignments = { supervisorA: { a: true, duplicate: true, pending: true, suspended: true }, supervisorB: { unassigned: false } }

  assert.equal(countUniqueAssignedWorkers(profiles, assignments), 1)
})

test('sensor status uses fresh real readings and treats stale values as inactive', () => {
  const now = 1_000_000
  assert.equal(workerSafetyStatus({ receivedAt: now - 1_000 }, now), 'ACTIVE')
  assert.equal(workerSafetyStatus({ receivedAt: now - 1_000, fall: true }, now), 'ALERT')
  assert.equal(workerSafetyStatus({ receivedAt: now - 61_000 }, now), 'INACTIVE')
  assert.equal(profileOnlyWorkerId({ workerId: 'NSSB-RK-2026-002' }), 'directory-nssb-rk-2026-002')
})
