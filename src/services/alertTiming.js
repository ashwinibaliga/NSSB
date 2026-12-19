const EARLIEST_VALID_EPOCH = Date.UTC(2000, 0, 1)

export function toEpochMilliseconds(value) {
  if (value == null || value === '') return null

  if (typeof value === 'object') {
    if (Number.isFinite(Number(value.seconds))) {
      return toEpochMilliseconds(Number(value.seconds) + Number(value.nanoseconds || 0) / 1e9)
    }
    return null
  }

  let numeric
  if (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value.trim())) {
    numeric = Date.parse(value)
  } else {
    numeric = Number(value)
  }
  if (!Number.isFinite(numeric)) return null

  const milliseconds = numeric < 100_000_000_000 ? numeric * 1000 : numeric
  if (milliseconds < EARLIEST_VALID_EPOCH || milliseconds > 8.64e15) return null
  return milliseconds
}

export function calculateDashboardLatency(activatedAt, dashboardReceivedAt) {
  const activatedMs = toEpochMilliseconds(activatedAt)
  const receivedMs = toEpochMilliseconds(dashboardReceivedAt)
  if (activatedMs == null || receivedMs == null || receivedMs < activatedMs) return null
  return Math.round(receivedMs - activatedMs)
}
