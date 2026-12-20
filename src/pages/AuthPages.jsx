import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import AuthLayout from '../layouts/AuthLayout'
import { loginAdmin, loginSupervisor, loginWorker, registerPortalAccount, resetPassword } from '../services/auth'

export function LoginPage({ portal, mode = 'login' }) {
  const { t } = useTranslation()
  const [selectedRole, setSelectedRole] = useState(portal || 'worker')
  const [activeMode, setActiveMode] = useState(mode)
  const [values, setValues] = useState({ name: '', email: '', password: '', age: '', supervisorCode: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(''), [errorDetails, setErrorDetails] = useState(null)
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false)
  const [forgotPassword, setForgotPassword] = useState(false)
  const navigate = useNavigate(), location = useLocation()
  useEffect(() => {
    if (portal) setSelectedRole(portal)
  }, [portal])
  const roleLabel = selectedRole === 'admin' ? 'Admin' : selectedRole === 'supervisor' ? 'Supervisor' : 'Worker'
  const onChange = event => setValues(current => ({ ...current, [event.target.name]: event.target.value }))

  async function submit(event) {
    event.preventDefault()
    setBusy(true); setError(''); setErrorDetails(null); setMessage('')
    try {
      if (forgotPassword) {
        await resetPassword(values.email)
        setMessage('Password reset email sent. Check your inbox.')
        return
      }
      if (activeMode === 'register') {
        const result = await registerPortalAccount({ ...values, role: selectedRole })
        if (result.status === 'approved') {
          navigate(`/login/${selectedRole}`, { replace: true, state: { notice: 'Account already approved. Please sign in.' } })
          return
        }
        navigate('/pending', { replace: true, state: { status: 'pending', accountType: selectedRole } })
        return
      }
      if (selectedRole === 'admin') { await loginAdmin(values.email, values.password); navigate('/admin', { replace: true }) }
      else if (selectedRole === 'supervisor') { await loginSupervisor(values.email, values.password); navigate('/supervisor', { replace: true }) }
      else { await loginWorker(values.email, values.password); navigate('/worker', { replace: true }) }
    } catch (err) {
      if (err.code === 'auth/admin-pending' || err.code === 'auth/worker-pending' || err.code === 'auth/supervisor-pending') navigate('/pending', { replace: true, state: { status: 'pending', accountType: selectedRole } })
      else if (err.code === 'auth/admin-rejected' || err.code === 'auth/worker-rejected' || err.code === 'auth/supervisor-rejected') navigate('/rejected', { replace: true, state: { status: 'rejected', accountType: selectedRole } })
      else {
        setError(t(authErrorMessage(err)))
        setErrorDetails({
          code: err.code || 'unknown',
          causeCode: err.details?.causeCode,
          stage: err.details?.stage,
        })
      }
    } finally { setBusy(false) }
  }
  const registration = activeMode === 'register' && !forgotPassword
  const submitLabel = forgotPassword ? 'Send reset link' : registration ? 'Create account' : 'Sign in'
  const notice = location.state?.notice
  return <AuthLayout>
    <div className="auth-mobile-brand"><ShieldCheck/> Night Shift Safety Band</div>
    <div className="auth-heading">
      <p className="eyebrow">{t('SECURE WORKSPACE ACCESS')}</p>
      <h2>{t(forgotPassword ? 'Forgot Password' : registration ? 'Create your NSSB account' : 'Sign in to NSSB')}</h2>
      <p className="muted">{t(registration ? 'Register as a Worker, Supervisor, or Admin.' : 'Choose your portal and use your email and password.')}</p>
    </div>
    {notice && <div className="success-notice" role="status">{t(notice)}</div>}
    {!forgotPassword && <div className="auth-mode-tabs" role="tablist" aria-label={t('Login or register')}>
      <button type="button" role="tab" aria-selected={!registration} className={!registration ? 'active' : ''} onClick={() => { setActiveMode('login'); setError(''); setMessage('') }}>{t('Login')}</button>
      <button type="button" role="tab" aria-selected={registration} className={registration ? 'active' : ''} onClick={() => { setActiveMode('register'); setError(''); setMessage('') }}>{t('Register')}</button>
    </div>}
    {message && <div className="success-notice" role="status">{t(message)}</div>}
    <form className="auth-form" onSubmit={submit}>
      {!forgotPassword && <label>{t('Portal')}
        <select value={selectedRole} onChange={event => { setSelectedRole(event.target.value); setError(''); setMessage('') }}>
          <option value="worker">{t('Worker')}</option>
          <option value="supervisor">{t('Supervisor')}</option>
          <option value="admin">{t('Admin')}</option>
        </select>
      </label>}
      {registration && <label>{t('Full Name')}<input autoComplete="name" name="name" value={values.name} onChange={onChange} placeholder={t('Your full name')} required/></label>}
      <label>{t('Email')}<input autoComplete="email" type="email" name="email" value={values.email} onChange={onChange} placeholder="you@example.com" required/></label>
      {!forgotPassword && <label>{t('Password')}<span className="password-field"><input autoComplete={registration ? 'new-password' : 'current-password'} type={showPassword ? 'text' : 'password'} name="password" value={values.password} onChange={onChange} placeholder={t(registration ? 'At least 6 characters' : 'Your password')} minLength={registration ? 6 : undefined} required/><button className="password-visibility" type="button" onClick={() => setShowPassword(value => !value)} aria-label={t(showPassword ? 'Hide password' : 'Show password')} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>}
      {registration && selectedRole === 'worker' && <label>{t('Age')}<input type="number" name="age" min="1" max="120" value={values.age} onChange={onChange} placeholder={t('Your age')} required/></label>}
      {registration && selectedRole === 'worker' && <label>{t('Supervisor Joining Code')}<input autoComplete="off" name="supervisorCode" value={values.supervisorCode} onChange={onChange} placeholder="NSSB-XXXXXXXX" required/></label>}
      {error && <div className="error-box" role="alert">
        <span>{t(error)}</span>
        {errorDetails && <small className="auth-error-details">
          {t('Firebase error code:')} <code>{errorDetails.code}</code>
          {errorDetails.causeCode && <> · {t('Backend code:')} <code>{errorDetails.causeCode}</code></>}
          {errorDetails.stage && <> · {t('Registration stage:')} <code>{errorDetails.stage}</code></>}
        </small>}
      </div>}
      <button className="button primary full" disabled={busy}>{busy ? t(forgotPassword ? 'Sending reset email…' : registration ? 'Creating account…' : 'Verifying account…') : t(submitLabel)}{!busy && <ArrowRight size={17}/>}</button>
    </form>
    {forgotPassword ? <p className="auth-switch"><button type="button" className="text-button" onClick={() => { setForgotPassword(false); setError(''); setMessage('') }}>{t('Back to Login')}</button></p>
      : !registration && <p className="auth-switch"><button type="button" className="text-button" onClick={() => { setForgotPassword(true); setMessage(''); setError('') }}>{t('Forgot Password')}</button></p>}
    {registration && selectedRole === 'admin' && <p className="auth-security"><ShieldCheck size={15}/>{t('Admin access stays blocked until Firebase approval.')}</p>}
    {registration && selectedRole === 'supervisor' && <p className="auth-security"><ShieldCheck size={15}/>{t('Supervisor access and joining code remain pending until Admin approval.')}</p>}
    {registration && selectedRole === 'worker' && <p className="auth-security"><ShieldCheck size={15}/>{t('Worker access remains pending until Admin approval.')}</p>}
  </AuthLayout>
}

export function PendingPage({ status = 'pending', accountType }) {
  const { t } = useTranslation()
  const adminRequest = accountType === 'admin', supervisorRequest = accountType === 'supervisor', rejected = status === 'rejected'
  const accountLabel = adminRequest ? 'Admin' : supervisorRequest ? 'Supervisor' : 'worker'
  const message = rejected ? 'Your registration was rejected. Contact an authorized administrator for help.' : `Your ${accountLabel} account is awaiting approval. Dashboard access remains disabled until it is approved.`
  const loginPath = adminRequest ? '/login/admin' : supervisorRequest ? '/login/supervisor' : '/login/worker'
  const loginLabel = adminRequest ? 'Return to Admin Login' : supervisorRequest ? 'Return to Supervisor Login' : 'Return to Worker Login'
  return <AuthLayout><div className="auth-mobile-brand"><ShieldCheck/> Night Shift Safety Band</div><div className="auth-heading"><p className="eyebrow">{t('ACCOUNT STATUS')}</p><h2>{t(rejected ? 'Registration rejected' : 'Waiting for admin approval')}</h2><p className="muted">{t(message)}</p></div><div className="pending-panel"><ShieldCheck/><div><strong>{t(rejected ? 'Access denied' : 'Approval pending')}</strong><p>{t(rejected ? 'Contact your workplace administrator if you believe this is a mistake.' : 'You can return to login after an authorized Admin approves your request.')}</p></div></div><Link className="button secondary full" to={loginPath}>{t(loginLabel)}</Link></AuthLayout>
}

function authErrorMessage(error) {
  const messages = {
    'auth/invalid-email': 'Enter a valid Gmail address.', 'auth/user-not-found': 'No account was found for this Gmail address.',
    'auth/wrong-password': 'The password is incorrect.', 'auth/invalid-credential': 'The Gmail or password is incorrect. Check both and try again.',
    'auth/invalid-login-credentials': 'The Gmail or password is incorrect. Check both and try again.', 'auth/email-already-in-use': 'An account already exists for this Gmail address. Use Admin Login instead.',
    'auth/weak-password': 'Choose a password with at least 6 characters.', 'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
    'auth/network-request-failed': 'Could not connect to Firebase. Check your internet connection and retry.', 'auth/operation-not-allowed': 'Email and password sign-in is not enabled in Firebase Authentication.',
    'auth/api-key-not-valid': 'Firebase rejected the API key. Check VITE_FIREBASE_API_KEY and confirm it belongs to this Firebase project.', 'auth/invalid-api-key': 'Firebase rejected the API key. Check VITE_FIREBASE_API_KEY and confirm it belongs to this Firebase project.',
    'firebase/configuration-error': 'Firebase Authentication, Realtime Database, or Cloud Functions is not configured. Check the Firebase environment settings.',
    PERMISSION_DENIED: 'Firebase could not read this account profile. Check the Realtime Database rules.', permission_denied: 'Firebase could not read this account profile. Check the Realtime Database rules.',
  }
  return messages[error.code] || (error.code?.startsWith('auth/')
    ? `Firebase Authentication error: ${error.message || 'No additional message was provided.'}`
    : error.message || 'Could not complete the request. Check your connection and try again.')
}
