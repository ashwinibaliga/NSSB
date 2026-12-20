const WINDOW_MS = 30_000
const MAX_SAMPLES = 120
const BASELINE_SAMPLES = 3
const IMPACT_G = 2.2
const IMPACT_CHANGE_G = 0.8
const HEART_RATE_RISE_BPM = 20
const HEART_RATE_RISE_RATIO = 0.2
const HEART_RATE_WINDOW_MS = 5_000
const INACTIVITY_WINDOW_MS = 10_000
const INACTIVITY_SAMPLES = 3
const INACTIVITY_DURATION_MS = 2_000
const RESTING_G_TOLERANCE = 0.12
const MOVEMENT_DELTA_G = 0.08

function finiteNumber(value) {
  if (value == null || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function sensorTimestamp(band, receivedAt) {
  for (const [field, value] of [
    ['sensorTimestamp', band.sensorTimestamp],
    ['timestampMs', band.timestampMs],
    ['timestamp', band.timestamp],
    ['updatedAt', band.updatedAt],
    ['ts', band.ts],
  ]) {
    const numeric = finiteNumber(value)
    if (numeric != null) return field !== 'timestampMs' && numeric < 100_000_000_000 ? numeric * 1000 : numeric
    if (typeof value === 'string') {
      const parsed = Date.parse(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return receivedAt
}

export function appendBandSensorSample(samples, band, receivedAt = Date.now()) {
  if (!band || typeof band !== 'object') return samples

  let motionG = finiteNumber(band.motionG)
  if (motionG == null) {
    const x = finiteNumber(band.accelX ?? band.ax ?? band.axG)
    const y = finiteNumber(band.accelY ?? band.ay ?? band.ayG)
    const z = finiteNumber(band.accelZ ?? band.az ?? band.azG)
    if (x != null && y != null && z != null) motionG = Math.sqrt(x * x + y * y + z * z)
  }
  const heartRate = finiteNumber(band.heartRate)
  if (motionG == null || motionG < 0 || motionG > 32 || heartRate == null || heartRate < 20 || heartRate > 250) return samples

  const timestampMs = sensorTimestamp(band, receivedAt)
  const latest = samples[samples.length - 1]
  if (latest && timestampMs <= latest.timestampMs) return samples

  const next = [...samples, { timestampMs, receivedAtMs: receivedAt, motionG, heartRate }]
  return next.filter(sample => receivedAt - sample.receivedAtMs <= WINDOW_MS).slice(-MAX_SAMPLES)
}

function median(values) {
  const ordered = [...values].sort((a, b) => a - b)
  const middle = Math.floor(ordered.length / 2)
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2
}

function hasPostImpactInactivity(samples, impactIndex) {
  const impactTime = samples[impactIndex].timestampMs
  let quietRun = []

  for (let index = impactIndex + 1; index < samples.length; index += 1) {
    const sample = samples[index]
    if (sample.timestampMs - impactTime > INACTIVITY_WINDOW_MS) break
    const nearRestingMagnitude = Math.abs(sample.motionG - 1) <= RESTING_G_TOLERANCE
    const stableFromPrevious = quietRun.length === 0
      || Math.abs(sample.motionG - samples[index - 1].motionG) <= MOVEMENT_DELTA_G

    if (nearRestingMagnitude && stableFromPrevious) {
      quietRun.push(sample)
      if (quietRun.length >= INACTIVITY_SAMPLES
        && quietRun[quietRun.length - 1].timestampMs - quietRun[0].timestampMs >= INACTIVITY_DURATION_MS) return true
    } else {
      quietRun = []
    }
  }
  return false
}

export function detectFallPattern(samples, now = Date.now()) {
  const recentSamples = Array.isArray(samples)
    ? samples.filter(sample => now - sample.receivedAtMs <= WINDOW_MS)
    : []
  if (recentSamples.length < BASELINE_SAMPLES + 4) {
    return { status: 'collecting', detected: false }
  }

  for (let index = BASELINE_SAMPLES; index < recentSamples.length; index += 1) {
    const current = recentSamples[index]
    const previous = recentSamples[index - 1]
    if (current.motionG < IMPACT_G || Math.abs(current.motionG - previous.motionG) < IMPACT_CHANGE_G) continue

    const baselineHeartRate = median(recentSamples.slice(index - BASELINE_SAMPLES, index).map(sample => sample.heartRate))
    const requiredHeartRateRise = Math.max(HEART_RATE_RISE_BPM, baselineHeartRate * HEART_RATE_RISE_RATIO)
    const heartRatePeak = recentSamples
      .slice(index)
      .filter(sample => sample.timestampMs - current.timestampMs <= HEART_RATE_WINDOW_MS)
      .reduce((peak, sample) => Math.max(peak, sample.heartRate), baselineHeartRate)
    const heartRateRise = heartRatePeak - baselineHeartRate
    if (heartRateRise < requiredHeartRateRise) continue
    if (!hasPostImpactInactivity(recentSamples, index)) continue

    return {
      status: 'detected',
      detected: true,
      timestampMs: current.timestampMs,
      receivedAtMs: current.receivedAtMs,
      heartRateRiseBpm: Math.round(heartRateRise * 10) / 10,
    }
  }

  return { status: 'monitoring', detected: false }
}
