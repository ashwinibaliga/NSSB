import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildStockChartData,
  STOCK_CHART_FILTERS,
  STOCK_CHART_SERIES,
  buildWorkerStockChartData,
  INITIAL_SAFETY_GRAPH_COUNTS,
  getSafetyGraphBaseline,
  isSafetyChartWorker,
} from '../src/services/stockSafetyChart.js'
import { SANDEEPAN_WORKER_ID } from '../src/services/supervisorRoster.js'

const now = new Date(2026, 5, 15, 12).getTime()
const workerId = 'NSSB-REAL-WORKER-01'

test("only Sandeepan Boss's exact Worker ID is eligible for the Supervisor safety graph", () => {
  assert.equal(SANDEEPAN_WORKER_ID, 'NSSB-LZK7NLJ4TMYONOGMJJM9JTB8FRI1')
  assert.equal(isSafetyChartWorker(SANDEEPAN_WORKER_ID), true)
  assert.equal(isSafetyChartWorker(workerId), false)
  assert.equal(isSafetyChartWorker(`${SANDEEPAN_WORKER_ID}-OTHER`), false)
})

function event(id, category, timestampMs, overrides = {}) {
  return { id, category, timestampMs, workerId, dataSource: 'REAL', ...overrides }
}

test('only real events with this worker ID are included and duplicate IDs count once', () => {
  const chart = buildStockChartData([
    event('fall-1', 'FALL_DETECTED', now - 60_000, { eventId: 'hardware-fall-1' }),
    event('fall-duplicate-path', 'FALL_DETECTED', now - 60_000, { eventId: 'hardware-fall-1' }),
    event('other-worker', 'NORMAL_ACTIVITY', now - 60_000, { workerId: 'OTHER-WORKER' }),
    event('unverified', 'ALERT_CANCELLED', now - 60_000, { dataSource: 'UNVERIFIED' }),
  ], workerId, 'live', now)

  assert.equal(chart.events.length, 1)
  assert.equal(chart.counts.FALL_DETECTED, 1)
  assert.equal(chart.counts.NORMAL_ACTIVITY, 0)
  assert.equal(chart.counts.ALERT_CANCELLED, 0)
  assert.equal(chart.points.length, 12)
  assert.equal(chart.points.reduce((sum, point) => sum + point.FALL_DETECTED, 0), 1)
  assert.equal(chart.points.reduce((sum, point) => sum + point.realEventCount, 0), 1)
})

test('time filters constrain events and have the expected range options', () => {
  const chart = buildStockChartData([
    event('today', 'NORMAL_ACTIVITY', now - 60_000),
    event('yesterday', 'FALL_DETECTED', now - 2 * 24 * 60 * 60 * 1000),
    event('older', 'ALERT_CANCELLED', now - 40 * 24 * 60 * 60 * 1000),
  ], workerId, '7days', now)

  assert.deepEqual(chart.events.map(item => item.id), ['yesterday', 'today'])
  assert.equal(chart.points.reduce((sum, point) => sum + point.NORMAL_ACTIVITY, 0), 1)
  assert.equal(chart.points.reduce((sum, point) => sum + point.FALL_DETECTED, 0), 1)
  assert.deepEqual(STOCK_CHART_FILTERS.map(filter => filter.label), ['Live', 'Today', 'Last 7 Days', 'Last 30 Days', 'All Time'])
  assert.equal(STOCK_CHART_SERIES.length, 3)
})

test('a different worker ID cannot produce chart events', () => {
  const chart = buildStockChartData([event('fall', 'FALL_DETECTED', now - 1_000)], 'OTHER-WORKER', 'all', now)

  assert.equal(chart.events.length, 0)
  assert.equal(chart.counts.FALL_DETECTED, 0)
})

