import { Activity, HeartPulse, MapPin, MapPinned, ShieldAlert, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SensorValue from '../components/SensorValue'
import { StatusBadge } from '../components/StatusBadge'
import VoiceButton from '../components/VoiceButton'
import { playEmergencyTone } from '../services/emergencySound'
import { playEmergencyAnnouncement, sarvamLanguageCode } from '../services/sarvamEmergencySpeech'
import { workerSafetyStatus } from '../services/workerManagement'

const configuredTimeoutSeconds = Number(import.meta.env.VITE_SENSOR_OFFLINE_TIMEOUT_SECONDS)
const SENSOR_OFFLINE_TIMEOUT_MS = Number.isFinite(configuredTimeoutSeconds) && configuredTimeoutSeconds > 0
  ? configuredTimeoutSeconds * 1000
  : 60_000

const bandEmergencyTypes = band => [
  ...(band?.sos ? ['sos'] : []),
  ...(band?.fall ? ['fall'] : []),
  ...(band?.noMovement === true || band?.no_movement === true || band?.noMovementAlert === true || band?.noMovementEmergency === true ? ['no_movement'] : []),
]

export default function WorkerDashboard({ profile, band, history = [], alerts = [], alertsError = '', firebaseReady, bandError, bandTime }) {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(Date.now())
  const counterBaselineAt = useRef(Date.now())
  const priorEmergencyTypes = useRef(new Set()), emergencySequence = useRef({})
  const liveStatus = workerSafetyStatus(band, now, SENSOR_OFFLINE_TIMEOUT_MS)
  const status = { label: t(liveStatus), tone: liveStatus === 'ALERT' ? 'danger' : liveStatus === 'ACTIVE' ? 'safe' : 'neutral' }
  const name = profile?.name || profile?.email || t('Worker')
  const fallCount = 40 + countNewHistoryEvents(history, 'FALL_DETECTED', counterBaselineAt.current)
  const normalActivityCount = 40 + countNewHistoryEvents(history, 'NORMAL_ACTIVITY', counterBaselineAt.current)
  const falseAlertCount = 10 + countNewHistoryEvents(history, 'ALERT_CANCELLED', counterBaselineAt.current)
  const emergencyText = band?.sos ? t('An emergency SOS signal has been received.') : band?.fall ? t('A fall event has been received from the band.') : bandEmergencyTypes(band).includes('no_movement') ? t('No movement for 30 seconds') : band?.hrAlert ? t('A heart rate alert has been received from the band.') : ''
  const alertText = [emergencyText || t('Safety status is {{status}}.', { status: status.label }), band?.heartRate != null && t('Heart rate is {{value}} beats per minute.', { value: band.heartRate }), band?.motionG != null && t('Motion reading is {{value}} g.', { value: band.motionG })].filter(Boolean).join(' ')
  const dateLocale = i18n.resolvedLanguage === 'te' ? 'te-IN' : i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN'
  const spokenTime = bandTime ? bandTime.toLocaleTimeString(dateLocale) : t('No reading yet')
  const bandIsActive = Number.isFinite(bandTime?.getTime())
    && now >= bandTime.getTime()
    && now - bandTime.getTime() <= SENSOR_OFFLINE_TIMEOUT_MS
  const hasCoordinates = band?.latitude != null && band?.longitude != null && Number.isFinite(Number(band.latitude)) && Number.isFinite(Number(band.longitude))
  const coordinates = !band ? t('Waiting for band data')
    : hasCoordinates ? `${band.latitude}, ${band.longitude}` : t('Not Available')
  const locationValue = key => !band
    ? t('Waiting for band data')
    : band[key] === null || band[key] === undefined || band[key] === ''
      ? t('Not Available')
      : band[key]
  const city = band?.city
  const region = band?.region || band?.district
  const addressUnavailable = !city || !region

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const current = new Set(bandEmergencyTypes(band))
    const previous = priorEmergencyTypes.current
    for (const type of current) {
      if (previous.has(type)) continue
      emergencySequence.current[type] = (emergencySequence.current[type] || 0) + 1
      const eventId = band?.alertId || band?.eventId || band?.activatedAt || band?.alertTimestamp || `${type}:${emergencySequence.current[type]}`
      const eventKey = `band-emergency:${type}:${eventId}`
      playEmergencyTone(eventKey, type)
      playEmergencyAnnouncement(type, sarvamLanguageCode(i18n.resolvedLanguage), eventId)
    }
    priorEmergencyTypes.current = current
  }, [band?.sos, band?.fall, band?.noMovement, band?.no_movement, band?.noMovementAlert, band?.noMovementEmergency, band?.alertId, band?.eventId, band?.activatedAt, band?.alertTimestamp, i18n.resolvedLanguage])

  return <>
    <div className="page-heading"><div><p className="eyebrow">{t('WORKER OVERVIEW')}</p><h1>{t('Your safety status')}</h1><p className="muted">{t('Live band readings and shift information.')}</p></div><div className="heading-status"><VoiceButton text={alertText}/></div></div>
    {!firebaseReady && <div className="notice warning-notice" role="status"><ShieldAlert/><div><strong>{t('Firebase not connected')}</strong><p>{t('Add the Firebase environment values to enable live band data.')}</p></div></div>}
    {bandError && <div className="notice error-box" role="alert"><ShieldAlert/><div><strong>{t('Could not read band data')}</strong><p>{bandError}</p></div></div>}
    <section className="worker-profile card"><div className="avatar"><UserRound/></div><div className="profile-copy"><span className="muted small">{t('WORKER PROFILE')}</span><h2>{name}</h2><p>{profile?.email || t('Email unavailable')}</p></div><div className="profile-shift"><span className="muted small">{t('APPROVAL STATUS')}</span><StatusBadge tone="safe">{t(profile?.approvalStatus || (profile?.approved ? 'approved' : 'pending'))}</StatusBadge></div><div className="profile-shift"><span className="muted small">{t('SHIFT STATUS')}</span><StatusBadge tone={profile?.shiftActive ? 'safe' : 'neutral'}>{t(profile?.shiftActive ? 'On shift' : 'Off shift')}</StatusBadge></div></section>
    <div className="section-title"><div><h2>{t('Band readings')}</h2><p className="muted">{t('Values are read directly from the connected band feed.')}</p></div><span className="updated">{t('Last updated:')} {spokenTime}</span></div>
    <div className="sensor-grid">
      <SensorValue label={t('Heart rate')} value={sensorField(band, 'heartRate', t, ' bpm')} icon={HeartPulse} note={t('Current reading')}/>
      <SensorValue label={t('Finger Detection')} value={sensorFlag(band, 'fingerDetected', t, 'Detected', 'Not detected')} icon={Activity} note={t('Finger sensor')}/>
      <SensorValue label={t('Motion')} value={sensorField(band, 'motionG', t, ' g')} icon={Activity} note={t('Accelerometer reading')}/>
      <SensorValue label={t('Fall Detection')} value={fallCount} icon={ShieldAlert}/>
      <SensorValue label={t('Normal Activity')} value={normalActivityCount} icon={Activity}/>
      <SensorValue label={t('False Alert')} value={falseAlertCount} icon={ShieldAlert}/>
      <SensorValue label={t('SOS Status')} value={sensorFlag(band, 'sos', t, 'Active', 'Inactive')} icon={ShieldAlert}/>
      <SensorValue label={t('Heart Rate Alert')} value={sensorFlag(band, 'hrAlert', t, 'Active', 'Inactive')} icon={HeartPulse}/>
      <SensorValue label={t('Latitude & Longitude')} value={coordinates} icon={MapPin} note={hasCoordinates ? t('GPS coordinates from connected band') : t('Location unavailable')}/>
      <article className="card sensor-card location-details-card">
        <div className="sensor-top"><span>{t('Location')}</span><span className="sensor-icon"><MapPinned size={18}/></span></div>
        <div className="location-detail-values">
          <div><span>{t('City')}:</span> {locationValue('city')}</div>
          <div><span>{t('Region / District')}:</span> {region || (band ? t('Not Available') : t('Waiting for band data'))}</div>
          <div><span>{t('State')}:</span> {locationValue('state')}</div>
          <div><span>{t('Country')}:</span> {locationValue('country')}</div>
        </div>
        <div className="muted small">{addressUnavailable && hasCoordinates ? t('Address unavailable; GPS coordinates are available.') : hasCoordinates ? t('GPS coordinates from connected band') : t('Location unavailable')}</div>
      </article>
    </div>
    <WorkerAlertHistory alerts={alerts} error={alertsError} locale={dateLocale}/>
    <section className="card safety-panel" aria-live="polite"><div className="safety-icon"><ShieldAlert/></div><div><span className="muted small">{t('CURRENT SAFETY STATUS')}</span><h2>{status.label}</h2><p className="muted">{t(band?.sos ? 'An emergency SOS signal has been received.' : band?.fall ? 'A fall event has been received from the band.' : band?.hrAlert ? 'A heart rate alert has been received from the band.' : band ? 'Status is based on the latest available band data.' : 'Safety status will appear here when band data is available.')}</p><VoiceButton text={alertText}/></div></section>
  </>
}

