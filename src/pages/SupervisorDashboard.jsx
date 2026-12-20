import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Copy, MapPin, Radio, RefreshCw, Search, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ConnectionBadge, StatusBadge } from '../components/StatusBadge'
import { watchSupervisorJoiningCode, watchSupervisorWorkers } from '../services/database'
import { db } from '../firebase/config'
import { regenerateSupervisorJoiningCode } from '../services/auth'
import { buildSupervisorRoster } from '../services/supervisorRoster'
import { workerSafetyStatus } from '../services/workerManagement'

const StockSafetyHistoryChart = lazy(() => import('../components/StockSafetyHistoryChart'))

const configuredTimeoutSeconds = Number(import.meta.env.VITE_SENSOR_OFFLINE_TIMEOUT_SECONDS)
const SENSOR_OFFLINE_TIMEOUT_MS = Number.isFinite(configuredTimeoutSeconds) && configuredTimeoutSeconds > 0
  ? configuredTimeoutSeconds * 1000
  : 60_000

const alertLabel = type => ({
  SOS: 'SOS',
  sos: 'SOS',
  manual_sos: 'SOS',
  FALL: 'Fall Detected',
  fall: 'Fall Detected',
  HIGH_HEART_RATE: 'High heart rate',
  high_heart_rate: 'High heart rate',
  hr_alert: 'High heart rate',
  NO_MOVEMENT: 'No movement alert',
  no_movement: 'No movement alert',
}[type] || type || 'Alert')

function alertTimestamp(alert) {
  const timestamp = Number(alert?.createdAt ?? alert?.timestampMs ?? alert?.activatedAt ?? alert?.receivedAt)
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null
}

function realAlertsFor(worker) {
  const alertRecords = Object.values(worker.alerts || {})
    .filter(alert => alert?.dataSource === 'REAL')
    .map(alert => ({ ...alert, type: alert.type || alert.alertType, createdAt: alertTimestamp(alert) }))
  const sensor = worker.latest
  const sensorTimestamp = alertTimestamp(sensor)
  const sensorRecords = sensor?.dataSource === 'REAL' && sensorTimestamp
    ? [
      ...(sensor.sos ? ['SOS'] : []),
      ...(sensor.fall ? ['FALL'] : []),
      ...(sensor.hrAlert ? ['HIGH_HEART_RATE'] : []),
      ...(sensor.noMovement === true || sensor.no_movement === true || sensor.noMovementAlert === true || sensor.noMovementEmergency === true ? ['NO_MOVEMENT'] : []),
    ].map(type => ({
      id: `sensor-${type}-${sensorTimestamp}`,
      type,
      status: 'confirmed',
      dataSource: 'REAL',
      createdAt: sensorTimestamp,
      latitude: sensor.latitude,
      longitude: sensor.longitude,
    }))
    : []
  const fallRecords = (worker.history || [])
    .filter(event => event?.dataSource === 'REAL' && event.category === 'FALL_DETECTED')
    .map(event => ({
      id: event.id,
      type: 'FALL',
      status: 'confirmed',
      dataSource: 'REAL',
      createdAt: alertTimestamp(event),
      latitude: event.latitude,
      longitude: event.longitude,
    }))
  const alertsById = new Map()
  for (const alert of [...alertRecords, ...sensorRecords, ...fallRecords]) {
    const key = alert.id || `${alert.type}:${alert.createdAt}`
    const previous = alertsById.get(key)
    if (previous) {
      if ((alert.createdAt || 0) > (previous.createdAt || 0)) alertsById.set(key, alert)
      continue
    }
    const duplicate = [...alertsById.values()].some(existing => (
      alert.createdAt && existing.createdAt === alert.createdAt
      && alertLabel(existing.type) === alertLabel(alert.type)
    ))
    if (!duplicate) alertsById.set(key, alert)
  }
  return [...alertsById.values()].sort((left, right) => (right.createdAt || 0) - (left.createdAt || 0))
}

