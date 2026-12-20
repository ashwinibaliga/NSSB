import { useEffect, useRef, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Activity, LayoutDashboard, LogOut, Menu, ShieldCheck, UserRound, Users, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { onAuthStateChanged } from 'firebase/auth'
import { onValue, ref } from 'firebase/database'
import { auth, db, isFirebaseConfigured } from './firebase/config'
import { logout } from './services/auth'
import { assignWorkerSupervisor, ensureRequestedWorkerProfiles, getRecentEmergencyAlerts, recordDashboardAlertDelivery, setWorkerApproval, updateShift, watchBand, watchEmergencyAlertChildren, watchSupervisorAssignments, watchUsers, watchWorkerAlerts, watchWorkerDirectory, watchWorkerSafetyHistory } from './services/database'
import { playEmergencyTone, primeEmergencyAudio } from './services/emergencySound'
import { playEmergencyAnnouncement, preloadEmergencyVoices, sarvamLanguageCode } from './services/sarvamEmergencySpeech'
import { calculateDashboardLatency } from './services/alertTiming'
import { appendBandSensorSample } from './services/r2Detection'
import ProtectedRoute from './components/ProtectedRoute'
import Loading from './components/Loading'
import AdminDashboard from './pages/AdminDashboard'
import WorkerDashboard from './pages/WorkerDashboard'
import SupervisorDashboard from './pages/SupervisorDashboard'
import { LoginPage, PendingPage } from './pages/AuthPages'
import LanguageSwitcher from './components/LanguageSwitcher'
import VoiceButton from './components/VoiceButton'
import SarvamTtsSettings from './components/SarvamTtsSettings'

function Shell({ profile, children, onLogout }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [emergencyVoiceStatus, setEmergencyVoiceStatus] = useState('')
  const isAdmin = profile?.role === 'admin'
  const isSupervisor = profile?.role === 'supervisor'
  useEffect(() => {
    const unlock = () => {
      primeEmergencyAudio()
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock) }
  }, [])
  useEffect(() => {
    let active = true
    setEmergencyVoiceStatus(t('Preparing emergency voice…'))
    preloadEmergencyVoices(sarvamLanguageCode(i18n.resolvedLanguage), auth.currentUser)
      .then(result => { if (active) setEmergencyVoiceStatus(result.ready === result.total ? t('Emergency voice ready') : t('Emergency voice will use the beep if unavailable')) })
    return () => { active = false }
  }, [i18n.resolvedLanguage, profile?.uid, t])
  const links = isAdmin ? [['/admin', 'Overview', LayoutDashboard]]
    : isSupervisor ? [['/supervisor', 'Supervisor console', Users]]
      : [['/worker', 'My safety', Activity]]
  const roleLabel = isAdmin ? 'Administrator' : isSupervisor ? 'Supervisor' : 'Worker'
  return <div className="app-shell"><aside className={`sidebar ${open ? 'sidebar-open' : ''}`}><div className="brand"><span className="brand-icon"><ShieldCheck/></span><span>Night Shift<span className="brand-light">Safety Band</span></span><button className="icon-button mobile-close" onClick={() => setOpen(false)} aria-label={t('Close menu')}><X/></button></div><div className="workspace-label">{t('WORKSPACE')}</div><nav aria-label={t('Main navigation')}>{links.map(([to, label, Icon]) => <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18}/>{t(label)}</NavLink>)}</nav><div className="sidebar-bottom"><div className="user-mini"><span className="avatar mini-avatar"><UserRound/></span><span><strong>{profile?.name || profile?.email}</strong><small>{t(roleLabel)}</small></span></div><button className="logout-button" onClick={onLogout}><LogOut size={16}/> {t('Sign out')}</button></div></aside>{open && <button className="scrim" onClick={() => setOpen(false)} aria-label={t('Close navigation')}/>}<main className="main-area"><header className="topbar"><button className="icon-button mobile-menu" onClick={() => setOpen(true)} aria-label={t('Open menu')}><Menu/></button><div className="topbar-heading"><span className="topbar-title">{t('Safety workspace')}</span><span className="topbar-subtitle">{t('Night shift operations')}</span></div><LanguageSwitcher/><details className="settings-menu"><summary>{t('Settings')}</summary><button type="button" onClick={() => window.dispatchEvent(new Event('nssb:replay-onboarding'))}>{t('Replay onboarding')}</button><TtsSettings t={t} i18n={i18n} emergencyVoiceStatus={emergencyVoiceStatus}/></details><div className="topbar-user"><span className="avatar mini-avatar"><UserRound/></span><span>{profile?.name || t('Account')}</span></div></header><div className="page-content">{children}</div></main></div>
}

