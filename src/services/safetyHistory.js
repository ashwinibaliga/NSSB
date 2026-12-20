export const SAFETY_CATEGORIES = [
  { key: 'FALL_DETECTED', label: 'Fall Detected', color: '#bd3b3b' },
  { key: 'NORMAL_ACTIVITY', label: 'Normal Activity', color: '#18764c' },
  { key: 'ALERT_CANCELLED', label: 'Alerts Cancelled', color: '#2563eb' },
]

export function countHistoryEvents(events = []) {
  const counts = Object.fromEntries(SAFETY_CATEGORIES.map(({ key }) => [key, 0]))
  for (const event of events) {
    if (event?.dataSource === 'REAL' && Object.hasOwn(counts, event.category)) {
      counts[event.category] += 1
    }
  }
  return counts
}

export function buildCumulativeTimeline(events = [], fallbackTime = Date.now()) {
  const allowedCategories = new Set(SAFETY_CATEGORIES.map(({ key }) => key))
  const timestampOf = event => Number(event?.timestampMs ?? event?.createdAt ?? event?.receivedAt)
  const sortedEvents = events
    .filter(event => event?.dataSource === 'REAL' && allowedCategories.has(event.category) && Number.isFinite(timestampOf(event)))
    .sort((left, right) => timestampOf(left) - timestampOf(right) || String(left.id || '').localeCompare(String(right.id || '')))
  const counts = Object.fromEntries(SAFETY_CATEGORIES.map(({ key }) => [key, 0]))
  const points = [{
    timestampMs: sortedEvents.length ? timestampOf(sortedEvents[0]) : fallbackTime,
    ...counts,
  }]

  for (const event of sortedEvents) {
    counts[event.category] += 1
    points.push({ timestampMs: timestampOf(event), ...counts })
  }

  return { points, counts }
}
