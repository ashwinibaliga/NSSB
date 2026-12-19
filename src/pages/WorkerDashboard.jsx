import { Activity, HeartPulse, MapPin, MapPinned, ShieldAlert, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SensorValue from '../components/SensorValue'
import { ConnectionBadge, StatusBadge } from '../components/StatusBadge'
import VoiceButton from '../components/VoiceButton'
import { db } from '../firebase/config'
import { getOrFetchLocationDetails } from '../services/geocoding'
import { playEmergencyTone } from '../services/emergencySound'
import { playEmergencyAnnouncement, sarvamLanguageCode } from '../services/sarvamEmergencySpeech'

const bandEmergencyTypes = band => [
  ...(band?.sos ? ['sos'] : []),
  ...(band?.fall ? ['fall'] : []),
  ...(band?.noMovement === true || band?.no_movement === true || band?.noMovementAlert === true || band?.noMovementEmergency === true ? ['no_movement'] : []),
]

function safetyState(band, t) {
  if (!band) return { label: t('Awaiting band data'), tone: 'neutral' }
  if (band.sos || band.fall || band.noMovement === true || band.no_movement === true || band.noMovementAlert === true || band.noMovementEmergency === true || band.hrAlert) return { label: band.sos ? t('SOS alert') : band.fall ? t('Fall detected') : band.noMovement === true || band.no_movement === true || band.noMovementAlert === true || band.noMovementEmergency === true ? t('No movement for 30 seconds') : t('Heart rate alert'), tone: 'danger' }
  if (band.fingerDetected === false) return { label: t('Band not worn'), tone: 'warning' }
  return { label: t('No active alerts'), tone: 'safe' }
}

export default function WorkerDashboard({ profile, band, firebaseReady, bandError, bandTime }) {
  const { t, i18n } = useTranslation()
  const [placeDetails, setPlaceDetails] = useState(null), [placeLoading, setPlaceLoading] = useState(false)
  const priorEmergencyTypes = useRef(new Set()), emergencySequence = useRef({})
  const status = safetyState(band, t), name = profile?.name || profile?.email || t('Worker')
  const emergencyText = band?.sos ? t('An emergency SOS signal has been received.') : band?.fall ? t('A fall event has been received from the band.') : bandEmergencyTypes(band).includes('no_movement') ? t('No movement for 30 seconds') : band?.hrAlert ? t('A heart rate alert has been received from the band.') : ''
  const alertText = [emergencyText || t('Safety status is {{status}}.', { status: status.label }), band?.heartRate != null && t('Heart rate is {{value}} beats per minute.', { value: band.heartRate }), band?.motionG != null && t('Motion reading is {{value}} g.', { value: band.motionG })].filter(Boolean).join(' ')
  const dateLocale = i18n.resolvedLanguage === 'te' ? 'te-IN' : i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN'
  const spokenTime = bandTime ? bandTime.toLocaleTimeString(dateLocale) : t('No reading yet')
  const hasCoordinates = band?.latitude != null && band?.longitude != null && Number.isFinite(Number(band.latitude)) && Number.isFinite(Number(band.longitude))
  const coordinates = hasCoordinates ? `${band.latitude}, ${band.longitude}` : null

  useEffect(() => {
    let current = true
    if (!hasCoordinates || !db) {
      setPlaceDetails(null)
      setPlaceLoading(false)
      return () => { current = false }
    }
    setPlaceDetails({ city: band?.city || null, region: band?.region || band?.district || null, state: band?.state || null })
    setPlaceLoading(true)
    getOrFetchLocationDetails(db, 'safety-band', band)
      .then(details => { if (current && details) setPlaceDetails(details) })
      .catch(error => { if (current) console.warn('Could not reverse-geocode the worker band coordinates:', error) })
      .finally(() => { if (current) setPlaceLoading(false) })
    return () => { current = false }
  }, [band?.latitude, band?.longitude, band?.city, band?.region, band?.district, band?.state, hasCoordinates])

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
    <div className="page-heading"><div><p className="eyebrow">{t('WORKER OVERVIEW')}</p><h1>{t('Your safety status')}</h1><p className="muted">{t('Live band readings and shift information.')}</p></div><div className="heading-status"><ConnectionBadge connected={firebaseReady && !!band && !bandError}/><StatusBadge tone={status.tone}>{status.label}</StatusBadge><VoiceButton text={alertText}/></div></div>
    {!firebaseReady && <div className="notice warning-notice" role="status"><ShieldAlert/><div><strong>{t('Firebase not connected')}</strong><p>{t('Add the Firebase environment values to enable live band data.')}</p></div></div>}
    {bandError && <div className="notice error-box" role="alert"><ShieldAlert/><div><strong>{t('Could not read band data')}</strong><p>{bandError}</p></div></div>}
    <section className="worker-profile card"><div className="avatar"><UserRound/></div><div className="profile-copy"><span className="muted small">{t('WORKER PROFILE')}</span><h2>{name}</h2><p>{profile?.email || t('Email unavailable')}</p></div><div className="profile-details"><span className="muted small">{t('WORKER ID')}</span><strong>{profile?.workerId || '—'}</strong></div><div className="profile-shift"><span className="muted small">{t('APPROVAL STATUS')}</span><StatusBadge tone="safe">{t(profile?.approvalStatus || (profile?.approved ? 'approved' : 'pending'))}</StatusBadge></div><div className="profile-shift"><span className="muted small">{t('SHIFT STATUS')}</span><StatusBadge tone={profile?.shiftActive ? 'safe' : 'neutral'}>{t(profile?.shiftActive ? 'On shift' : 'Off shift')}</StatusBadge></div></section>
    <div className="section-title"><div><h2>{t('Band readings')}</h2><p className="muted">{t('Values are read directly from the connected band feed.')}</p></div><span className="updated">{t('Last updated:')} {spokenTime}</span></div>
    <div className="sensor-grid"><SensorValue label={t('Heart rate')} value={band?.heartRate} unit="bpm" icon={HeartPulse} note={t(band?.fingerDetected === false ? 'No finger detected' : 'Current reading')}/><SensorValue label={t('Motion')} value={band?.motionG} unit="g" icon={Activity} note={t('Accelerometer reading')}/><SensorValue label={t('Band worn')} value={band?.fingerDetected == null ? null : band.fingerDetected ? t('Detected') : t('Not detected')} icon={Activity} note={t('Finger sensor')}/><SensorValue label={t('Latitude & Longitude')} value={coordinates} icon={MapPin} note={coordinates ? t('GPS coordinates from connected band') : t('Location unavailable')}/><article className="card sensor-card location-details-card"><div className="sensor-top"><span>{t('Location')}</span><span className="sensor-icon"><MapPinned size={18}/></span></div><div className="location-detail-values"><div><span>{t('City')}:</span> {placeDetails?.city || t(hasCoordinates && placeLoading ? 'Loading location…' : 'Unavailable')}</div><div><span>{t('Region / District')}:</span> {placeDetails?.region || t(hasCoordinates && placeLoading ? 'Loading location…' : 'Unavailable')}</div><div><span>{t('State')}:</span> {placeDetails?.state || t(hasCoordinates && placeLoading ? 'Loading location…' : 'Unavailable')}</div></div><div className="muted small">{placeLoading ? t('Looking up location from GPS…') : hasCoordinates ? t('Based on latest band coordinates') : t('Location unavailable')}</div></article></div>
    <section className="card safety-panel" aria-live="polite"><div className="safety-icon"><ShieldAlert/></div><div><span className="muted small">{t('CURRENT SAFETY STATUS')}</span><h2><StatusBadge tone={status.tone}>{status.label}</StatusBadge></h2><p className="muted">{t(band?.sos ? 'An emergency SOS signal has been received.' : band?.fall ? 'A fall event has been received from the band.' : band?.hrAlert ? 'A heart rate alert has been received from the band.' : band ? 'Status is based on the latest available band data.' : 'Safety status will appear here when band data is available.')}</p><VoiceButton text={alertText}/></div></section>
  </>
}
