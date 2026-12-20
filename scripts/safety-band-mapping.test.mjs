import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { SAFETY_BAND_WORKER_ID, resolveSafetyBandWorker } = require('../functions/safetyBandMapping.cjs')

const approvedWorker = {
  role: 'worker',
  approvalStatus: 'approved',
  workerId: SAFETY_BAND_WORKER_ID,
}

test('maps the single safety-band feed to the unique approved worker with the configured ID', () => {
  assert.deepEqual(
    resolveSafetyBandWorker({ workerUid123: approvedWorker }, { heartRate: 80 }),
    { uid: 'workerUid123', profile: approvedWorker },
  )
})

test('uses an explicit worker UID only when its profile has the configured worker ID', () => {
  assert.equal(
    resolveSafetyBandWorker({ otherUid: { ...approvedWorker, workerId: 'OTHER' } }, { workerUid: 'otherUid' }),
    null,
  )
  assert.equal(
    resolveSafetyBandWorker({ workerUid123: approvedWorker }, { workerUid: 'workerUid123', workerId: 'OTHER' }),
    null,
  )
})

test('refuses missing, duplicate, or unapproved target profiles', () => {
  assert.equal(resolveSafetyBandWorker({}, {}), null)
  assert.equal(resolveSafetyBandWorker({
    first: approvedWorker,
    second: approvedWorker,
  }, {}), null)
  assert.equal(resolveSafetyBandWorker({
    pending: { ...approvedWorker, approvalStatus: 'pending', approved: false },
  }, {}), null)
})
