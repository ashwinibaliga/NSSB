import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildCumulativeTimeline,
  countHistoryEvents,
} from '../src/services/safetyHistory.js'

test('real cumulative timeline counts persisted events and orders them', () => {
  const events = [
    { id: 'later', category: 'FALL_DETECTED', dataSource: 'REAL', timestampMs: 200 },
    { id: 'unverified', category: 'FALL_DETECTED', dataSource: 'UNVERIFIED', timestampMs: 50 },
    { id: 'earlier', category: 'NORMAL_ACTIVITY', dataSource: 'REAL', timestampMs: 100 },
  ]
  const timeline = buildCumulativeTimeline(events)
  const counts = countHistoryEvents(events)

  assert.equal(timeline.counts.FALL_DETECTED, 1)
  assert.equal(timeline.counts.NORMAL_ACTIVITY, 1)
  assert.deepEqual(counts, {
    FALL_DETECTED: 1,
    NORMAL_ACTIVITY: 1,
    ALERT_CANCELLED: 0,
  })
  assert.deepEqual(timeline.points.map(point => point.timestampMs), [100, 100, 200])
  assert.equal(timeline.points[2].FALL_DETECTED, 1)
})

test('empty history produces zero real counts and no generated events', () => {
  const timeline = buildCumulativeTimeline([])
  const counts = countHistoryEvents([])

  assert.deepEqual(counts, {
    FALL_DETECTED: 0,
    NORMAL_ACTIVITY: 0,
    ALERT_CANCELLED: 0,
  })
  assert.equal(timeline.points.length, 1)
  assert.deepEqual(timeline.counts, counts)
})