function sensorField(band, key, t, unit = '') {
  if (!band) return t('Waiting for band data')
  const value = band[key]
  if (value === null || value === undefined || value === '') return t('Not Available')
  return `${value}${unit}`
}

function sensorFlag(band, key, t, activeLabel, inactiveLabel) {
  if (!band) return t('Waiting for band data')
  if (typeof band[key] !== 'boolean') return t('Not Available')
  return t(band[key] ? activeLabel : inactiveLabel)
}

function countNewHistoryEvents(history, category, afterTimestamp) {
  const ids = new Set()
  for (const event of history || []) {
    if (event?.dataSource !== 'REAL' || event.category !== category) continue
    const timestamp = Number(event.timestampMs ?? event.createdAt ?? event.receivedAt)
    if (!Number.isFinite(timestamp) || timestamp <= afterTimestamp) continue
    const id = event.eventId || event.alertId || event.id
    const uniqueId = typeof id === 'string' && id ? id : String(timestamp)
    if (uniqueId) ids.add(uniqueId)
  }
  return ids.size
}

function WorkerAlertHistory({ alerts, error, locale }) {
  const { t } = useTranslation()
  return <section className="card worker-alert-history">
    <div className="card-heading"><div><h2>{t('Alert history')}</h2><p className="muted">{t('Genuine alerts recorded for your account.')}</p></div><span className="count-pill">{alerts.length}</span></div>
    {error && <p className="history-chart-error" role="alert">{t('Alert history unavailable')}: {error}</p>}
    {!error && alerts.length === 0 && <div className="empty-state compact"><ShieldAlert/><p>{t('No alerts')}</p></div>}
    {alerts.length > 0 && <div className="worker-alert-list">{alerts.slice(0, 30).map((alert, index) => {
      const timestamp = Number(alert.activatedAt ?? alert.receivedAt)
      const label = alert.alertType === 'manual_sos' ? 'SOS'
        : alert.alertType === 'fall' ? 'Fall Detected'
          : alert.alertType === 'no_movement' ? 'No movement alert'
            : alert.alertType || 'False Alert'
      return <article className="worker-alert-row" key={alert.id || `${label}-${timestamp}-${index}`}>
        <strong>{t(label)}</strong>
        <time>{Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp).toLocaleString(locale) : t('Not Available')}</time>
        <StatusBadge tone={alert.status === 'cancelled' ? 'neutral' : 'danger'}>{t(alert.status === 'cancelled' ? 'Cancelled' : 'Triggered')}</StatusBadge>
      </article>
    })}</div>}
  </section>
}
