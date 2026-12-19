import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, ShieldCheck, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import AuthLayout from '../layouts/AuthLayout'
import { loginAdmin, loginWorker, registerAdmin, registerWorker } from '../services/auth'

export function LoginPage({ portal }) {
  const { t } = useTranslation()
  if (!portal) return <AuthLayout><div className="auth-mobile-brand"><ShieldCheck/> Night Shift Safety Band</div><div className="auth-heading"><p className="eyebrow">{t('SECURE WORKSPACE ACCESS')}</p><h2>{t('Choose your login')}</h2><p className="muted">{t('Select the portal for your account.')}</p></div><div className="portal-options"><Link className="portal-option" to="/login/admin"><span className="portal-icon"><ShieldCheck/></span><span><strong>{t('Admin Login')}</strong><small>{t('Admin registration and sign in')}</small></span><ArrowRight size={17}/></Link><Link className="portal-option" to="/login/worker"><span className="portal-icon"><UserRound/></span><span><strong>{t('Worker Login')}</strong><small>{t('Sign in with your Worker Gmail and password')}</small></span><ArrowRight size={17}/></Link></div></AuthLayout>
  return <PortalLogin portal={portal}/>
}

function PortalLogin({ portal }) {
  const { t } = useTranslation()
  const isAdmin = portal === 'admin'
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const navigate = useNavigate(), location = useLocation()
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (isAdmin) { await loginAdmin(email, password); navigate('/admin', { replace: true }) }
      else { await loginWorker(email, password); navigate('/worker', { replace: true }) }
    } catch (err) {
      if (isAdmin) console.error('[NSSB] Admin login failed', { code: err.code || 'unknown', message: err.message || 'No error message provided by Firebase.', customData: err.customData })
      if (err.code === 'auth/admin-pending' || err.code === 'auth/worker-pending') navigate('/pending', { replace: true, state: { status: 'pending', accountType: isAdmin ? 'admin' : 'worker' } })
      else if (err.code === 'auth/admin-rejected' || err.code === 'auth/worker-rejected') navigate('/rejected', { replace: true, state: { status: 'rejected', accountType: isAdmin ? 'admin' : 'worker' } })
      else setError(t(authErrorMessage(err)))
    } finally { setBusy(false) }
  }
  return <AuthLayout><div className="auth-mobile-brand"><ShieldCheck/> Night Shift Safety Band</div><div className="auth-heading"><p className="eyebrow">{t(isAdmin ? 'ADMINISTRATOR ACCESS' : 'WORKER ACCESS')}</p><h2>{t(isAdmin ? 'Admin Login' : 'Worker Login')}</h2><p className="muted">{t(isAdmin ? 'Sign in with your approved Admin Gmail and password.' : 'Sign in with your Worker Gmail and password.')}</p></div>{location.state?.notice && <div className="success-notice" role="status">{t(location.state.notice)}</div>}<form className="auth-form" onSubmit={submit}><label>{t('Gmail')}<input autoComplete="email" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@gmail.com" required/></label><label>{t('Password')}<span className="password-field"><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} placeholder={t('Your password')} required/><button className="password-visibility" type="button" onClick={() => setShowPassword(value => !value)} aria-label={t(showPassword ? 'Hide password' : 'Show password')} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>{error && <div className="error-box" role="alert">{error}</div>}<button className="button primary full" disabled={busy}>{busy ? t('Verifying account…') : t('Sign in')}{!busy && <ArrowRight size={17}/>}</button></form>{isAdmin ? <p className="auth-switch">{t('Need an Admin account?')} <Link to="/register">{t('Request Admin registration')}</Link></p> : <p className="auth-switch">{t('New Worker?')} <Link to="/register/worker">{t('Register')}</Link></p>}<p className="portal-back"><Link to="/login">{t('Choose a different portal')}</Link></p><p className="auth-security"><ShieldCheck size={15}/> {t(isAdmin ? 'Firebase verifies the Admin role and approval status.' : 'Firebase verifies your Worker role and approval status.')}</p></AuthLayout>
}

