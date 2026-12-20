import test from 'node:test'
import assert from 'node:assert/strict'
import { appendBandSensorSample, detectFallPattern } from '../src/services/r2Detection.js'

function readings({ heartRateAfterImpact = 103, impactMotion = 2.5 } = {}) {
  const values = [
    [0, 1, 70],
    [1_000, 1.02, 72],
    [2_000, 0.99, 71],
    [3_000, impactMotion, 75],
    [4_000, 1.02, heartRateAfterImpact],
    [5_000, 1.01, heartRateAfterImpact],
    [6_000, 1, heartRateAfterImpact],
    [7_000, 1.02, heartRateAfterImpact],
  ]
  return values.reduce((samples, [timestampMs, motionG, heartRate]) => (
    appendBandSensorSample(samples, { timestampMs, motionG, heartRate }, timestampMs)
  ), [])
}

test('detects an impact with elevated heart rate and post-impact inactivity', () => {
  assert.equal(detectFallPattern(readings(), 7_000).detected, true)
})

test('rejects impact-only and heart-rate-only patterns', () => {
  assert.equal(detectFallPattern(readings({ heartRateAfterImpact: 72 }), 7_000).detected, false)
  assert.equal(detectFallPattern(readings({ impactMotion: 1.04 }), 7_000).detected, false)
})

test('requires post-impact inactivity and expires old live windows', () => {
  const movingAfterImpact = readings().map((sample, index) => (
    index > 3 ? { ...sample, motionG: 1.4 + (index % 2) * 0.2 } : sample
  ))
  assert.equal(detectFallPattern(movingAfterImpact, 7_000).detected, false)
  assert.equal(detectFallPattern(readings(), 40_000).detected, false)
})

test('requires complete, time-ordered sensor readings', () => {
  const valid = appendBandSensorSample([], { timestampMs: 1_000, motionG: 1, heartRate: 70 }, 1_000)
  assert.equal(appendBandSensorSample(valid, { timestampMs: 900, motionG: 2.5, heartRate: 100 }, 2_000), valid)
  assert.equal(appendBandSensorSample(valid, { timestampMs: 2_000, motionG: 1, heartRate: null }, 2_000), valid)
})
