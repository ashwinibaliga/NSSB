import { useEffect, useMemo, useRef, useState } from 'react'
import { createChart, CrosshairMode, LineSeries, LineStyle } from 'lightweight-charts'
import { useTranslation } from 'react-i18next'
import {
  INITIAL_SAFETY_GRAPH_COUNTS,
  buildWorkerStockChartData,
  STOCK_CHART_FILTERS,
  STOCK_CHART_SERIES,
  isSafetyChartWorker,
} from '../services/stockSafetyChart'
import { ensureWorkerSafetyGraphBaseline, watchWorkerSafetyGraphBaseline } from '../services/database'

function timestampFromChartTime(time) {
  if (typeof time === 'number') return time * 1000
  if (typeof time === 'object' && time) return Date.UTC(time.year, time.month - 1, time.day)
  return null
}

function formatTime(timestamp, locale) {
  return new Date(timestamp).toLocaleString(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function StockSafetyHistoryChart({
  workerId,
  workerUid,
  events = [],
  locale = 'en-IN',
  persistBaseline = true,
}) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState('live')
  const [now, setNow] = useState(Date.now())
  const [hovered, setHovered] = useState(null)
  const [baseline, setBaseline] = useState(null)
  const [baselineError, setBaselineError] = useState('')
  const [chartVersion, setChartVersion] = useState(0)
  const chartContainerRef = useRef(null)
  const chartRef = useRef(null)
  const seriesRef = useRef({})
  const previousFilterRef = useRef(null)

  useEffect(() => {
    setBaseline(null)
    setBaselineError('')
    if (!isSafetyChartWorker(workerId) || !persistBaseline || !workerUid) return undefined

    let active = true
    const stop = watchWorkerSafetyGraphBaseline(workerUid, value => {
      if (active) setBaseline(value)
    }, error => {
      if (active) setBaselineError(error.message || t('Could not load starting totals.'))
    })
    ensureWorkerSafetyGraphBaseline(workerUid, workerId).catch(error => {
      if (active) setBaselineError(error.message || t('Could not save starting totals.'))
    })
    return () => { active = false; stop() }
  }, [workerUid, workerId, persistBaseline, t])

  useEffect(() => {
    if (filter !== 'live') return undefined
    const timer = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [filter])

  const chart = useMemo(
    () => buildWorkerStockChartData(events, workerId, filter, now, baseline),
    [events, workerId, filter, now, baseline],
  )

  useEffect(() => {
    const container = chartContainerRef.current
    if (!container) return undefined

    const chartApi = createChart(container, {
      autoSize: true,
      attributionLogo: true,
      layout: {
        background: { type: 'solid', color: '#0b1220' },
        textColor: '#a8b5c7',
        fontFamily: "'DM Sans', sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#202b3b', style: LineStyle.Solid },
        horzLines: { color: '#202b3b', style: LineStyle.Solid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#8293ab', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#25354d' },
        horzLine: { color: '#8293ab', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#25354d' },
      },
      rightPriceScale: {
        borderColor: '#344256',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: '#344256',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 1,
        barSpacing: 12,
        minBarSpacing: 4,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      localization: { locale },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    })

    const seriesByKey = Object.fromEntries(STOCK_CHART_SERIES.map(series => [
      series.key,
      chartApi.addSeries(LineSeries, {
        title: t(series.label),
        color: series.color,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 4,
        priceFormat: { type: 'price', precision: 0, minMove: 1 },
      }),
    ]))
    const handleCrosshairMove = parameter => {
      const timestamp = timestampFromChartTime(parameter.time)
      if (!parameter.point || timestamp == null || parameter.point.x < 0 || parameter.point.y < 0) {
        setHovered(null)
        return
      }
      const values = STOCK_CHART_SERIES.map(series => ({
        ...series,
        count: parameter.seriesData.get(seriesByKey[series.key])?.value ?? 0,
      }))
      setHovered({ timestamp, x: parameter.point.x, values })
    }

    chartApi.subscribeCrosshairMove(handleCrosshairMove)
    chartRef.current = chartApi
    seriesRef.current = seriesByKey
    setChartVersion(version => version + 1)

    return () => {
      chartApi.unsubscribeCrosshairMove(handleCrosshairMove)
      chartApi.remove()
      chartRef.current = null
      seriesRef.current = {}
      previousFilterRef.current = null
    }
  }, [locale, t])

  useEffect(() => {
    const chartApi = chartRef.current
    if (!chartApi) return
    for (const series of STOCK_CHART_SERIES) {
      const line = seriesRef.current[series.key]
      const data = chart.events.length
        ? chart.points.map(point => ({
          time: Math.floor(point.timestampMs / 1000),
          value: point[series.key],
        }))
        : []
      line.setData(data)
    }
    if (previousFilterRef.current !== filter) {
      chartApi.timeScale().fitContent()
      previousFilterRef.current = filter
    }
  }, [chart, filter, chartVersion])

  return <section className="card stock-safety-chart" aria-label={t('Safety Analytics')}>
    <div className="card-heading stock-safety-heading">
      <div>
        <h2>{t('Safety Analytics')}</h2>
        <p className="muted">{t('Event counts per time interval for this worker.')}</p>
      </div>
      <div className="stock-chart-heading-meta">
        <span className="count-pill">{t('Events')}: {chart.events.length}</span>
      </div>
    </div>
    <div className="stock-chart-controls" role="group" aria-label={t('Time range')}>
      {STOCK_CHART_FILTERS.map(option => <button
        key={option.key}
        type="button"
        className={`stock-chart-filter${filter === option.key ? ' is-selected' : ''}`}
        aria-pressed={filter === option.key}
        onClick={() => { setFilter(option.key); setHovered(null) }}
      >{t(option.label)}</button>)}
    </div>
    <div className="stock-chart-legend">
      {STOCK_CHART_SERIES.map(series => <span key={series.key}>
        <i style={{ backgroundColor: series.color }}/>
        {t(series.label)} <strong>{chart.counts[series.key]}</strong>
      </span>)}
    </div>
    {chart.initialBaseline && <div className="stock-chart-baseline">
      <strong>{t('Starting totals')}</strong>
      {STOCK_CHART_SERIES.map(series => <span key={series.key}>
        {t(series.label)}: {INITIAL_SAFETY_GRAPH_COUNTS[series.key]}
      </span>)}
      <small>{t('Starting totals are separate from recorded events.')}</small>
      {baselineError && <small className="worker-management-error" role="alert">{baselineError}</small>}
    </div>}
    <div className="stock-chart-plot">
      <div
        ref={chartContainerRef}
        className="stock-chart-canvas"
        role="img"
        aria-label={t('Safety event counts by time')}
      />
      {chart.events.length === 0 && <p className="stock-chart-empty">
        {t('Waiting for safety-band data')}
      </p>}
      {hovered && <div
        className="stock-chart-tooltip"
        role="tooltip"
        style={{
          left: `${Math.max(8, Math.min(hovered.x, Math.max(8, (chartContainerRef.current?.clientWidth || 320) - 238)))}px`,
        }}
      >
        <time>{formatTime(hovered.timestamp, locale)}</time>
        {hovered.values.map(series => <span className="stock-chart-tooltip-row" key={series.key}>
          <i style={{ backgroundColor: series.color }}/>
          <strong>{t(series.label)}</strong>
          <b>{series.count}</b>
        </span>)}
      </div>}
    </div>
  </section>
}
