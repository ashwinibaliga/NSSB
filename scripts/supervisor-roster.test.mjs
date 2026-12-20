import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSupervisorRoster, SANDEEPAN_WORKER_ID } from '../src/services/supervisorRoster.js'

const supervisorEmail = 'ashwini01@gmail.com'

test('local worker profiles have unique IDs and no authentication or sensor records', () => {
  const roster = buildSupervisorRoster([], supervisorEmail)

  assert.equal(roster.length, 10)
  assert.equal(roster[0].profile.name, 'Sandeepan Boss')
  assert.equal(roster[0].profile.workerId, SANDEEPAN_WORKER_ID)
  assert.equal(new Set(roster.map(worker => worker.profile.workerId)).size, 10)
  assert.ok(roster.every(worker => worker.profileSource === 'LOCAL_PROFILE'))
  assert.ok(roster.every(worker => worker.latest === null && worker.history.length === 0))
  assert.ok(roster.every(worker => !('email' in worker.profile) && !('password' in worker.profile)))
})

test('approved registered workers replace matching local profiles without duplication', () => {
  const registered = [{
    uid: 'real-worker-uid',
    profile: {
      name: 'Sandeepan Boss',
      workerId: SANDEEPAN_WORKER_ID,
      role: 'worker',
      approvalStatus: 'approved',
    },
    latest: { heartRate: 82 },
    alerts: {},
    history: [],
    profileLoaded: true,
  }]

  const roster = buildSupervisorRoster(registered, supervisorEmail)

  assert.equal(roster.length, 10)
  assert.equal(roster.filter(worker => worker.profile.workerId === SANDEEPAN_WORKER_ID).length, 1)
  assert.equal(roster.find(worker => worker.profile.workerId === SANDEEPAN_WORKER_ID).uid, 'real-worker-uid')
})

test('pending registrations are not shown as approved workers', () => {
  const roster = buildSupervisorRoster([{
    uid: 'pending-worker-uid',
    profile: { name: 'Pending Worker', workerId: 'NSSB-PENDING-01', role: 'worker', approvalStatus: 'pending' },
  }], supervisorEmail)

  assert.equal(roster.length, 10)
  assert.equal(roster.some(worker => worker.uid === 'pending-worker-uid'), false)
})

test('local worker profiles are scoped to the requested supervisor account', () => {
  assert.equal(buildSupervisorRoster([], 'another-supervisor@example.test').length, 0)
  assert.equal(buildSupervisorRoster([], 'ASHWINI01@GMAIL.COM').length, 10)
})
