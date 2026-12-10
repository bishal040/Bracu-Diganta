import type { User } from 'firebase/auth';

export type PortalRole =
  | 'super_admin'
  | 'team_lead'
  | 'sub_team_lead'
  | 'alumni'
  | 'general_member'
  | 'probational_member';

export interface RoleDefinition {
  id: PortalRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  canAccessAdmin: boolean;
  canManageRoles: boolean;
}

export const PORTAL_ROLE_LIST: RoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Full access: manage member roles, recruitment applications, blog CMS, and team routines.',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    canAccessAdmin: true,
    canManageRoles: true,
  },
  {
    id: 'team_lead',
    label: 'Team Lead',
    shortLabel: 'Team Lead',
    description: 'Admin access: manage recruitment applications, blog CMS, and team routines.',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    canAccessAdmin: true,
    canManageRoles: false,
  },
  {
    id: 'sub_team_lead',
    label: 'Sub Team Lead',
    shortLabel: 'Sub Team Lead',
    description: 'Member access: set class routine and check team free time slots.',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    canAccessAdmin: false,
    canManageRoles: false,
  },
  {
    id: 'alumni',
    label: 'Alumni',
    shortLabel: 'Alumni',
    description: 'Member access: set routine and view team free time availability.',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    canAccessAdmin: false,
    canManageRoles: false,
  },
  {
    id: 'general_member',
    label: 'General Member',
    shortLabel: 'General Member',
    description: 'Member access: set class routine and check team free time.',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    canAccessAdmin: false,
    canManageRoles: false,
  },
  {
    id: 'probational_member',
    label: 'Probational Member',
    shortLabel: 'Probational',
    description: 'Member access: set class routine and check team free time.',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    canAccessAdmin: false,
    canManageRoles: false,
  },
];

export const ROLE_MAP: Record<PortalRole, RoleDefinition> = PORTAL_ROLE_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PortalRole, RoleDefinition>
);

const DEFAULT_SUPER_ADMINS = new Set([
  'istiak.ahmmed.bishal@g.bracu.ac.bd',
  'bracudiganta@gmail.com',
  'istiakbishal040@gmail.com',
]);

const DEFAULT_TEAM_LEADS = new Set([
  'mountashiourtasnim@gmail.com',
  'hasna.hena.jui@g.bracu.ac.bd',
  'chironjeet.joy@bracu.ac.bd',
  'md.mountashiour.rahman@g.bracu.ac.bd',
  'tanvir.ahmed.tonmoy@g.bracu.ac.bd',
  'atib.mohammad@bracu.ac.bd',
]);

export function getSeedRoleForEmail(email?: string | null): PortalRole {
  const clean = (email || '').trim().toLowerCase();
  if (DEFAULT_SUPER_ADMINS.has(clean)) return 'super_admin';
  if (DEFAULT_TEAM_LEADS.has(clean)) return 'team_lead';
  return 'probational_member';
}

export function isAdminRole(role: PortalRole): boolean {
  return ROLE_MAP[role]?.canAccessAdmin ?? false;
}

export function isSuperAdminRole(role: PortalRole): boolean {
  return ROLE_MAP[role]?.canManageRoles ?? false;
}

export function getPortalApiBaseUrl(): string {
  const careersUrl = import.meta.env.VITE_CAREERS_API_URL || '';
  if (careersUrl.includes('/api/careers')) {
    return careersUrl.replace('/api/careers', '/api/portal');
  }
  const contactUrl = import.meta.env.VITE_API_URL || '';
  if (contactUrl.includes('/api/contact')) {
    return contactUrl.replace('/api/contact', '/api/portal');
  }
  return 'http://localhost:5001/api/portal';
}

export function getCareersApiUrl(): string {
  return import.meta.env.VITE_CAREERS_API_URL || 'http://localhost:5001/api/careers';
}

export interface PortalMemberRecord {
  email: string;
  name?: string;
  photoUrl?: string;
  role: PortalRole;
  updatedBy?: string;
  updatedAt?: string;
}

export async function fetchMyPortalProfile(user: User): Promise<{
  role: PortalRole;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  fromServer: boolean;
}> {
  const fallbackRole = getSeedRoleForEmail(user.email);
  try {
    const token = await user.getIdToken();
    const res = await fetch(`${getPortalApiBaseUrl()}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      success?: boolean;
      role?: PortalRole;
      isAdmin?: boolean;
      isSuperAdmin?: boolean;
    };
    if (data.success && data.role && ROLE_MAP[data.role]) {
      return {
        role: data.role,
        isAdmin: Boolean(data.isAdmin),
        isSuperAdmin: Boolean(data.isSuperAdmin),
        fromServer: true,
      };
    }
  } catch (err) {
    console.warn('Using fallback portal role resolution:', err);
  }
  return {
    role: fallbackRole,
    isAdmin: isAdminRole(fallbackRole),
    isSuperAdmin: isSuperAdminRole(fallbackRole),
    fromServer: false,
  };
}

export async function fetchPortalMembers(user: User): Promise<PortalMemberRecord[]> {
  const token = await user.getIdToken();
  const res = await fetch(`${getPortalApiBaseUrl()}/members`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as { success?: boolean; members?: PortalMemberRecord[]; error?: string };
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Failed to load member roles');
  }
  return data.members || [];
}

export async function updatePortalMemberRole(
  user: User,
  payload: { email: string; role: PortalRole; name?: string }
): Promise<PortalMemberRecord> {
  const token = await user.getIdToken();
  const res = await fetch(`${getPortalApiBaseUrl()}/members/role`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { success?: boolean; member?: PortalMemberRecord; error?: string };
  if (!res.ok || !data.success || !data.member) {
    throw new Error(data.error || 'Failed to update role');
  }
  return data.member;
}

export async function removePortalMemberRole(user: User, email: string): Promise<void> {
  const token = await user.getIdToken();
  const res = await fetch(`${getPortalApiBaseUrl()}/members/${encodeURIComponent(email)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to remove member role');
  }
}