function getWorkerStatus(worker, now) {
  const state = workerSafetyStatus(worker.latest, now, SENSOR_OFFLINE_TIMEOUT_MS)
  return { active: state !== 'INACTIVE', safety: state }
}

function workerCardStatus(worker, now) {
  const status = getWorkerStatus(worker, now)
  return status.safety.toLowerCase()
}

function dateLabel(value, locale, missing) {
  if (!Number.isFinite(value) || value <= 0) return missing
  return new Date(value).toLocaleString(locale)
}

function workerLocation(sensor, t) {
  if (!sensor) return t('Waiting for band data')
  if (sensor?.address) return sensor.address
  const latitude = Number(sensor?.latitude)
  const longitude = Number(sensor?.longitude)
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) return `${latitude}, ${longitude}`
  return t('Not Available')
}

function sensorField(sensor, key, t, unit = '') {
  if (!sensor) return t('Waiting for band data')
  const value = sensor[key]
  if (value === null || value === undefined || value === '') return t('Not Available')
  return `${value}${unit}`
}

function sensorFlag(sensor, key, t, activeLabel, inactiveLabel) {
  if (!sensor) return t('Waiting for band data')
  if (typeof sensor[key] !== 'boolean') return t('Not Available')
  return t(sensor[key] ? activeLabel : inactiveLabel)
}

