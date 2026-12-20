import test from 'node:test'
import assert from 'node:assert/strict'
import { canAccessRole, dashboardPath } from '../src/services/roleAccess.js'

test('only the verified profile role can access its dashboard', () => {
  const supervisor = { role: 'supervisor' }

  assert.equal(canAccessRole(supervisor, false, 'supervisor'), true)
  assert.equal(canAccessRole(supervisor, false, 'worker'), false)
  assert.equal(canAccessRole(supervisor, false, 'admin'), false)
  assert.equal(canAccessRole(supervisor, true, 'supervisor'), false)
})

test('dashboard routes are selected by role', () => {
  assert.equal(dashboardPath('worker'), '/worker')
  assert.equal(dashboardPath('supervisor'), '/supervisor')
  assert.equal(dashboardPath('admin'), '/admin')
})
