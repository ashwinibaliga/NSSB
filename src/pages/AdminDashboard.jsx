import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, Check, Clock3, Radio, ShieldCheck, Users, UserCheck, UserRound, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ConnectionBadge, StatusBadge } from '../components/StatusBadge'
import VoiceButton from '../components/VoiceButton'
import { db } from '../firebase/config'
import { getOrFetchAddress } from '../services/geocoding'
import { toEpochMilliseconds } from '../services/alertTiming'

const statusOf = worker => worker.approvalStatus || (worker.approved ? 'approved' : 'pending')
const alertCoordinates = alert => {
  const candidates = [
    [alert?.latitude, alert?.longitude],
    [alert?.location?.latitude, alert?.location?.longitude],
    [alert?.gps?.latitude ?? alert?.gps?.lat, alert?.gps?.longitude ?? alert?.gps?.lon],
    [alert?.coordinates?.latitude ?? alert?.coordinates?.lat, alert?.coordinates?.longitude ?? alert?.coordinates?.lon],
  ]
  for (const [latitude, longitude] of candidates) {
    if (latitude == null || longitude == null || latitude === '' || longitude === '') continue
    const lat = Number(latitude), lon = Number(longitude)
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { latitude: lat, longitude: lon }
  }
  return null
}
const workerSafety = band => band?.sos ? ['SOS alert', 'danger'] : band?.fall ? ['Fall detected', 'danger'] : band?.hrAlert ? ['Heart rate alert', 'danger'] : band?.fingerDetected === false ? ['Band not worn', 'warning'] : band ? ['Safe', 'safe'] : ['No band data', 'neutral']
const dateLabel = (value, locale) => value == null || Number.isNaN(new Date(value).getTime()) ? '—' : new Date(value).toLocaleString(locale)