export default function SupervisorDashboard({ supervisorUid, supervisorEmail = '', workerUid }) {
  const { t, i18n } = useTranslation()
  const [workers, setWorkers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const [joiningCode, setJoiningCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const [codeMessage, setCodeMessage] = useState('')
  const [regenerating, setRegenerating] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const locale = i18n.resolvedLanguage === 'te' ? 'te-IN' : i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN'

  useEffect(() => {
    if (!supervisorUid || !db) {
      setWorkers([])
      setError(t('Supervisor data is unavailable.'))
      setLoading(false)
      return undefined
    }
    setWorkers([])
    setError('')
    setLoading(true)
    return watchSupervisorWorkers(supervisorUid, values => {
      setWorkers(values)
      setError('')
      setLoading(false)
    }, watchError => {
      setError(watchError.message || t('Could not load assigned workers.'))
      setLoading(false)
    })
  }, [supervisorUid, t])

  useEffect(() => {
    if (!supervisorUid || !db) return undefined
    return watchSupervisorJoiningCode(supervisorUid, code => {
      setJoiningCode(code)
      setCodeError('')
    }, watchError => setCodeError(watchError.message || t('Could not load Supervisor code.')))
  }, [supervisorUid, t])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [])

  const visibleWorkers = useMemo(() => buildSupervisorRoster(workers, supervisorEmail).sort((a, b) => (
    String(a.profile?.name || '').localeCompare(String(b.profile?.name || ''))
  )), [workers, supervisorEmail])
  const selectedWorker = workerUid ? visibleWorkers.find(worker => worker.uid === workerUid) : null
  const profilesLoading = workers.some(worker => !worker.profileLoaded)
  const registeredWorkers = visibleWorkers.filter(worker => worker.profileSource !== 'LOCAL_PROFILE')
  const assignedCount = registeredWorkers.length
  const filteredWorkers = useMemo(() => visibleWorkers.filter(worker => {
    const query = searchTerm.trim().toLowerCase()
    const matchesQuery = !query
      || worker.profile.name?.toLowerCase().includes(query)
      || worker.profile.workerId?.toLowerCase().includes(query)
    return matchesQuery && (statusFilter === 'all' || workerCardStatus(worker, now) === statusFilter)
  }), [visibleWorkers, searchTerm, statusFilter, now])

  if (workerUid) {
    if (loading || (selectedWorker && !selectedWorker.profileLoaded)) return <div className="loading"><span className="spinner"/><span>{t('Loading worker details…')}</span></div>
    if (error && selectedWorker?.profileSource !== 'LOCAL_PROFILE') return <SupervisorError error={error}/>
    if (!selectedWorker || selectedWorker.profile.role !== 'worker') return <section className="page-state"><Users/><h2>{t('Worker is not assigned to this supervisor.')}</h2><Link className="button secondary" to="/supervisor">{t('Back to workers')}</Link></section>
    return <WorkerDetails worker={selectedWorker} now={now} locale={locale}/>
  }

  const activeCount = registeredWorkers.filter(worker => getWorkerStatus(worker, now).active).length
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(joiningCode)
      setCodeMessage(t('Supervisor code copied.'))
      setCodeError('')
    } catch (copyError) {
      setCodeError(copyError.message || t('Could not copy Supervisor code.'))
      setCodeMessage('')
    }
  }
  async function regenerateCode() {
    setRegenerating(true)
    setCodeError('')
    setCodeMessage('')
    try {
      const code = await regenerateSupervisorJoiningCode()
      setJoiningCode(code)
      setCodeMessage(t('Supervisor code regenerated.'))
    } catch (regenerateError) {
      setCodeError(regenerateError.message || t('Could not regenerate Supervisor code.'))
    } finally {
      setRegenerating(false)
    }
  }
  return <>
    <div className="page-heading">
      <div><p className="eyebrow">{t('SUPERVISOR')}</p><h1>{t('Workers')}</h1><p className="muted">{t('Worker profiles and live safety status.')}</p></div>
      <ConnectionBadge connected={!error && !loading && !profilesLoading}/>
    </div>
    {error && <SupervisorError error={error}/>}
    <section className="card supervisor-code-card">
      <div className="supervisor-code-copy">
        <p className="eyebrow">{t('SUPERVISOR JOINING CODE')}</p>
        <h2>{t('My Supervisor Code')}</h2>
        <p className="muted">{t('Share this code with your workers. They can enter it during registration to join your supervisor dashboard.')}</p>
        <div className="supervisor-code-value" aria-live="polite">{joiningCode || t('Loading code…')}</div>
        {codeMessage && <p className="success-text" role="status">{codeMessage}</p>}
        {codeError && <p className="code-error" role="alert">{codeError}</p>}
      </div>
      <div className="supervisor-code-actions">
        <span className="supervisor-worker-total"><Users size={16}/><strong>{assignedCount}</strong>{t('Total Workers Joined')}</span>
        <div className="supervisor-code-buttons">
          <button type="button" className="button secondary" onClick={copyCode} disabled={!joiningCode}><Copy size={15}/>{t('Copy Code')}</button>
          <button type="button" className="button secondary" onClick={regenerateCode} disabled={regenerating}><RefreshCw size={15}/>{t(regenerating ? 'Regenerating…' : 'Regenerate Code')}</button>
        </div>
      </div>
    </section>
    <section className="card supervisor-worker-list">
      <div className="card-heading"><div><h2>{t('Worker roster')}</h2><p className="muted">{t('{{active}} active of {{total}} workers shown.', { active: activeCount, total: visibleWorkers.length })}</p></div><span className="count-pill">{visibleWorkers.length}</span></div>
      <div className="supervisor-roster-tools">
        <label className="supervisor-worker-search">
          <Search size={16}/>
          <input
            type="search"
            value={searchTerm}
            onChange={event => setSearchTerm(event.target.value)}
            placeholder={t('Search workers')}
            aria-label={t('Search workers')}
          />
        </label>
        <div className="supervisor-status-filters" role="group" aria-label={t('Filter workers by status')}>
          {[
            ['all', 'All'],
            ['active', 'Active'],
            ['inactive', 'Inactive'],
            ['alert', 'Alert'],
          ].map(([value, label]) => <button
            type="button"
            key={value}
            className={statusFilter === value ? 'is-selected' : ''}
            aria-pressed={statusFilter === value}
            onClick={() => setStatusFilter(value)}
          >{t(label)}</button>)}
        </div>
      </div>
      {loading || profilesLoading ? <div className="empty-state"><span className="spinner"/><p>{t('Loading assigned workers…')}</p></div>
        : filteredWorkers.length ? <div className="supervisor-worker-cards">{filteredWorkers.map(worker => {
          const status = workerCardStatus(worker, now)
          const latestAlert = realAlertsFor(worker)[0]
          const sensorTime = Number(worker.latest?.receivedAt)
          const heartRate = worker.latest?.heartRate == null ? t('Not Available') : `${worker.latest.heartRate} bpm`
          const statusLabel = status === 'alert' ? 'ALERT' : status === 'active' ? 'ACTIVE' : 'INACTIVE'
          return <Link className="supervisor-worker-card" key={worker.uid} to={`/supervisor/workers/${encodeURIComponent(worker.uid)}`}>
            <div className="supervisor-worker-card-top">
              <div><strong>{worker.profile.name || t('Unnamed worker')}</strong></div>
              <span className={`worker-card-status ${status}`}><i/>{t(statusLabel)}</span>
            </div>
            <div className="supervisor-worker-card-data">
              <div><span>{t('Last Sensor Update')}</span><strong>{dateLabel(sensorTime, locale, t('Not Available'))}</strong></div>
              <div><span>{t('Last Detected Alert')}</span><strong>{latestAlert ? `${t(alertLabel(latestAlert.type))} · ${dateLabel(latestAlert.createdAt, locale, t('Not Available'))}` : t('No alerts')}</strong></div>
              <div><span>{t('Heart rate')}</span><strong>{heartRate}</strong></div>
            </div>
          </Link>
        })}</div>
        : <div className="empty-state"><Users/><strong>{t('No workers match these filters.')}</strong></div>}
    </section>
  </>
}

