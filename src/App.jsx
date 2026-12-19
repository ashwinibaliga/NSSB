import { useEffect, useRef, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Activity, LayoutDashboard, LogOut, Menu, ShieldCheck, UserRound, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { onAuthStateChanged } from 'firebase/auth'
import { onValue, ref } from 'firebase/database'
import { auth, db, isFirebaseConfigured } from './firebase/config'
import { logout } from './services/auth'
import { createEmergencyDemoAlert, getRecentEmergencyAlerts, recordDashboardAlertDelivery, setWorkerApproval, updateShift, watchBand, watchEmergencyAlertChildren, watchUsers } from './services/database'
import { playEmergencyTone, primeEmergencyAudio } from './services/emergencySound'
import { playEmergencyAnnouncement, preloadEmergencyVoices, sarvamLanguageCode } from './services/sarvamEmergencySpeech'
import { calculateDashboardLatency } from './services/alertTiming'
import ProtectedRoute from './components/ProtectedRoute'
import Loading from './components/Loading'
import AdminDashboard from './pages/AdminDashboard'
import WorkerDashboard from './pages/WorkerDashboard'
import { LoginPage, PendingPage, RegisterPage, WorkerRegisterPage } from './pages/AuthPages'
import LanguageSwitcher from './components/LanguageSwitcher'
import VoiceButton from './components/VoiceButton'
import SarvamTtsSettings from './components/SarvamTtsSettings'

function Shell({ profile, children, onLogout }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [emergencyVoiceStatus, setEmergencyVoiceStatus] = useState('')
  const isAdmin = profile?.role === 'admin'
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
  const links = isAdmin ? [['/admin', 'Overview', LayoutDashboard]] : [['/worker', 'My safety', Activity]]
  return <div className="app-shell"><aside className={`sidebar ${open ? 'sidebar-open' : ''}`}><div className="brand"><span className="brand-icon"><ShieldCheck/></span><span>Night Shift<span className="brand-light">Safety Band</span></span><button className="icon-button mobile-close" onClick={() => setOpen(false)} aria-label={t('Close menu')}><X/></button></div><div className="workspace-label">{t('WORKSPACE')}</div><nav aria-label={t('Main navigation')}>{links.map(([to, label, Icon]) => <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18}/>{t(label)}</NavLink>)}</nav><div className="sidebar-bottom"><div className="user-mini"><span className="avatar mini-avatar"><UserRound/></span><span><strong>{profile?.name || profile?.email}</strong><small>{t(isAdmin ? 'Administrator' : 'Worker')}</small></span></div><button className="logout-button" onClick={onLogout}><LogOut size={16}/> {t('Sign out')}</button></div></aside>{open && <button className="scrim" onClick={() => setOpen(false)} aria-label={t('Close navigation')}/>}<main className="main-area"><header className="topbar"><button className="icon-button mobile-menu" onClick={() => setOpen(true)} aria-label={t('Open menu')}><Menu/></button><div className="topbar-heading"><span className="topbar-title">{t('Safety workspace')}</span><span className="topbar-subtitle">{t('Night shift operations')}</span></div><LanguageSwitcher/><details className="settings-menu"><summary>{t('Settings')}</summary><button type="button" onClick={() => window.dispatchEvent(new Event('nssb:replay-onboarding'))}>{t('Replay onboarding')}</button><TtsSettings t={t} i18n={i18n} emergencyVoiceStatus={emergencyVoiceStatus}/></details><div className="topbar-user"><span className="avatar mini-avatar"><UserRound/></span><span>{profile?.name || t('Account')}</span></div></header><div className="page-content">{children}</div></main></div>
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
  const [band, setBand] = useState(null), [bandTime, setBandTime] = useState(null), [bandError, setBandError] = useState('')
  const [emergencyAlerts, setEmergencyAlerts] = useState([]), [emergencyAlertsError, setEmergencyAlertsError] = useState('')
  const [serverTimeOffset, setServerTimeOffset] = useState(0)
  const serverTimeOffsetRef = useRef(null)
  const navigate = useNavigate(), location = useLocation()

  useEffect(() => {
    if (!isFirebaseConfigured) { setLoading(false); return undefined }
    return onAuthStateChanged(auth, current => {
      if (current && window.location.pathname === '/register/worker') {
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
      setProfile(normalizedProfile); setLoading(false)
      const isAdmin = role === 'admin'
      const isWorker = role === 'worker' && !adminValue
      const portal = role === 'admin' || adminValue ? 'admin' : 'worker'
      if (!isAdmin && !isWorker) return deny('Your account role could not be verified in Firebase. Contact your administrator.', portal)
      const approvalStatus = typeof profileValue.approvalStatus === 'string'
        ? profileValue.approvalStatus.trim().toLowerCase()
        : profileValue.approved === true ? 'approved' : 'pending'
      if (approvalStatus !== 'approved') {
        const accountType = role === 'admin' ? 'admin' : 'worker'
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
    setBand(null); setBandTime(null); setBandError('')
    if (!user || loading || sessionStatus !== 'approved') return undefined
    return watchBand(value => { setBand(value); setBandTime(value ? new Date() : null); setBandError('') }, error => { setBandError(error.message || 'Could not read band feed.'); setBand(null) })
  }, [user, loading, sessionStatus])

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
  const authFormRoute = ['/login', '/login/admin', '/login/worker', '/register', '/register/worker'].includes(location.pathname)
  if (loading && !authFormRoute) return <Loading label={t('Connecting to your workspace…')}/>
  const selectedPortal = location.pathname === '/login/admin' ? 'admin' : location.pathname === '/login/worker' ? 'worker' : null
  const currentRoleMatchesPortal = !selectedPortal || (selectedPortal === 'admin'
    ? profile?.role === 'admin' && adminVerified
    : profile?.role === 'worker' && !adminVerified)
  if (user && sessionStatus === 'approved' && authFormRoute && location.pathname !== '/register' && currentRoleMatchesPortal) {
    return <Navigate to={profile?.role === 'admin' ? '/admin' : '/worker'} replace/>
  }
  const notice = location.state?.notice || accessNotice
  return <Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="/login/admin" element={<LoginPage portal="admin" notice={notice}/>}/>
    <Route path="/login/worker" element={<LoginPage portal="worker" notice={notice}/>}/>
    <Route path="/register" element={<RegisterPage/>}/>
    <Route path="/register/worker" element={<WorkerRegisterPage/>}/>
    <Route path="/pending" element={location.state?.status === 'pending' || (!user && notice.toLowerCase().includes('awaiting')) ? <PendingPage status="pending" accountType={location.state?.accountType || accessPortal}/> : <Navigate to={accessPortal === 'admin' ? '/login/admin' : '/login/worker'} replace state={{ notice: notice || 'Sign in with your account to check its status.' }}/>} />
    <Route path="/rejected" element={location.state?.status === 'rejected' || (!user && notice.toLowerCase().includes('rejected')) ? <PendingPage status="rejected" accountType={location.state?.accountType || accessPortal}/> : <Navigate to={accessPortal === 'admin' ? '/login/admin' : '/login/worker'} replace state={{ notice: 'Sign in to check your account status.' }}/>} />
    <Route path="/admin" element={<ProtectedRoute user={user} profile={profile} adminVerified={adminVerified} loading={loading} sessionStatus={sessionStatus} role="admin" accessNotice={accessNotice}><Shell profile={profile} onLogout={signOut}><AdminDashboard users={users} usersError={usersError} band={band} firebaseReady={isFirebaseConfigured} bandError={bandError} emergencyAlerts={emergencyAlerts} emergencyAlertsError={emergencyAlertsError} serverTimeOffset={serverTimeOffset} onDemoAlert={createEmergencyDemoAlert} onApproval={(uid, status) => setWorkerApproval(uid, status, user.uid)} onShift={updateShift}/></Shell></ProtectedRoute>}/>
    <Route path="/worker" element={<ProtectedRoute user={user} profile={profile} adminVerified={adminVerified} loading={loading} sessionStatus={sessionStatus} role="worker" accessNotice={accessNotice}><Shell profile={profile} onLogout={signOut}><WorkerDashboard profile={profile} band={band} firebaseReady={isFirebaseConfigured} bandError={bandError} bandTime={bandTime}/></Shell></ProtectedRoute>}/>
    <Route path="*" element={<Navigate to={user && sessionStatus === 'approved' ? (profile?.role === 'admin' ? '/admin' : '/worker') : accessPortal === 'admin' && accessNotice ? '/login/admin' : '/login'} replace state={{ notice: accessNotice }}/>} />
  </Routes>
}