export default function AdminDashboard({ users, usersError, band, firebaseReady, bandError, emergencyAlerts = [], emergencyAlertsError = '', serverTimeOffset = 0, onDemoAlert, onApproval, onShift }) {
  const { t, i18n } = useTranslation()
  const [busy, setBusy] = useState(''), [actionError, setActionError] = useState('')
  const [locationAddress, setLocationAddress] = useState('')
  const [demoWorkerUid, setDemoWorkerUid] = useState('')
  const [demoBusy, setDemoBusy] = useState(false)
  const [demoMessage, setDemoMessage] = useState('')
  const [alertAddresses, setAlertAddresses] = useState({})
  const workers = useMemo(() => Object.entries(users || {}).filter(([, user]) => user.role === 'worker'), [users])
  const pending = workers.filter(([, worker]) => statusOf(worker) === 'pending' && worker.requestedRole !== 'admin')
  const adminRequests = Object.entries(users || {}).filter(([, user]) => user.requestedRole === 'admin' && statusOf(user) === 'pending')
  const approved = workers.filter(([, worker]) => statusOf(worker) === 'approved')
  const rejected = workers.filter(([, worker]) => statusOf(worker) === 'rejected')
  const noMovement = band?.noMovement === true || band?.no_movement === true || band?.noMovementAlert === true || band?.noMovementEmergency === true
  const connected = !!(firebaseReady && band && !bandError), emergency = !!(band?.sos || band?.fall || noMovement || band?.hrAlert)
  const emergencyText = band?.sos ? t('Emergency SOS received') : band?.fall ? t('Fall detected') : noMovement ? t('No movement for 30 seconds') : t('Heart rate alert')
  const latitude = band?.latitude, longitude = band?.longitude
  const hasCoordinates = latitude != null && longitude != null && Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))
  const locationText = locationAddress || (hasCoordinates ? `${latitude}, ${longitude}` : t('Location unavailable'))
  const dateLocale = i18n.resolvedLanguage === 'te' ? 'te-IN' : i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN'

  useEffect(() => {
    let current = true
    if (!hasCoordinates || !db) {
      setLocationAddress('')
      return () => { current = false }
    }
    setLocationAddress(`${latitude}, ${longitude}`)
    getOrFetchAddress(db, 'safety-band', band)
      .then(address => { if (current && address) setLocationAddress(address) })
      .catch(error => { console.warn('Could not resolve the ESP32 location:', error) })
    return () => { current = false }
  }, [latitude, longitude, band?.address, hasCoordinates])

  useEffect(() => {
    let current = true
    emergencyAlerts.forEach(alert => {
      const coordinates = alertCoordinates(alert)
      if (alert.address || !coordinates || !db) return
      getOrFetchAddress(db, alert.id, { ...alert, ...coordinates }).then(address => {
        if (current && address) setAlertAddresses(existing => ({ ...existing, [alert.id]: address }))
      }).catch(error => console.warn('Could not resolve the emergency alert location:', error))
    })
    return () => { current = false }
  }, [emergencyAlerts.map(alert => `${alert.id}:${alert.address || ''}:${JSON.stringify(alertCoordinates(alert))}`).join('|')])

  async function sendDemoAlert(alertType) {
    const selectedWorker = approved.find(([uid]) => uid === demoWorkerUid) || approved[0]
    if (!selectedWorker || !onDemoAlert) return
    const [workerUid, worker] = selectedWorker
    setDemoBusy(true); setDemoMessage('')
    try {
      await onDemoAlert({
        workerUid, workerName: worker.name || worker.email || 'Worker', workerId: worker.workerId || null,
        workerEmail: worker.email || null, alertType, activatedAt: Date.now() + serverTimeOffset,
        latitude: band?.latitude ?? null, longitude: band?.longitude ?? null, address: band?.address || null,
        deliveryStatus: 'sent', status: 'confirmed',
      })
      setDemoMessage(t('Test alert submitted. Waiting for the live dashboard receipt.'))
    } catch (error) {
      setDemoMessage(`${t('Test alert could not be sent')}: ${error.message || t('Check Firebase database permissions.')}`)
    } finally { setDemoBusy(false) }
  }

  async function setApproval(uid, status) { setBusy(uid); setActionError(''); try { await onApproval(uid, status) } catch (error) { setActionError(error.message || t('Could not save this approval. Check Realtime Database rules.')) } finally { setBusy('') } }
  async function shift(uid, active) { setBusy(uid); setActionError(''); try { await onShift(uid, !active) } catch (error) { setActionError(error.message || t('Could not update the shift.')) } finally { setBusy('') } }

  return <>
    <div className="page-heading"><div><p className="eyebrow">{t('ADMINISTRATION')}</p><h1>{t('Safety overview')}</h1><p className="muted">{t('Worker access and live band monitoring.')}</p></div><ConnectionBadge connected={connected}/></div>
    {!firebaseReady && <Notice icon={Radio} title={t('Firebase not connected')} text={t('Add your Firebase environment values to connect worker accounts and band data.')}/>} {bandError && <Notice icon={AlertTriangle} title={t('Band feed unavailable')} text={bandError}/>} {usersError && <Notice icon={Users} title={t('Worker accounts unavailable')} text={usersError}/>} {actionError && <Notice icon={AlertTriangle} title={t('Could not save the change')} text={actionError}/>} 
    {emergency && <div className="notice error-box emergency-voice-notice" role="alert"><AlertTriangle/><div><strong>{emergencyText}</strong><p>{t('Latest band feed')}</p><p>{t('Location')}: {locationText}</p></div><VoiceButton text={emergencyText}/></div>}
    {emergencyAlertsError && <Notice icon={AlertTriangle} title={t('Emergency alerts unavailable')} text={emergencyAlertsError}/>}
    <section className="card emergency-test-section"><div className="card-heading"><div><h2>{t('Emergency delivery test')}</h2><p className="muted">{t('Simulation only. Sends a test SOS or fall record through the live Firebase alert path.')}</p></div><span className="count-pill">{t('TEST')}</span></div><label className="field-label" htmlFor="emergency-test-worker">{t('Approved worker')}</label><select id="emergency-test-worker" className="input-field" value={demoWorkerUid || approved[0]?.[0] || ''} onChange={event => setDemoWorkerUid(event.target.value)} disabled={!approved.length || demoBusy}><option value="">{t('Select an approved worker')}</option>{approved.map(([uid, worker]) => <option key={uid} value={uid}>{worker.name || worker.email || uid}</option>)}</select><div className="approval-actions emergency-test-actions"><button className="button approve-button" disabled={!approved.length || demoBusy} onClick={() => sendDemoAlert('manual_sos')}>{t('Test SOS')}</button><button className="button reject-button" disabled={!approved.length || demoBusy} onClick={() => sendDemoAlert('fall')}>{t('Test simulated fall')}</button></div>{demoMessage && <p role="status" className="muted">{demoMessage}</p>}</section>
    <EmergencyAlertSection alerts={emergencyAlerts} users={users} addresses={alertAddresses} dateLocale={dateLocale}/>
    <div className="stats-grid"><Stat label={t('Total workers')} value={workers.length} icon={Users}/><Stat label={t('Pending approvals')} value={pending.length} icon={Clock3} tone={pending.length ? 'warning' : ''}/><Stat label={t('Approved workers')} value={approved.length} icon={UserCheck}/><Stat label={t('Rejected workers')} value={rejected.length} icon={X} tone={rejected.length ? 'danger' : ''}/><Stat label={t('Active emergencies')} value={emergency ? 1 : 0} icon={AlertTriangle} tone={emergency ? 'danger' : ''}/></div>
    <section className="card approval-section"><div className="card-heading"><div><h2>{t('Worker Approvals')}</h2><p className="muted">{t('Review registration details and save each decision to Firebase.')}</p></div><span className="count-pill">{pending.length} {t('pending')}</span></div>{pending.length ? <div className="table-scroll"><table><thead><tr><th>{t('Worker')}</th><th>{t('Worker ID')}</th><th>{t('Email')}</th><th>{t('Registration date')}</th><th>{t('Status')}</th><th>{t('Actions')}</th></tr></thead><tbody>{pending.map(([uid, worker]) => <tr key={uid}><td><strong>{worker.name || t('Unnamed worker')}</strong></td><td>{worker.workerId || '—'}</td><td>{worker.email || '—'}</td><td>{dateLabel(worker.registeredAt || worker.createdAt, dateLocale)}</td><td><StatusBadge tone="warning">{t('Pending')}</StatusBadge></td><td><div className="approval-actions"><button className="button approve-button" disabled={busy === uid} onClick={() => setApproval(uid, 'approved')}>{busy === uid ? t('Saving…') : t('Approve')}</button><button className="button reject-button" disabled={busy === uid} onClick={() => setApproval(uid, 'rejected')}>{busy === uid ? t('Saving…') : t('Reject')}</button></div></td></tr>)}</tbody></table></div> : <div className="empty-state approval-empty"><Clock3/><strong>{t('No pending worker registrations')}</strong><p>{t('New worker registrations will appear here.')}</p></div>}</section>
    {adminRequests.length > 0 && <section className="card admin-request-section"><div className="card-heading"><div><h2>{t('Admin access requests')}</h2><p className="muted">{t('Registration requests do not grant administrator privileges.')}</p></div><span className="count-pill">{adminRequests.length}</span></div><div className="admin-request-list">{adminRequests.map(([uid, worker]) => <div className="compact-worker" key={uid}><span className="avatar small-avatar"><ShieldCheck/></span><div className="compact-worker-copy"><strong>{worker.name || t('Unnamed applicant')}</strong><small>{worker.workerId || '—'} · {worker.email || t('No email')}</small><small>{t('Requested')} {dateLabel(worker.registeredAt || worker.createdAt, dateLocale)}</small></div><StatusBadge tone="warning">{t('Pending owner setup')}</StatusBadge></div>)}</div><p className="admin-request-note">{t('A Firebase project owner must add the user UID under')} <code>/admins</code> {t('and assign the admin role. The requester cannot grant access to themselves.')}</p></section>}
    <div className="admin-columns approval-lists"><WorkerSection title={t('Approved Workers')} workers={approved} status="approved" onShift={shift} busy={busy} dateLocale={dateLocale}/><WorkerSection title={t('Rejected Workers')} workers={rejected} status="rejected" dateLocale={dateLocale}/></div>
    <section className="card overview-section"><div className="card-heading"><div><h2>{t('Live safety overview')}</h2><p className="muted">{t('The current shared ESP32 band feed.')}</p></div><ConnectionBadge connected={connected}/></div><p className="muted live-location">{t('Location')}: {locationText}</p>{workers.length ? <div className="table-scroll"><table><thead><tr><th>{t('Worker')}</th><th>{t('Shift')}</th><th>{t('Band')}</th><th>{t('Safety status')}</th><th>{t('Approval')}</th><th>{t('Location')}</th></tr></thead><tbody>{workers.map(([uid, worker]) => { const [label, tone] = workerSafety(band), state = statusOf(worker); return <tr key={uid}><td><div className="worker-cell"><span className="avatar small-avatar"><UserRound/></span><span><strong>{worker.name || t('Unnamed worker')}</strong><small>{worker.workerId || worker.email || uid.slice(0, 8)}</small></span></div></td><td><button className={`shift-toggle ${worker.shiftActive ? 'is-active' : ''}`} disabled={state !== 'approved' || busy === uid} onClick={() => shift(uid, !!worker.shiftActive)}>{t(worker.shiftActive ? 'On shift' : 'Off shift')}</button></td><td><ConnectionBadge connected={connected}/></td><td><StatusBadge tone={connected ? tone : 'neutral'}>{connected ? t(label) : t('No band data')}</StatusBadge></td><td><StatusBadge tone={state === 'approved' ? 'safe' : state === 'rejected' ? 'danger' : 'warning'}>{t(state)}</StatusBadge></td><td>{locationText}</td></tr> })}</tbody></table></div> : <div className="empty-state"><Users/><strong>{t('No worker accounts yet')}</strong><p>{t('New worker registrations will appear here.')}</p></div>}</section>
    <section className="card activity-card recent-activity"><div className="card-heading"><div><h2>{t('Recent activity')}</h2><p className="muted">{t('Latest available updates.')}</p></div></div><div className="activity-list">{emergency && <ActivityRow icon={AlertTriangle} title={emergencyText} detail={t('Latest band feed')} tone="danger"/>}{pending.slice(0, 5).map(([uid, worker]) => <ActivityRow key={uid} icon={Clock3} title={t('Worker approval requested')} detail={worker.name || worker.email || t('New worker')} tone="warning"/>)}{approved.slice(0, 5).map(([uid, worker]) => <ActivityRow key={uid} icon={Check} title={t('Worker account approved')} detail={`${worker.name || worker.email || t('Worker')} · ${dateLabel(worker.approvedAt, dateLocale)}`} tone="safe"/>)}{rejected.slice(0, 5).map(([uid, worker]) => <ActivityRow key={uid} icon={X} title={t('Worker registration rejected')} detail={`${worker.name || worker.email || t('Worker')} · ${dateLabel(worker.rejectedAt, dateLocale)}`} tone="danger"/>)}{!emergency && !pending.length && !approved.length && !rejected.length && <div className="empty-state compact"><Activity/><p>{t('No activity recorded yet.')}</p></div>}</div></section>
  </>
}

