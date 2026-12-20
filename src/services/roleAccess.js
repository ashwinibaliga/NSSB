export const APP_ROLES = ['worker', 'supervisor', 'admin']

export function normalizeRole(role) {
  return typeof role === 'string' ? role.trim().toLowerCase() : ''
}

export function canAccessRole(profile, adminVerified, role) {
  const actualRole = normalizeRole(profile?.role)
  if (!APP_ROLES.includes(actualRole) || actualRole !== role) return false
  return role === 'admin' ? adminVerified === true : adminVerified !== true
}

export function dashboardPath(role) {
  if (role === 'admin') return '/admin'
  if (role === 'supervisor') return '/supervisor'
  return '/worker'
}
