import { useEffect, useMemo, useState } from 'react'
import { Search, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from './StatusBadge'
import { watchWorkerSensors } from '../services/database'
import { workerSafetyStatus } from '../services/workerManagement'

const normalizeStatus = value => typeof value === 'string' ? value.trim().toUpperCase() : ''
const approvalOf = profile => normalizeStatus(profile?.approvalStatus) || (profile?.approved === true ? 'APPROVED' : 'PENDING')
const supervisorLabel = profile => profile?.name || profile?.email || '—'
const timestampLabel = (value, locale) => {
  const timestamp = Number(value)
  return Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp).toLocaleString(locale) : '—'
}

export default function AdminWorkerManagement({
  workers,
  supervisors,
  assignments,
  dateLocale,
  onApproval,
  onAssignSupervisor,
  busyUid,
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [approvalFilter, setApprovalFilter] = useState('all')
  const [safetyFilter, setSafetyFilter] = useState('all')
  const [sensorValues, setSensorValues] = useState({})
  const [sensorError, setSensorError] = useState('')
  const [selectedUid, setSelectedUid] = useState('')
  const [now, setNow] = useState(Date.now())
  const registeredUids = useMemo(
    () => workers.filter(worker => !worker.profileOnly).map(worker => worker.uid),
    [workers],
  )

  useEffect(() => {
    setSensorValues({})
    setSensorError('')
    if (!registeredUids.length) return undefined
    return watchWorkerSensors(registeredUids, setSensorValues, error => setSensorError(error.message || t('Could not load worker sensor status.')))
  }, [registeredUids, t])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [])

  const enriched = useMemo(() => workers.map(worker => ({
    ...worker,
    approval: approvalOf(worker.profile),
    safety: workerSafetyStatus(sensorValues[worker.uid], now),
    supervisorUid: worker.profile.supervisorUid || Object.entries(assignments).find(([, assigned]) => assigned?.[worker.uid] === true)?.[0] || '',
  })), [workers, assignments, sensorValues, now])
  const visible = enriched.filter(worker => {
    const term = query.trim().toLowerCase()
    const matchesText = !term
      || worker.profile.name?.toLowerCase().includes(term)
      || worker.profile.workerId?.toLowerCase().includes(term)
    return matchesText
      && (normalizeStatus(approvalFilter) === 'ALL' || worker.approval === normalizeStatus(approvalFilter))
      && (normalizeStatus(safetyFilter) === 'ALL' || normalizeStatus(worker.safety) === normalizeStatus(safetyFilter))
  })
  const selected = enriched.find(worker => worker.uid === selectedUid)

  useEffect(() => {
    console.debug('[NSSB] Admin worker status filter', {
      selectedFilter: normalizeStatus(safetyFilter) || 'ALL',
      matchingWorkers: visible.length,
      workers: enriched.map(worker => ({
        name: worker.profile?.name || worker.profile?.email || 'Unnamed worker',
        profileId: worker.profile?.workerId || worker.uid,
        rawSensor: sensorValues[worker.uid] ?? null,
        lastSensorUpdate: sensorValues[worker.uid]?.receivedAt ?? sensorValues[worker.uid]?.updatedAt ?? null,
        calculatedStatus: normalizeStatus(worker.safety) || 'INACTIVE',
      })),
    })
  }, [enriched, safetyFilter, sensorValues, visible.length])

  return <section className="card admin-worker-management">
    <div className="card-heading">
      <div><h2>{t('Worker Management')}</h2><p className="muted">{t('Approved workers and registered worker accounts, managed from Firebase.')}</p></div>
      <span className="count-pill">{visible.length} / {enriched.length}</span>
    </div>
    {sensorError && <p className="worker-management-error" role="alert">{sensorError}</p>}
    <div className="admin-worker-tools">
      <label className="admin-worker-search"><Search size={16}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('Search workers')} aria-label={t('Search workers')}/></label>
      <label>{t('Approval status')}<select value={approvalFilter} onChange={event => setApprovalFilter(event.target.value)}><option value="ALL">{t('All Workers')}</option><option value="APPROVED">{t('APPROVED')}</option><option value="PENDING">{t('PENDING')}</option><option value="SUSPENDED">{t('SUSPENDED')}</option><option value="REJECTED">{t('REJECTED')}</option></select></label>
      <label>{t('Safety status')}<select value={safetyFilter} onChange={event => setSafetyFilter(event.target.value)}><option value="ALL">{t('All Workers')}</option><option value="ACTIVE">{t('ACTIVE')}</option><option value="INACTIVE">{t('INACTIVE')}</option><option value="ALERT">{t('ALERT')}</option></select></label>
    </div>
    {visible.length ? <div className="table-scroll">
      <table className="admin-worker-table">
        <thead><tr><th>{t('Worker')}</th><th>{t('Approval')}</th><th>{t('Assigned supervisor')}</th><th>{t('Registration date')}</th><th>{t('Safety status')}</th><th>{t('Actions')}</th></tr></thead>
        <tbody>{visible.map(worker => {
          const approval = worker.approval
          const assignmentMap = assignments[worker.supervisorUid] || {}
          const busy = busyUid === worker.uid
          return <tr key={worker.uid}>
            <td><div className="admin-worker-name-cell"><button className="admin-worker-name" type="button" onClick={() => setSelectedUid(worker.uid)}>{worker.profile.name || t('Unnamed worker')}</button><StatusBadge tone={approval === 'approved' ? 'safe' : approval === 'rejected' || approval === 'suspended' ? 'danger' : 'warning'}>{t(approval.toUpperCase())}</StatusBadge></div></td>
            <td><StatusBadge tone={approval === 'approved' ? 'safe' : approval === 'rejected' || approval === 'suspended' ? 'danger' : 'warning'}>{t(approval.toUpperCase())}</StatusBadge></td>
            <td><select aria-label={`${t('Assigned supervisor')} — ${worker.profile.name || worker.uid}`} value={worker.supervisorUid} disabled={busy || approval === 'suspended'} onChange={event => onAssignSupervisor(worker.uid, event.target.value, worker.profileOnly)}><option value="">{t('Unassigned')}</option>{supervisors.map(([uid, profile]) => <option key={uid} value={uid}>{supervisorLabel(profile)}</option>)}</select>{worker.supervisorUid && assignmentMap[worker.supervisorUid] !== true && <small className="worker-management-error">{t('Assignment is being synchronized.')}</small>}</td>
            <td>{timestampLabel(worker.profile.registeredAt, dateLocale)}</td>
            <td><StatusBadge tone={worker.safety === 'ACTIVE' ? 'safe' : worker.safety === 'ALERT' ? 'danger' : 'neutral'}>{t(worker.safety)}</StatusBadge></td>
            <td><div className="approval-actions">
              <button type="button" className="button secondary" onClick={() => setSelectedUid(worker.uid)}>{t('View')}</button>
              {approval === 'pending' && <button type="button" className="button approve-button" disabled={busy} onClick={() => onApproval(worker.uid, 'approved', worker.profileOnly)}>{t('Approve')}</button>}
              {approval === 'approved' && <button type="button" className="button reject-button" disabled={busy} onClick={() => onApproval(worker.uid, 'suspended', worker.profileOnly)}>{t('Suspend')}</button>}
              {approval === 'suspended' && <button type="button" className="button approve-button" disabled={busy} onClick={() => onApproval(worker.uid, 'approved', worker.profileOnly)}>{t('Reactivate')}</button>}
            </div></td>
          </tr>
        })}</tbody>
      </table>
    </div> : <div className="empty-state compact"><Users/><strong>{t('No workers match these filters.')}</strong></div>}
    {selected && <div className="worker-details-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) setSelectedUid('') }}>
      <section className="worker-details-dialog" role="dialog" aria-modal="true" aria-labelledby="worker-details-title">
        <div className="card-heading"><h2 id="worker-details-title">{selected.profile.name || t('Unnamed worker')}</h2><button className="button secondary" type="button" onClick={() => setSelectedUid('')}>{t('Close')}</button></div>
        <dl><dt>{t('Approval')}</dt><dd>{t(selected.approval.toUpperCase())}</dd><dt>{t('Assigned supervisor')}</dt><dd>{supervisorLabel(supervisors.find(([uid]) => uid === selected.supervisorUid)?.[1])}</dd><dt>{t('Registration date')}</dt><dd>{timestampLabel(selected.profile.registeredAt, dateLocale)}</dd><dt>{t('Safety status')}</dt><dd>{t(selected.safety)}</dd></dl>
      </section>
    </div>}
  </section>
}