function EmergencyAlertSection({ alerts, users, addresses, dateLocale }) {
  const { t, i18n } = useTranslation()
  const typeLabel = type => ({ manual_sos: t('Manual SOS'), fall: t('Fall detected'), no_movement: t('No movement for 30 seconds') }[type] || type || t('Emergency alert'))
  const labelDate = value => { const timestamp = toEpochMilliseconds(value); return timestamp == null ? t('Not available') : new Date(timestamp).toLocaleString(dateLocale) }
  const safeWorkerField = (value, uid) => {
    if (typeof value !== 'string') return ''
    const normalized = value.trim()
    return normalized && normalized !== uid && !normalized.includes(uid || '\u0000') ? normalized : ''
  }
  const workerNameOf = (alert, worker) => safeWorkerField(alert.workerName, alert.workerUid) || safeWorkerField(worker.name, alert.workerUid) || t('Unknown Worker')
  const workerIdOf = (alert, worker) => safeWorkerField(alert.workerId, alert.workerUid) || safeWorkerField(worker.workerId, alert.workerUid)
  const alertText = (alert, worker) => `${typeLabel(alert.alertType)}. ${t('Emergency alert for')} ${workerNameOf(alert, worker)}.`
  const coordinatesOf = alert => { const coordinates = alertCoordinates(alert); return coordinates ? `${coordinates.latitude}, ${coordinates.longitude}` : null }
  const addressOf = alert => addresses[alert.id] || alert.address || coordinatesOf(alert) || t('Location unavailable')
  return <section className="card emergency-alert-section"><div className="card-heading"><div><h2>{t('Live emergency alerts')}</h2><p className="muted">{t('Realtime alerts received from Firebase.')}</p></div><span className="count-pill">{alerts.length}</span></div>{alerts.length ? <div className="emergency-alert-list">{alerts.map(alert => {
    const worker = users?.[alert.workerUid] || {}
    const elapsed = alert.dashboardDeliveryMs == null || alert.dashboardDeliveryMs === '' ? null : Number(alert.dashboardDeliveryMs)
    const hasMeasurement = elapsed != null && Number.isFinite(elapsed) && elapsed >= 0
    const sla = hasMeasurement ? elapsed <= 10_000 ? 'pass' : 'fail' : 'not-tested'
    const coordinates = coordinatesOf(alert)
    const workerName = workerNameOf(alert, worker)
    const workerId = workerIdOf(alert, worker)
    const deliveryLabel = alert.testOnly ? `${t('Dashboard delivery time')} (${t('SIMULATION ONLY')})` : t('Dashboard delivery time')
    const targetLabel = alert.testOnly ? `${t('10-second target')} (${t('SIMULATION ONLY')})` : t('10-second target')
    return <article className="emergency-alert-item" key={alert.id} role={alert.isNewArrival ? 'alert' : 'group'}><div className="emergency-alert-top"><div><strong>{typeLabel(alert.alertType)}{alert.testOnly && <span className="simulation-tag">{' \u2014 '}{t('SIMULATION ONLY')}</span>}</strong><p>{workerName}{workerId && <>{' \u2022 '}{workerId}</>}</p></div><StatusBadge tone="danger">{t('Emergency')}</StatusBadge><VoiceButton text={alertText(alert, worker)}/></div><div className="emergency-alert-details"><span>{t('Activated')}: {labelDate(alert.activatedAt)}</span><span>{t('Firebase received')}: {labelDate(alert.receivedAt)}</span><span>{t('Worker email')}: {alert.workerEmail || worker.email || t('No email')}</span><span>{t('Location')}: {addressOf(alert)}</span>{coordinates && <span>{t('Latitude & Longitude')}: {coordinates}</span>}<span>{t('Delivery')}: {t(alert.deliveryStatus || 'pending')}</span><span>{deliveryLabel}: {hasMeasurement ? `${elapsed} ms` : t('Latency unavailable')}</span><span className={`sla-status ${sla}`}>{targetLabel}: {sla === 'pass' ? t('PASS') : sla === 'fail' ? t('FAIL') : t('NOT TESTED')}</span>{alert.acknowledgementError && <span>{t('Dashboard receipt acknowledgement failed; delivery is not confirmed.')}</span>}</div></article>
  })}</div> : <div className="empty-state compact"><AlertTriangle/><p>{t('No emergency alerts received.')}</p></div>}</section>
}