function TtsSettings({ t, i18n, emergencyVoiceStatus }) {
  const alertKey = 'An emergency SOS signal has been received.'
  const languages = [['en', 'English'], ['te', 'తెలుగు'], ['hi', 'हिन्दी']]
  return <section className="mithi-settings" aria-labelledby="mithi-settings-title">
    <h3 id="mithi-settings-title">{t('Mithi Tiny TTS tests')}</h3>
    <p>{t('Play the same emergency message in each language.')}</p>
    <div className="mithi-test-list">{languages.map(([code, label]) => <div className="mithi-test-row" key={code}>
      <span lang={code}>{label}</span>
      <VoiceButton className="button secondary mithi-test-button" text={i18n.getFixedT(code)(alertKey)} languageOverride={code}/>
    </div>)}</div>
    <p className="muted small" role="status" aria-live="polite">{emergencyVoiceStatus}</p>
    <SarvamTtsSettings/>
  </section>
}

export default function App() {
  const { t, i18n } = useTranslation()
  const [user, setUser] = useState(null), [profile, setProfile] = useState(null), [adminVerified, setAdminVerified] = useState(false)
  const [sessionStatus, setSessionStatus] = useState('checking'), [loading, setLoading] = useState(true)
  const [accessNotice, setAccessNotice] = useState(''), [accessPortal, setAccessPortal] = useState('worker')
  const [users, setUsers] = useState({}), [usersError, setUsersError] = useState('')
  const [workerDirectory, setWorkerDirectory] = useState({})
  const [supervisorAssignments, setSupervisorAssignments] = useState({})
  const [band, setBand] = useState(null), [bandTime, setBandTime] = useState(null), [bandError, setBandError] = useState('')
  const [bandSamples, setBandSamples] = useState([])
  const [workerHistory, setWorkerHistory] = useState([]), [workerHistoryError, setWorkerHistoryError] = useState('')
  const [workerAlerts, setWorkerAlerts] = useState([]), [workerAlertsError, setWorkerAlertsError] = useState('')
  const [emergencyAlerts, setEmergencyAlerts] = useState([]), [emergencyAlertsError, setEmergencyAlertsError] = useState('')
  const [serverTimeOffset, setServerTimeOffset] = useState(0)
  const serverTimeOffsetRef = useRef(null)
  const navigate = useNavigate(), location = useLocation()

  useEffect(() => {
    if (!isFirebaseConfigured) { setLoading(false); return undefined }
    return onAuthStateChanged(auth, current => {
      if (current && sessionStorage.getItem('nssb-registration-in-progress') === 'true') {
        setUser(null); setProfile(null); setAdminVerified(false)
        setSessionStatus('signed-out'); setLoading(false)
        return
      }
      setUser(current); setProfile(null); setAdminVerified(false)
      setSessionStatus(current ? 'checking' : 'signed-out'); setLoading(!!current)
    })
  }, [])

  useEffect(() => {
    if (!isFirebaseConfigured || !user) { setProfile(null); setAdminVerified(false); setLoading(false); return undefined }
    let profileReady = false, adminReady = false, profileValue = null, adminValue = false, denied = false
    const deny = (message, portal) => {
      if (denied) return
      denied = true; setAccessNotice(message); setAccessPortal(portal); setSessionStatus('invalid'); setLoading(false)
      logout().catch(() => {})
    }
    const validate = () => {
      if (!profileReady || !adminReady || denied) return
      const role = typeof profileValue?.role === 'string' ? profileValue.role.trim().toLowerCase() : ''
      const normalizedProfile = profileValue ? { ...profileValue, role } : null
      setProfile(normalizedProfile ? { ...normalizedProfile, uid: user.uid } : null); setLoading(false)
      const isAdmin = role === 'admin'
      const isWorker = role === 'worker' && !adminValue
      const isSupervisor = role === 'supervisor' && !adminValue
      const portal = role === 'admin' || adminValue ? 'admin' : role === 'supervisor' ? 'supervisor' : 'worker'
      if (!isAdmin && !isWorker && !isSupervisor) return deny('Your account role could not be verified in Firebase. Contact your administrator.', portal)
      const approvalStatus = typeof profileValue.approvalStatus === 'string'
        ? profileValue.approvalStatus.trim().toLowerCase()
        : profileValue.approved === true ? 'approved' : 'pending'
      if (approvalStatus === 'suspended') return deny(`Your ${role} account has been suspended. Contact an administrator for help.`, portal)
      if (approvalStatus !== 'approved') {
        const accountType = role === 'admin' ? 'admin' : role === 'supervisor' ? 'supervisor' : 'worker'
        if (approvalStatus === 'rejected') return deny(`Your ${accountType} registration was rejected. Contact your administrator for help.`, accountType)
        return deny(`Your ${accountType} registration is awaiting administrator approval.`, accountType)
      }
      setAdminVerified(isAdmin || adminValue)
      setAccessNotice(''); setSessionStatus('approved')
    }
    const fail = error => deny(`Your account could not be verified in Firebase: ${error.message || 'permission denied'}`, 'worker')
    const stopProfile = onValue(ref(db, `users/${user.uid}`), snapshot => { profileValue = snapshot.val(); profileReady = true; validate() }, fail)
    const stopAdmin = onValue(ref(db, `admins/${user.uid}`), snapshot => { adminValue = snapshot.val() === true; adminReady = true; validate() }, fail)
    return () => { stopProfile(); stopAdmin() }
  }, [user])

  useEffect(() => {
    setUsers({}); setUsersError('')
    if (!user || loading || sessionStatus !== 'approved' || profile?.role !== 'admin' || !adminVerified) return undefined
    return watchUsers(setUsers, error => setUsersError(error.message || 'Could not load worker registrations.'))
  }, [user, loading, sessionStatus, profile?.role, adminVerified])

  useEffect(() => {
    setWorkerDirectory({})
    if (!user || loading || sessionStatus !== 'approved' || profile?.role !== 'admin' || !adminVerified) return undefined
    return watchWorkerDirectory(setWorkerDirectory, error => setUsersError(error.message || 'Could not load worker directory profiles.'))
  }, [user, loading, sessionStatus, profile?.role, adminVerified])

  useEffect(() => {
    const supervisorUids = Object.entries(users)
      .filter(([, item]) => item?.role === 'supervisor' && (item.approvalStatus === 'approved' || item.approved === true))
      .map(([uid]) => uid)
    if (!user || loading || sessionStatus !== 'approved' || profile?.role !== 'admin' || !adminVerified) {
      setSupervisorAssignments({})
      return undefined
    }
    return watchSupervisorAssignments(supervisorUids, setSupervisorAssignments, error => setUsersError(error.message || 'Could not load Supervisor assignments.'))
  }, [user, loading, sessionStatus, profile?.role, adminVerified, users])

  useEffect(() => {
    setBand(null); setBandTime(null); setBandError(''); setBandSamples([])
    setWorkerHistory([]); setWorkerHistoryError('')
    setWorkerAlerts([]); setWorkerAlertsError('')
    if (!user || loading || sessionStatus !== 'approved') return undefined
    if (profile?.role === 'admin' && adminVerified) {
      return watchBand(value => {
        const receivedAt = Date.now()
        setBand(value); setBandTime(value ? new Date(receivedAt) : null); setBandError('')
        setBandSamples(current => appendBandSensorSample(current, value, receivedAt))
      }, error => { setBandError(error.message || 'Could not read band feed.'); setBand(null) })
    }
    if (profile?.role !== 'worker') return undefined
    const stopBand = watchBand(value => {
      const receivedAt = Number(value?.updatedAt)
      setBand(value)
      setBandTime(Number.isFinite(receivedAt) && receivedAt > 0 ? new Date(receivedAt) : value ? new Date() : null)
      setBandError('')
    }, error => {
      console.error('[NSSB] Worker safety_band listener failed', { code: error?.code || 'unknown' })
      setBandError(error.message || 'Could not read your worker band data.')
      setBand(null)
      setBandTime(null)
    })
    const stopHistory = watchWorkerSafetyHistory(user.uid, value => {
      setWorkerHistory(value)
      setWorkerHistoryError('')
    }, error => {
      setWorkerHistoryError(error.message || 'Could not read your safety history.')
    })
    const stopAlerts = watchWorkerAlerts(user.uid, value => {
      setWorkerAlerts(value)
      setWorkerAlertsError('')
    }, error => setWorkerAlertsError(error.message || 'Could not read your alert history.'))
    return () => { stopBand(); stopHistory(); stopAlerts() }
  }, [user, loading, sessionStatus, profile?.role, adminVerified])

  useEffect(() => {
    if (!user || loading || sessionStatus !== 'approved' || profile?.role !== 'admin' || !adminVerified) return undefined
    return onValue(ref(db, '.info/serverTimeOffset'), snapshot => {
      const value = Number(snapshot.val())
      if (Number.isFinite(value)) { serverTimeOffsetRef.current = value; setServerTimeOffset(value) }
    }, error => console.warn('Could not read Firebase server clock offset:', error))
  }, [user, loading, sessionStatus, profile?.role, adminVerified])

  useEffect(() => {
    setEmergencyAlerts([]); setEmergencyAlertsError('')
    if (!user || loading || sessionStatus !== 'approved' || profile?.role !== 'admin' || !adminVerified) return undefined
    let active = true, stop = () => {}
    const seen = new Set()
    const start = async () => {
      try {
        const snapshot = await getRecentEmergencyAlerts()
        if (!active) return
        const initial = []
        snapshot.forEach(child => {
          const item = child.val()
          seen.add(child.key)
          if (item?.status !== 'cancelled') initial.push({ ...item, id: child.key, isNewArrival: false, dashboardDeliveryMs: calculateDashboardLatency(item?.activatedAt, item?.dashboardReceivedAt) })
        })
        setEmergencyAlerts(initial.reverse())
      } catch (error) {
        if (active) setEmergencyAlertsError(error.message || 'Could not load emergency alerts from Firebase.')
      }
      if (!active) return
      stop = watchEmergencyAlertChildren(snapshot => {
        if (!active) return
        setEmergencyAlertsError('')
        const item = snapshot.val(), id = snapshot.key
        if (!item || item.status === 'cancelled') { setEmergencyAlerts(current => current.filter(alert => alert.id !== id)); return }
        const isNewArrival = !seen.has(id)
        seen.add(id)
        const observedAt = serverTimeOffsetRef.current == null ? null : Date.now() + serverTimeOffsetRef.current
        const dashboardReceivedAt = item.dashboardReceivedAt ?? (isNewArrival ? observedAt : null)
        const deliveryMs = calculateDashboardLatency(item.activatedAt, dashboardReceivedAt)
        setEmergencyAlerts(current => [{ ...item, id, isNewArrival, dashboardObservedAt: isNewArrival ? observedAt : item.dashboardReceivedAt || null, dashboardDeliveryMs: deliveryMs, ...(deliveryMs == null ? {} : { deliveryStatus: 'received' }) }, ...current.filter(alert => alert.id !== id)].slice(0, 100))
        if (!isNewArrival || item.status !== 'confirmed') return
        const eventKey = `firebase-alert:${item.alertId || id}`
        const alertType = item.alertType === 'manual_sos' ? 'sos' : item.alertType
        playEmergencyTone(eventKey, alertType)
        playEmergencyAnnouncement(alertType, sarvamLanguageCode(i18n.resolvedLanguage), item.alertId || id)
        recordDashboardAlertDelivery(id, deliveryMs).then(slaStatus => {
          if (active) setEmergencyAlerts(current => current.map(alert => alert.id === id ? { ...alert, deliveryStatus: 'delivered', slaStatus } : alert))
        }).catch(error => {
          console.error('Could not acknowledge emergency alert receipt in Firebase:', error)
          if (active) setEmergencyAlerts(current => current.map(alert => alert.id === id ? { ...alert, deliveryStatus: 'received', acknowledgementError: true } : alert))
        })
      }, snapshot => {
        if (!active) return
        const item = snapshot.val(), id = snapshot.key
        if (!item || item.status === 'cancelled') setEmergencyAlerts(current => current.filter(alert => alert.id !== id))
        else setEmergencyAlerts(current => current.map(alert => alert.id === id ? { ...alert, ...item, id, dashboardDeliveryMs: calculateDashboardLatency(item.activatedAt, item.dashboardReceivedAt) } : alert))
      }, error => { if (active) setEmergencyAlertsError(error.message || 'Could not listen for emergency alerts.') })
    }
    start()
    return () => { active = false; stop() }
  }, [user, loading, sessionStatus, profile?.role, adminVerified])

  async function signOut() { await logout(); navigate('/login', { replace: true }) }
  if (!isFirebaseConfigured) return <div className="config-screen"><div className="config-card"><span className="brand-icon"><ShieldCheck/></span><p className="eyebrow">{t('SETUP REQUIRED')}</p><h1>{t('Firebase not connected')}</h1><p>{t('Add your Firebase project configuration to')} <code>.env</code> {t('to enable authentication, worker profiles and live band data.')}</p><p>{t('Copy .env.example to .env, fill in the existing Firebase Web App values, then restart the dev server.')}</p></div></div>
  const authFormRoute = ['/login', '/login/admin', '/login/worker', '/login/supervisor', '/register', '/register/worker', '/register/supervisor', '/register/admin'].includes(location.pathname)
  if (loading && !authFormRoute) return <Loading label={t('Connecting to your workspace…')}/>
  const selectedPortal = location.pathname === '/login/admin' ? 'admin'
    : location.pathname === '/login/supervisor' ? 'supervisor'
      : location.pathname === '/login/worker' ? 'worker' : null
  const authenticatedRole = ['worker', 'supervisor', 'admin'].includes(profile?.role) ? profile.role : null
  const currentRoleMatchesPortal = !selectedPortal || authenticatedRole === selectedPortal
  if (user && sessionStatus === 'approved' && authFormRoute && location.pathname !== '/register' && authenticatedRole && currentRoleMatchesPortal) {
    return <Navigate to={authenticatedRole === 'admin' ? '/admin' : authenticatedRole === 'supervisor' ? '/supervisor' : '/worker'} replace/>
  }
  const notice = location.state?.notice || accessNotice
  return <Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/login/admin" element={<LoginPage portal="admin" notice={notice}/>}/>
    <Route path="/login/worker" element={<LoginPage portal="worker" notice={notice}/>}/>
    <Route path="/login/supervisor" element={<LoginPage portal="supervisor" notice={notice}/>}/>
    <Route path="/register" element={<LoginPage mode="register"/>}/>
    <Route path="/register/worker" element={<LoginPage mode="register" portal="worker"/>}/>
    <Route path="/register/supervisor" element={<LoginPage mode="register" portal="supervisor"/>}/>
    <Route path="/register/admin" element={<LoginPage mode="register" portal="admin"/>}/>
    <Route path="/pending" element={location.state?.status === 'pending' || (!user && notice.toLowerCase().includes('awaiting')) ? <PendingPage status="pending" accountType={location.state?.accountType || accessPortal}/> : <Navigate to={accessPortal === 'admin' ? '/login/admin' : accessPortal === 'supervisor' ? '/login/supervisor' : '/login/worker'} replace state={{ notice: notice || 'Sign in with your account to check its status.' }}/>} />
    <Route path="/rejected" element={location.state?.status === 'rejected' || (!user && notice.toLowerCase().includes('rejected')) ? <PendingPage status="rejected" accountType={location.state?.accountType || accessPortal}/> : <Navigate to={accessPortal === 'admin' ? '/login/admin' : accessPortal === 'supervisor' ? '/login/supervisor' : '/login/worker'} replace state={{ notice: 'Sign in to check your account status.' }}/>} />
    <Route path="/admin" element={<ProtectedRoute user={user} profile={profile} adminVerified={adminVerified} loading={loading} sessionStatus={sessionStatus} role="admin" accessNotice={accessNotice}><Shell profile={profile} onLogout={signOut}><AdminDashboard users={users} workerDirectory={workerDirectory} supervisorAssignments={supervisorAssignments} usersError={usersError} band={band} bandSamples={bandSamples} firebaseReady={isFirebaseConfigured} bandError={bandError} emergencyAlerts={emergencyAlerts} emergencyAlertsError={emergencyAlertsError} onApproval={(uid, status, profileOnly) => setWorkerApproval(uid, status, user.uid, profileOnly)} onAssignSupervisor={assignWorkerSupervisor} onProvisionWorkerProfiles={() => ensureRequestedWorkerProfiles('ashwini01@gmail.com', user.uid)} onShift={updateShift}/></Shell></ProtectedRoute>}/>
    <Route path="/worker" element={<ProtectedRoute user={user} profile={profile} adminVerified={adminVerified} loading={loading} sessionStatus={sessionStatus} role="worker" accessNotice={accessNotice}><Shell profile={profile} onLogout={signOut}><WorkerDashboard profile={profile} band={band} history={workerHistory} historyError={workerHistoryError} alerts={workerAlerts} alertsError={workerAlertsError} firebaseReady={isFirebaseConfigured} bandError={bandError} bandTime={bandTime}/></Shell></ProtectedRoute>}/>
    <Route path="/supervisor" element={<ProtectedRoute user={user} profile={profile} adminVerified={adminVerified} loading={loading} sessionStatus={sessionStatus} role="supervisor" accessNotice={accessNotice}><Shell profile={profile} onLogout={signOut}><SupervisorDashboard supervisorUid={user?.uid} supervisorEmail={user?.email || ''}/></Shell></ProtectedRoute>}/>
    <Route path="/supervisor/workers/:workerUid" element={<ProtectedRoute user={user} profile={profile} adminVerified={adminVerified} loading={loading} sessionStatus={sessionStatus} role="supervisor" accessNotice={accessNotice}><Shell profile={profile} onLogout={signOut}><SupervisorWorkerPage supervisorUid={user?.uid} supervisorEmail={user?.email || ''}/></Shell></ProtectedRoute>}/>
    <Route path="*" element={<Navigate to={user && sessionStatus === 'approved' ? (profile?.role === 'admin' ? '/admin' : profile?.role === 'supervisor' ? '/supervisor' : '/worker') : accessPortal === 'admin' && accessNotice ? '/login/admin' : accessPortal === 'supervisor' && accessNotice ? '/login/supervisor' : '/login'} replace state={{ notice: accessNotice }}/>} />
  </Routes>
}

function SupervisorWorkerPage({ supervisorUid, supervisorEmail }) {
  const { workerUid } = useParams()
  return <SupervisorDashboard supervisorUid={supervisorUid} supervisorEmail={supervisorEmail} workerUid={workerUid}/>
}
