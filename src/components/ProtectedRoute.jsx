import { Navigate } from 'react-router-dom'
import Loading from './Loading'
import { useTranslation } from 'react-i18next'
import { canAccessRole, dashboardPath } from '../services/roleAccess'

export default function ProtectedRoute({ user, profile, adminVerified, loading, sessionStatus, role, accessNotice, children }) {
  const { t } = useTranslation()
  if (loading || sessionStatus === 'checking') return <Loading label="Verifying account access…"/>
  if (!user) {
    if (accessNotice?.toLowerCase().includes('rejected')) return <Navigate to="/rejected" replace state={{ status: 'rejected', accountType: role }}/>
    if (accessNotice?.toLowerCase().includes('awaiting')) return <Navigate to="/pending" replace state={{ status: 'pending', accountType: role }}/>
    return <Navigate to={role === 'admin' ? '/login/admin' : role === 'supervisor' ? '/login/supervisor' : '/login/worker'} replace state={{ notice: accessNotice }}/>
  }
  if (sessionStatus !== 'approved') return <Loading label="Updating account access…"/>
  if (!canAccessRole(profile, adminVerified, role)) {
    const actualRole = ['worker', 'supervisor', 'admin'].includes(profile?.role) ? profile.role : null
    return <Navigate to={actualRole ? dashboardPath(actualRole) : '/login'} replace/>
  }
  return children
}