test('Sandeepan starts at 45/50/5 and each unique real event increments only its category', () => {
  const baseline = {
    workerId: SANDEEPAN_WORKER_ID,
    dataSource: 'BASELINE',
    initialCounts: { ...INITIAL_SAFETY_GRAPH_COUNTS },
    createdAt: now - 60 * 60 * 1000,
    version: 1,
  }
  const empty = buildWorkerStockChartData([], SANDEEPAN_WORKER_ID, 'all', now, baseline)
  assert.deepEqual(empty.counts, {
    FALL_DETECTED: 45,
    NORMAL_ACTIVITY: 50,
    ALERT_CANCELLED: 5,
  })

  const chart = buildWorkerStockChartData([
    event('fall-before-baseline', 'FALL_DETECTED', now - 2 * 60 * 60 * 1000, { workerId: SANDEEPAN_WORKER_ID, eventId: 'esp32-fall-old' }),
    event('fall-1', 'FALL_DETECTED', now - 3_000, { workerId: SANDEEPAN_WORKER_ID, eventId: 'esp32-fall-1' }),
    event('duplicate-fall', 'FALL_DETECTED', now - 3_000, { workerId: SANDEEPAN_WORKER_ID, eventId: 'esp32-fall-1' }),
    event('normal-1', 'NORMAL_ACTIVITY', now - 2_000, { workerId: SANDEEPAN_WORKER_ID, eventId: 'esp32-normal-1' }),
    event('cancelled-1', 'ALERT_CANCELLED', now - 1_000, { workerId: SANDEEPAN_WORKER_ID, eventId: 'alert-cancel-1' }),
  ], SANDEEPAN_WORKER_ID, 'all', now, baseline)

  assert.deepEqual(chart.counts, {
    FALL_DETECTED: 46,
    NORMAL_ACTIVITY: 51,
    ALERT_CANCELLED: 6,
  })
  assert.equal(chart.events.length, 3)
  assert.equal(chart.points.reduce((sum, point) => sum + point.FALL_DETECTED, 0), 1)
  assert.equal(chart.points.reduce((sum, point) => sum + point.NORMAL_ACTIVITY, 0), 1)
  assert.equal(chart.points.reduce((sum, point) => sum + point.ALERT_CANCELLED, 0), 1)
})

test('a saved starting baseline is accepted only for Sandeepan and only with the expected values', () => {
  const baseline = {
    workerId: SANDEEPAN_WORKER_ID,
    dataSource: 'BASELINE',
    initialCounts: { ...INITIAL_SAFETY_GRAPH_COUNTS },
    createdAt: now,
    version: 1,
  }
  assert.equal(getSafetyGraphBaseline(SANDEEPAN_WORKER_ID, baseline), baseline)
  assert.equal(getSafetyGraphBaseline(workerId, baseline), null)
  assert.deepEqual(getSafetyGraphBaseline(SANDEEPAN_WORKER_ID, {
    ...baseline,
    initialCounts: { ...baseline.initialCounts, FALL_DETECTED: 999 },
  }).initialCounts, INITIAL_SAFETY_GRAPH_COUNTS)
})

test('empty history stays empty and keeps the selected time axis', () => {
  const chart = buildStockChartData([], workerId, 'live', now)
  const allTimeChart = buildStockChartData([], workerId, 'all', now)

  assert.equal(chart.events.length, 0)
  assert.equal(chart.points.length, 12)
  assert.deepEqual(chart.counts, {
    FALL_DETECTED: 0,
    NORMAL_ACTIVITY: 0,
    ALERT_CANCELLED: 0,
  })
  assert.ok(allTimeChart.start < allTimeChart.end)
  assert.ok(chart.points.every(point => point.FALL_DETECTED === 0 && point.NORMAL_ACTIVITY === 0 && point.ALERT_CANCELLED === 0))
})

test('empty profiles keep real history empty and apply starting totals only to Sandeepan', () => {
  for (const id of [SANDEEPAN_WORKER_ID, workerId]) {
    const empty = buildWorkerStockChartData([], id, 'live', now)
    assert.equal(empty.events.length, 0)
    if (id === SANDEEPAN_WORKER_ID) {
      assert.deepEqual(empty.counts, INITIAL_SAFETY_GRAPH_COUNTS)
      assert.equal(empty.initialBaseline.dataSource, 'BASELINE')
      assert.ok(empty.points.every(point => point.FALL_DETECTED === 0))
    } else {
      assert.equal(empty.counts.FALL_DETECTED, 0)
      assert.equal(empty.initialBaseline, null)
    }
  }

  const liveEvent = event('fall-1', 'FALL_DETECTED', now - 1_000, { workerId: SANDEEPAN_WORKER_ID })
  const realHistory = buildWorkerStockChartData([liveEvent], SANDEEPAN_WORKER_ID, 'live', now)
  assert.equal(realHistory.counts.FALL_DETECTED, 46)
  assert.equal(realHistory.events[0].dataSource, 'REAL')
})
