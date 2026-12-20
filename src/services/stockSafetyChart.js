import { SANDEEPAN_WORKER_ID } from './supervisorRoster.js'

export const STOCK_CHART_SERIES = [
  { key: 'FALL_DETECTED', label: 'Fall Detected', color: '#dc2626' },
  { key: 'NORMAL_ACTIVITY', label: 'Normal Activity', color: '#16a34a' },
  { key: 'ALERT_CANCELLED', label: 'Alerts Cancelled', color: '#2563eb' },
]

export const STOCK_CHART_FILTERS = [
  { key: 'live', label: 'Live', durationMs: 60 * 60 * 1000, bucketCount: 12 },
  { key: 'today', label: 'Today', bucketCount: 24 },
  { key: '7days', label: 'Last 7 Days', durationMs: 7 * 24 * 60 * 60 * 1000, bucketCount: 28 },
  { key: '30days', label: 'Last 30 Days', durationMs: 30 * 24 * 60 * 60 * 1000, bucketCount: 30 },
  { key: 'all', label: 'All Time', bucketCount: 30 },
]

const seriesKeys = new Set(STOCK_CHART_SERIES.map(series => series.key))

export const INITIAL_SAFETY_GRAPH_COUNTS = Object.freeze({
  FALL_DETECTED: 45,
  NORMAL_ACTIVITY: 50,
  ALERT_CANCELLED: 5,
})

export function isSafetyChartWorker(workerId) {
  return workerId === SANDEEPAN_WORKER_ID
}

export function getSafetyGraphBaseline(workerId, savedBaseline) {
  if (!isSafetyChartWorker(workerId)) return null
  const savedCounts = savedBaseline?.initialCounts
  const hasSavedCounts = savedBaseline?.workerId === workerId
    && savedBaseline?.dataSource === 'BASELINE'
    && STOCK_CHART_SERIES.every(({ key }) => savedCounts?.[key] === INITIAL_SAFETY_GRAPH_COUNTS[key])
  if (hasSavedCounts) return savedBaseline
  return {
    workerId,
    dataSource: 'BASELINE',
    initialCounts: INITIAL_SAFETY_GRAPH_COUNTS,
    createdAt: 0,
  }
}

function eventTimestamp(event) {
  const timestamp = Number(event?.timestampMs ?? event?.createdAt ?? event?.receivedAt)
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null
}

function startOfToday(timestamp) {
  const date = new Date(timestamp)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

export function buildStockChartData(events, workerId, filterKey, now = Date.now(), baseline = null) {
  const filter = STOCK_CHART_FILTERS.find(option => option.key === filterKey)
  if (!filter || typeof workerId !== 'string' || !workerId) {
    return { events: [], points: [], counts: Object.fromEntries([...seriesKeys].map(key => [key, 0])), initialBaseline: null, start: now, end: now }
  }

  const initialBaseline = getSafetyGraphBaseline(workerId, baseline)
  const initialCounts = initialBaseline?.initialCounts
    || Object.fromEntries([...seriesKeys].map(key => [key, 0]))
  const baselineTime = Number(initialBaseline?.createdAt)
  const uniqueEvents = new Map()
  for (const event of events || []) {
    const timestamp = eventTimestamp(event)
    if (
      event?.dataSource !== 'REAL'
      || event.workerId !== workerId
      || !seriesKeys.has(event.category)
      || timestamp == null
      || timestamp > now
      || (Number.isFinite(baselineTime) && baselineTime > 0 && timestamp < baselineTime)
    ) continue
    const eventId = event.eventId || event.alertId || event.id
    if (typeof eventId !== 'string' || !eventId) continue
    const id = `${event.category}:${eventId}`
    if (!uniqueEvents.has(id)) uniqueEvents.set(id, { ...event, timestamp })
  }

  const allWorkerEvents = [...uniqueEvents.values()].sort((left, right) => left.timestamp - right.timestamp)
  let start
  let end = now
  if (filter.key === 'today') {
    start = startOfToday(now)
  } else if (filter.key === 'all') {
    const timelineStart = [
      allWorkerEvents[0]?.timestamp,
      baselineTime > 0 ? baselineTime : null,
    ].filter(Number.isFinite)
    start = timelineStart.length ? Math.min(...timelineStart) : now - 30 * 24 * 60 * 60 * 1000
  } else {
    start = now - filter.durationMs
  }
  if (start >= end) start = end - 30 * 60 * 1000

  const filteredEvents = allWorkerEvents.filter(event => event.timestamp >= start && event.timestamp <= end)
  const counts = { ...initialCounts }
  for (const event of allWorkerEvents) counts[event.category] += 1

  const bucketEvents = Array.from({ length: filter.bucketCount }, () => [])
  for (const event of filteredEvents) {
    const fraction = Math.max(0, Math.min(0.999999, (event.timestamp - start) / Math.max(1, end - start)))
    bucketEvents[Math.floor(fraction * bucketEvents.length)].push(event)
  }
  const points = bucketEvents.map((bucket, index) => {
    const intervalCounts = Object.fromEntries([...seriesKeys].map(key => [key, 0]))
    for (const event of bucket) intervalCounts[event.category] += 1
    return {
      timestampMs: start + ((index + 0.5) / filter.bucketCount) * Math.max(1, end - start),
      ...intervalCounts,
      realEventCount: bucket.length,
    }
  })

  return { events: filteredEvents, points, counts, initialBaseline, start, end }
}

export function buildWorkerStockChartData(events, workerId, filterKey, now = Date.now(), baseline = null) {
  return buildStockChartData(events, workerId, filterKey, now, baseline)
}