function WorkerDetails({ worker, now, locale }) {
  const { t } = useTranslation()
  const sensor = worker.latest
  const state = getWorkerStatus(worker, now)
  const alerts = realAlertsFor(worker)
  const latestAlert = alerts[0]
  const history = (worker.history || [])
    .filter(event => event?.dataSource === 'REAL')
    .sort((a, b) => (Number(b.timestampMs) || 0) - (Number(a.timestampMs) || 0))
  const heartRate = sensorField(sensor, 'heartRate', t, ' bpm')
  const motion = sensorField(sensor, 'motionG', t, ' g')
  const location = workerLocation(sensor, t)
  const hasCoordinates = sensor?.latitude != null && sensor?.longitude != null
    && Number.isFinite(Number(sensor.latitude)) && Number.isFinite(Number(sensor.longitude))
  const coordinates = !sensor ? t('Waiting for band data')
    : hasCoordinates ? `${sensor.latitude}, ${sensor.longitude}` : t('Not Available')
  const sensorTime = Number(sensor?.receivedAt)

  return <>
    <div className="page-heading">
      <div><p className="eyebrow">{t('WORKER DETAILS')}</p><h1>{worker.profile.name || t('Unnamed worker')}</h1></div>
      <Link to="/supervisor" className="button secondary supervisor-back"><ArrowLeft size={16}/>{t('Back to workers')}</Link>
    </div>
    <Suspense fallback={<div className="stock-chart-loading" role="status">{t('Loading chart…')}</div>}>
        <StockSafetyHistoryChart
          workerId={worker.profile.workerId}
          workerUid={worker.uid}
          events={worker.history || []}
          locale={locale}
          persistBaseline={worker.profileSource !== 'LOCAL_PROFILE' && worker.profileSource !== 'DIRECTORY_PROFILE'}
        />
    </Suspense>
    <section className="card supervisor-worker-summary">
      <div className="supervisor-detail-status"><span className={`connection-state ${state.active ? 'is-active' : 'is-inactive'}`}><i/>{t(state.active ? 'ACTIVE' : 'INACTIVE')}</span><StatusBadge tone={state.safety === 'ALERT' ? 'danger' : state.active ? 'safe' : 'neutral'}>{t(state.safety)}</StatusBadge></div>
      <div className="supervisor-reading-grid">
        <Reading label={t('Heart rate')} value={heartRate}/>
        <Reading label={t('Finger Detection')} value={sensorFlag(sensor, 'fingerDetected', t, 'Detected', 'Not detected')}/>
        <Reading label={t('Motion')} value={motion}/>
        <Reading label={t('Fall Detection')} value={sensorFlag(sensor, 'fall', t, 'Detected', 'Not detected')}/>
        <Reading label={t('SOS Status')} value={sensorFlag(sensor, 'sos', t, 'Active', 'Inactive')}/>
        <Reading label={t('Heart Rate Alert')} value={sensorFlag(sensor, 'hrAlert', t, 'Active', 'Inactive')}/>
        <Reading label={t('Latitude & Longitude')} value={coordinates}/>
        <Reading label={t('Altitude')} value={sensorField(sensor, 'altitude', t, ' m')}/>
        <Reading label={t('City')} value={sensorField(sensor, 'city', t)}/>
        <Reading label={t('Region')} value={sensorField(sensor, 'region', t)}/>
        <Reading label={t('Country')} value={sensorField(sensor, 'country', t)}/>
        <Reading label={t('Last Sensor Update')} value={dateLabel(sensorTime, locale, t('Not Available'))}/>
        <Reading label={t('Last Alert Triggered')} value={latestAlert ? `${t(alertLabel(latestAlert.type))} · ${dateLabel(latestAlert.createdAt, locale, t('Not Available'))}` : t('No alerts')}/>
        <Reading label={t('Location')} value={location} icon={<MapPin size={14}/>}/>
      </div>
    </section>
    <section className="card supervisor-history-list">
      <div className="card-heading"><div><h2>{t('Safety history')}</h2><p className="muted">{t('Real events from this worker only.')}</p></div><span className="count-pill">{history.length}</span></div>
      {history.length ? <div className="supervisor-history-items">{history.slice(0, 100).map((event, index) => <article className="supervisor-history-item" key={event.id || `${event.timestampMs}-${index}`}>
        <div><strong>{t(event.category === 'FALL_DETECTED' ? 'Fall Detected' : event.category === 'NORMAL_ACTIVITY' ? 'Normal Activity' : event.category === 'ALERT_CANCELLED' ? 'Alerts Cancelled' : 'Safety event')}</strong><span>{t('REAL')}</span></div>
        <time>{dateLabel(Number(event.timestampMs), locale, t('Not Available'))}</time>
        <small>{workerLocation(event, t)}</small>
      </article>)}</div> : <div className="empty-state compact"><Radio/><p>{t('No REAL safety history recorded yet.')}</p></div>}
    </section>
    <section className="card supervisor-history-list">
      <div className="card-heading"><div><h2>{t('Genuine alert history')}</h2><p className="muted">{t('Only alerts recorded for this worker are shown.')}</p></div><span className="count-pill">{alerts.length}</span></div>
      {alerts.length ? <div className="supervisor-history-items">{alerts.slice(0, 100).map((alert, index) => <article className="supervisor-history-item" key={alert.id || `${alert.type}-${index}`}>
        <div><strong>{t(alertLabel(alert.type))}</strong><span>{t('REAL')}</span></div>
        <time>{dateLabel(alert.createdAt, locale, t('Not Available'))}</time>
        <small>{t(alert.status === 'cancelled' ? 'Cancelled' : 'Triggered')} · {workerLocation(alert, t)}</small>
      </article>)}</div> : <div className="empty-state compact"><Radio/><p>{t('No alerts')}</p></div>}
    </section>
  </>
}

function Reading({ label, value, icon = null }) {
  return <div className="supervisor-reading"><span>{icon}{label}</span><strong>{value}</strong></div>
}

function SupervisorError({ error }) {
  const { t } = useTranslation()
  return <div className="notice error-box" role="alert"><Radio/><div><strong>{t('Supervisor data unavailable')}</strong><p>{error}</p></div></div>
}
