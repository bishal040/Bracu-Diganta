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

export const OFFICIAL_SUBTEAMS = [
  'Embedded Systems Subsystem',
  'Communications & Data Handling Subsystem',
  'Mechanical Subsystem',
  'Computational Intelligence Subsystem',
  'Operations Division',
  'Outreach & Engagement Division',
  'Media & Marketing Division',
] as const;

export interface PortalMemberRecord {
  email: string;
  name?: string;
  photoUrl?: string;
  role: PortalRole;
  subteam?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export async function fetchMyPortalProfile(user: User): Promise<{
  authorized: boolean;
  role: PortalRole;
  subteam: string;
  teamMemberEmails: string[];
  isAdmin: boolean;
  isSuperAdmin: boolean;
  fromServer: boolean;
  error?: string;
}> {
  try {
    const token = await user.getIdToken();
    const res = await fetch(`${getPortalApiBaseUrl()}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      role?: PortalRole;
      subteam?: string;
      teamMemberEmails?: string[];
      isAdmin?: boolean;
      isSuperAdmin?: boolean;
      error?: string;
    };
    if (!res.ok) {
      return {
        authorized: false,
        role: 'probational_member',
        subteam: '',
        teamMemberEmails: [],
        isAdmin: false,
        isSuperAdmin: false,
        fromServer: true,
        error: data.error || `Access denied (${res.status}).`,
      };
    }
    if (data.success && data.role && ROLE_MAP[data.role]) {
      const serverIsAdmin = Boolean(data.isAdmin) && isAdminRole(data.role);
      const serverIsSuperAdmin = Boolean(data.isSuperAdmin) && isSuperAdminRole(data.role);
      return {
        authorized: true,
        role: serverIsAdmin ? data.role : isAdminRole(data.role) ? 'probational_member' : data.role,
        subteam: data.subteam || '',
        teamMemberEmails: Array.isArray(data.teamMemberEmails) ? data.teamMemberEmails : [],
        isAdmin: serverIsAdmin,
        isSuperAdmin: serverIsSuperAdmin,
        fromServer: true,
      };
    }
  } catch (err) {
    console.warn('Could not verify portal profile from backend:', err);
  }
  return {
    authorized: false,
    role: 'probational_member',
    subteam: '',
    teamMemberEmails: [],
    isAdmin: false,
    isSuperAdmin: false,
    fromServer: false,
    error: 'Could not verify portal access with the server. Please try again.',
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
  payload: { email: string; role: PortalRole; name?: string; subteam?: string }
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
