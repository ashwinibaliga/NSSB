import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  buildCumulativeTimeline,
  countHistoryEvents,
  SAFETY_CATEGORIES,
} from '../services/safetyHistory'

const CHART_WIDTH = 760
const CHART_HEIGHT = 250
const PADDING = { top: 16, right: 18, bottom: 42, left: 44 }

function timelinePath(points, category, minTime, maxTime, maxCount) {
  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom
  const timeRange = Math.max(1, maxTime - minTime)
  return points.map((point, index) => {
    const x = PADDING.left + ((point.timestampMs - minTime) / timeRange) * plotWidth
    const y = PADDING.top + plotHeight - (point[category] / maxCount) * plotHeight
    return `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
}

export default function SafetyHistoryChart({ events = [], loading = false, error = '', locale = 'en-IN' }) {
  const { t } = useTranslation()
  const realTimeline = useMemo(() => buildCumulativeTimeline(events), [events])
  const realCounts = useMemo(() => countHistoryEvents(events), [events])
  const points = realTimeline.points
  const minTime = Math.min(...points.map(point => point.timestampMs))
  const maxTime = Math.max(...points.map(point => point.timestampMs))
  const maxCount = Math.max(1, ...points.flatMap(point => SAFETY_CATEGORIES.map(({ key }) => point[key])))
  const tickTimes = [minTime, minTime + (maxTime - minTime) / 2, maxTime]
  const hasRealEvents = Object.values(realCounts).some(count => count > 0)

  return <section className="card safety-history-chart">
    <div className="card-heading"><div><h2>{t('Safety history graph')}</h2><p className="muted">{t('Real events from this worker only.')}</p></div></div>
    <div className="history-chart-content">
      {error && <p className="history-chart-error" role="alert">{t('Safety history unavailable')}: {error}</p>}
      {!loading && !error && !hasRealEvents && <p className="history-chart-note">{t('Waiting for safety-band data')}</p>}
      <div className="history-chart-scroll">
        <svg className="history-chart-svg" viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={t('Cumulative safety history chart')}>
          {[0, 0.5, 1].map(fraction => {
            const y = PADDING.top + (CHART_HEIGHT - PADDING.top - PADDING.bottom) * fraction
            return <g key={fraction}>
              <line x1={PADDING.left} x2={CHART_WIDTH - PADDING.right} y1={y} y2={y} className="history-chart-grid"/>
              <text x={PADDING.left - 9} y={y + 4} textAnchor="end" className="history-chart-axis">{Math.round(maxCount * (1 - fraction))}</text>
            </g>
          })}
          {SAFETY_CATEGORIES.map(category => <path
            key={category.key}
            d={timelinePath(realTimeline.points, category.key, minTime, maxTime, maxCount)}
            fill="none"
            stroke={category.color}
            strokeWidth={2.8}
            vectorEffect="non-scaling-stroke"
          />)}
          <line x1={PADDING.left} x2={CHART_WIDTH - PADDING.right} y1={CHART_HEIGHT - PADDING.bottom} y2={CHART_HEIGHT - PADDING.bottom} className="history-chart-axis-line"/>
          {tickTimes.map((time, index) => {
            const x = PADDING.left + ((time - minTime) / Math.max(1, maxTime - minTime)) * (CHART_WIDTH - PADDING.left - PADDING.right)
            return <text key={`${time}-${index}`} x={x} y={CHART_HEIGHT - 13} textAnchor={index === 0 ? 'start' : index === 2 ? 'end' : 'middle'} className="history-chart-axis">
              {new Date(time).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </text>
          })}
        </svg>
      </div>
      <div className="history-chart-legend">{SAFETY_CATEGORIES.map(category => <span className="history-legend-item" key={category.key}>
        <i style={{ backgroundColor: category.color }}/>
        {t(category.label)}
      </span>)}</div>
      <div className="history-chart-counts">{SAFETY_CATEGORIES.map(category => <div className="history-count-row" key={category.key}>
        <strong>{t(category.label)}</strong>
        <span>{t('REAL')}: {realCounts[category.key]}</span>
      </div>)}</div>
      {loading && <p className="history-chart-note">{t('Loading safety history…')}</p>}
    </div>
  </section>
}