function Notice({ icon: Icon, title, text }) { return <div className="notice warning-notice" role="status"><Icon/><div><strong>{title}</strong><p>{text}</p></div></div> }
function WorkerSection({ title, workers, status, onShift, busy, dateLocale }) {
  const { t } = useTranslation()
  return <section className="card status-worker-section"><div className="card-heading"><div><h2>{title}</h2><p className="muted">{workers.length} {t(status)} {t('worker count')}</p></div><span className="count-pill">{workers.length}</span></div>{workers.length ? <div className="compact-worker-list">{workers.map(([uid, worker]) => <div className="compact-worker" key={uid}><span className="avatar small-avatar"><UserRound/></span><div className="compact-worker-copy"><strong>{worker.name || t('Unnamed worker')}</strong><small>{worker.workerId || '—'} · {worker.email || t('No email')}</small><small>{t('Registered')} {dateLabel(worker.registeredAt || worker.createdAt, dateLocale)}</small></div><div className="compact-worker-actions"><StatusBadge tone={status === 'approved' ? 'safe' : 'danger'}>{t(status)}</StatusBadge>{status === 'approved' && <button className={`shift-toggle ${worker.shiftActive ? 'is-active' : ''}`} disabled={busy === uid} onClick={() => onShift(uid, !!worker.shiftActive)}>{t(worker.shiftActive ? 'On shift' : 'Off shift')}</button>}</div></div>)}</div> : <div className="empty-state compact"><Users/><p>{t('No')} {t(status)} {t('workers.')}</p></div>}</section>
}
function Stat({ label, value, icon: Icon, tone = '' }) { return <article className="card stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tone}`}><Icon size={18}/></span></div><strong>{value}</strong></article> }
function ActivityRow({ icon: Icon, title, detail, tone }) { return <div className="activity-row"><span className={`activity-icon ${tone}`}><Icon size={17}/></span><div><strong>{title}</strong><p>{detail}</p></div></div> }