export function RegisterPage() {
  const { t } = useTranslation()
  const [values, setValues] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [showPassword, setShowPassword] = useState(false), [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const change = event => setValues({ ...values, [event.target.name]: event.target.value })
  async function submit(event) {
    event.preventDefault(); setError('')
    if (values.password !== values.confirmPassword) { setError(t('Passwords do not match.')); return }
    setBusy(true)
    try { await registerAdmin(values); navigate('/pending', { replace: true, state: { status: 'pending', accountType: 'admin' } }) }
    catch (err) { setError(t(authErrorMessage(err))) }
    finally { setBusy(false) }
  }
  return <AuthLayout><div className="auth-mobile-brand"><ShieldCheck/> Night Shift Safety Band</div><div className="auth-heading"><p className="eyebrow">{t('ADMIN REGISTRATION')}</p><h2>{t('Request an Admin account')}</h2><p className="muted">{t('An existing authorized Admin or project owner must approve your request.')}</p></div><form className="auth-form" onSubmit={submit}><label>{t('Full Name')}<input autoComplete="name" name="name" value={values.name} onChange={change} placeholder={t('Your full name')} required/></label><label>{t('Gmail')}<input autoComplete="email" type="email" name="email" value={values.email} onChange={change} placeholder="you@gmail.com" required/></label><label>{t('Password')}<span className="password-field"><input autoComplete="new-password" type={showPassword ? 'text' : 'password'} name="password" value={values.password} onChange={change} placeholder={t('At least 6 characters')} minLength={6} required/><button className="password-visibility" type="button" onClick={() => setShowPassword(value => !value)} aria-label={t(showPassword ? 'Hide password' : 'Show password')}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label><label>{t('Confirm Password')}<span className="password-field"><input autoComplete="new-password" type={showConfirm ? 'text' : 'password'} name="confirmPassword" value={values.confirmPassword} onChange={change} placeholder={t('Enter the password again')} required/><button className="password-visibility" type="button" onClick={() => setShowConfirm(value => !value)} aria-label={t(showConfirm ? 'Hide confirmation password' : 'Show confirmation password')}>{showConfirm ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>{error && <div className="error-box" role="alert">{error}</div>}<button className="button primary full" disabled={busy}>{busy ? t('Submitting registration…') : t('Request Admin registration')}{!busy && <ArrowRight size={17}/>}</button></form><p className="auth-switch">{t('Already registered?')} <Link to="/login/admin">{t('Admin Login')}</Link></p><p className="auth-security"><ShieldCheck size={15}/> {t('Admin access stays blocked until Firebase approval.')}</p></AuthLayout>
}

export function WorkerRegisterPage() {
  const { t } = useTranslation()
  const [values, setValues] = useState({ name: '', age: '', email: '', password: '' })
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const change = event => setValues({ ...values, [event.target.name]: event.target.value })
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true)
    try { await registerWorker(values); navigate('/pending', { replace: true, state: { status: 'pending', accountType: 'worker' } }) }
    catch (err) { setError(t(authErrorMessage(err))) }
    finally { setBusy(false) }
  }
  return <AuthLayout><div className="auth-mobile-brand"><ShieldCheck/> Night Shift Safety Band</div><div className="auth-heading"><p className="eyebrow">{t('WORKER REGISTRATION')}</p><h2>{t('Create a Worker account')}</h2><p className="muted">{t('Your account will be available after an Admin approves it.')}</p></div><form className="auth-form" onSubmit={submit}><label>{t('Full Name')}<input autoComplete="name" name="name" value={values.name} onChange={change} placeholder={t('Your full name')} required/></label><label>{t('Worker Age')}<input type="number" name="age" min="1" max="120" value={values.age} onChange={change} placeholder={t('Your age')} required/></label><label>{t('Gmail')}<input autoComplete="email" type="email" name="email" value={values.email} onChange={change} placeholder="you@gmail.com" required/></label><label>{t('Password')}<input autoComplete="new-password" type="password" name="password" value={values.password} onChange={change} placeholder={t('At least 6 characters')} minLength={6} required/></label>{error && <div className="error-box" role="alert">{error}</div>}<button className="button primary full" disabled={busy}>{busy ? t('Creating account…') : t('Register')}{!busy && <ArrowRight size={17}/>}</button></form><p className="auth-switch">{t('Already registered?')} <Link to="/login/worker">{t('Worker Login')}</Link></p><p className="auth-security"><ShieldCheck size={15}/> {t('New Worker accounts remain pending until Admin approval.')}</p></AuthLayout>
}

export function PendingPage({ status = 'pending', accountType }) {
  const { t } = useTranslation()
  const adminRequest = accountType === 'admin', rejected = status === 'rejected'
  const message = rejected ? 'Your registration was rejected. Contact an authorized administrator for help.' : adminRequest ? 'Your Admin registration is awaiting approval. Dashboard access remains disabled until it is approved.' : 'Your worker account is awaiting approval. Dashboard access remains disabled until it is approved.'
  return <AuthLayout><div className="auth-mobile-brand"><ShieldCheck/> Night Shift Safety Band</div><div className="auth-heading"><p className="eyebrow">{t('ACCOUNT STATUS')}</p><h2>{t(rejected ? 'Registration rejected' : 'Waiting for admin approval')}</h2><p className="muted">{t(message)}</p></div><div className="pending-panel"><ShieldCheck/><div><strong>{t(rejected ? 'Access denied' : 'Approval pending')}</strong><p>{t(rejected ? 'Contact your workplace administrator if you believe this is a mistake.' : 'You can return to login after an authorized Admin approves your request.')}</p></div></div><Link className="button secondary full" to={adminRequest ? '/login/admin' : '/login/worker'}>{t(adminRequest ? 'Return to Admin Login' : 'Return to Worker Login')}</Link></AuthLayout>
}

function authErrorMessage(error) {
  const messages = {
    'auth/invalid-email': 'Enter a valid Gmail address.', 'auth/user-not-found': 'No account was found for this Gmail address.',
    'auth/wrong-password': 'The password is incorrect.', 'auth/invalid-credential': 'The Gmail or password is incorrect. Check both and try again.',
    'auth/invalid-login-credentials': 'The Gmail or password is incorrect. Check both and try again.', 'auth/email-already-in-use': 'An account already exists for this Gmail address. Use Admin Login instead.',
    'auth/weak-password': 'Choose a password with at least 6 characters.', 'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
    'auth/network-request-failed': 'Could not connect to Firebase. Check your internet connection and retry.', 'auth/operation-not-allowed': 'Email and password sign-in is not enabled in Firebase Authentication.',
    'auth/api-key-not-valid': 'Firebase rejected the API key. Check VITE_FIREBASE_API_KEY and confirm it belongs to this Firebase project.', 'auth/invalid-api-key': 'Firebase rejected the API key. Check VITE_FIREBASE_API_KEY and confirm it belongs to this Firebase project.',
    PERMISSION_DENIED: 'Firebase could not read this account profile. Check the Realtime Database rules.', permission_denied: 'Firebase could not read this account profile. Check the Realtime Database rules.',
  }
  return messages[error.code] || (error.code?.startsWith('auth/') ? `Firebase Authentication error (${error.code}): ${error.message || 'No additional message was provided.'}` : error.message || 'Could not complete the request. Check your connection and try again.')
}
