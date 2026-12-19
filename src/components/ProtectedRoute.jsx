import { Navigate } from 'react-router-dom'
import Loading from './Loading'
import { useTranslation } from 'react-i18next'
export default function ProtectedRoute({ user, profile, adminVerified, loading, sessionStatus, role, accessNotice, children }) {
  const { t } = useTranslation()
  if (loading || sessionStatus === 'checking') return <Loading label="Verifying account access…"/>
  if (!user) {
    if (accessNotice?.toLowerCase().includes('rejected')) return <Navigate to="/rejected" replace state={{ status: 'rejected', accountType: role }}/>
    if (accessNotice?.toLowerCase().includes('awaiting')) return <Navigate to="/pending" replace state={{ status: 'pending', accountType: role }}/>
    return <Navigate to={role === 'admin' ? '/login/admin' : '/login/worker'} replace state={{ notice: accessNotice }}/>
  }
  const isAdmin = profile?.role === 'admin' && adminVerified
  const isWorker = profile?.role === 'worker' && !adminVerified
  if (sessionStatus !== 'approved') return <Loading label="Updating account access…"/>
  if (role === 'admin' && !isAdmin) return <Navigate to={isWorker ? '/worker' : '/login/admin'} replace/>
  if (role === 'worker' && !isWorker) return <Navigate to={isAdmin ? '/admin' : '/login/worker'} replace/>
  return children
}
