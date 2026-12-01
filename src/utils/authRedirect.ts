import type { UserProfile } from '../types/marketplace';

export type DashboardPath = '/admin' | '/seller';

export function getUserDashboardPath(
  user: UserProfile | null | undefined,
): DashboardPath | null {
  if (!user) return null;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  if (roles.includes('admin') || roles.includes('root_admin')) {
    return '/admin';
  }
  if (
    user.store?.status === 'approved' ||
    user.store?.status === 'suspended'
  ) {
    return '/seller';
  }
  if (roles.includes('store_owner') && !user.store) {
    return '/seller';
  }
  return null;
}
