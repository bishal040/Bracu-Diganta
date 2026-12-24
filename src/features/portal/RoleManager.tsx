import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ShieldCheck, UserPlus, Search, Trash2, RefreshCw } from 'lucide-react';
import {
  OFFICIAL_SUBTEAMS,
  PORTAL_ROLE_LIST,
  ROLE_MAP,
  type PortalMemberRecord,
  type PortalRole,
  fetchPortalMembers,
  removePortalMemberRole,
  updatePortalMemberRole,
} from './roles';
import { useToast } from '../../components/ui/ToastProvider';

interface RoleManagerProps {
  user: User;
}

export const RoleManager: React.FC<RoleManagerProps> = ({ user }) => {
  const { showToast } = useToast();
  const [members, setMembers] = useState<PortalMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingEmail, setSavingEmail] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PortalRole>('ALL');

  // Add / pre-assign member form
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<PortalRole>('general_member');
  const [newSubteam, setNewSubteam] = useState('');
  const [adding, setAdding] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchPortalMembers(user);
      setMembers(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load member roles', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const handleRoleChange = async (member: PortalMemberRecord, nextRole: PortalRole) => {
    if (member.role === nextRole) return;
    setSavingEmail(member.email);
    try {
      const updated = await updatePortalMemberRole(user, {
        email: member.email,
        role: nextRole,
        name: member.name,
        subteam: member.subteam || '',
      });
      setMembers((prev) =>
        prev.map((m) => (m.email === member.email ? { ...m, ...updated } : m))
      );
      showToast(`Updated ${member.name || member.email} to ${ROLE_MAP[nextRole].label}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update role', 'error');
    } finally {
      setSavingEmail(null);
    }
  };

  const handleSubteamChange = async (member: PortalMemberRecord, nextSubteam: string) => {
    if ((member.subteam || '') === nextSubteam) return;
    setSavingEmail(member.email);
    try {
      const updated = await updatePortalMemberRole(user, {
        email: member.email,
        role: member.role,
        name: member.name,
        subteam: nextSubteam,
      });
      setMembers((prev) =>
        prev.map((m) => (m.email === member.email ? { ...m, ...updated } : m))
      );
      showToast(`Updated sub-team for ${member.name || member.email}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update sub-team', 'error');
    } finally {
      setSavingEmail(null);
    }
  };

  const handleAssignNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      showToast('Enter a valid email address.', 'error');
      return;
    }
    setAdding(true);
    try {
      const updated = await updatePortalMemberRole(user, {
        email: cleanEmail,
        role: newRole,
        name: newName.trim() || undefined,
        subteam: newSubteam,
      });
      setMembers((prev) => {
        const exists = prev.some((m) => m.email === updated.email);
        return exists
          ? prev.map((m) => (m.email === updated.email ? { ...m, ...updated } : m))
          : [updated, ...prev];
      });
      setNewEmail('');
      setNewName('');
      setNewSubteam('');
      showToast(`Assigned ${updated.email} as ${ROLE_MAP[newRole].label}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not assign role', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (email: string) => {
    if (!window.confirm(`Remove role assignment for ${email}?`)) return;
    setSavingEmail(email);
    try {
      await removePortalMemberRole(user, email);
      setMembers((prev) => prev.filter((m) => m.email !== email));
      showToast(`Removed ${email}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove member', 'error');
    } finally {
      setSavingEmail(null);
    }
  };

  const roleCounts = useMemo(() => {
    const counts: Record<PortalRole, number> = {
      super_admin: 0,
      team_lead: 0,
      sub_team_lead: 0,
      alumni: 0,
      general_member: 0,
      probational_member: 0,
    };
    for (const m of members) {
      if (counts[m.role] !== undefined) counts[m.role]++;
    }
    return counts;
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members
      .filter((m) => {
        if (roleFilter !== 'ALL' && m.role !== roleFilter) return false;
        if (!q) return true;
        return (
          m.email.toLowerCase().includes(q) ||
          (m.name || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order = PORTAL_ROLE_LIST.map((r) => r.id);
        const diff = order.indexOf(a.role) - order.indexOf(b.role);
        if (diff !== 0) return diff;
        return (a.name || a.email).localeCompare(b.name || b.email);
      });
  }, [members, searchQuery, roleFilter]);

  const myEmail = (user.email || '').trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Role Overview Pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {PORTAL_ROLE_LIST.map((roleDef) => {
          const active = roleFilter === roleDef.id;
          return (
            <button
              key={roleDef.id}
              onClick={() => setRoleFilter(active ? 'ALL' : roleDef.id)}
              className={`flex flex-col items-start gap-1 rounded-2xl border p-3.5 text-left transition ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span className={`font-mono text-[10px] font-bold uppercase tracking-wider ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                {roleDef.canAccessAdmin ? 'Admin Tier' : 'Routine Only'}
              </span>
              <span className="text-sm font-bold leading-tight">{roleDef.label}</span>
              <span className={`font-mono text-lg font-black ${active ? 'text-white' : 'text-slate-900'}`}>
                {roleCounts[roleDef.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Add / Pre-assign Member Role */}
      <form
        onSubmit={handleAssignNew}
        className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1fr_auto] sm:items-end sm:p-5"
      >
        <div className="flex flex-col gap-1">
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Member Email
          </label>
          <input
            type="email"
            required
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="member@g.bracu.ac.bd"
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Name (Optional)
          </label>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Full name"
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Sub-team
          </label>
          <select
            value={newSubteam}
            onChange={(e) => setNewSubteam(e.target.value)}
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="">All / Unassigned</option>
            {OFFICIAL_SUBTEAMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Assign Role
          </label>
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as PortalRole)}
            className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            {PORTAL_ROLE_LIST.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={adding}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-mono font-bold uppercase tracking-wider text-white transition hover:bg-blue-700 disabled:opacity-50"
        >
          <UserPlus size={15} />
          {adding ? 'Saving...' : 'Assign Role'}
        </button>
      </form>

      {/* Search & Refresh Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search members by name or email..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          {roleFilter !== 'ALL' && (
            <button
              onClick={() => setRoleFilter('ALL')}
              className="rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear filter
            </button>
          )}
          <button
            onClick={() => void loadMembers()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Member Directory Table */}
      <div className="no-scrollbar overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="py-12 text-center font-mono text-sm text-slate-500">Loading member directory...</div>
        ) : filteredMembers.length === 0 ? (
          <div className="py-12 text-center font-mono text-sm text-slate-500">No members match your filter.</div>
        ) : (
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-slate-400">Member</th>
                <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-slate-400">Sub-team</th>
                <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-slate-400">Access Tier</th>
                <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-slate-400">Role</th>
                <th className="px-4 py-3 text-right font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.map((member) => {
                const roleInfo = ROLE_MAP[member.role] || ROLE_MAP.probational_member;
                const isSelf = member.email.toLowerCase() === myEmail;
                const busy = savingEmail === member.email;
                return (
                  <tr key={member.email} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {member.photoUrl ? (
                          <img
                            src={member.photoUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="size-8 rounded-full bg-slate-200 object-cover"
                          />
                        ) : (
                          <span className="inline-flex size-8 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">
                            {(member.name || member.email).charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {member.name || 'Pending Sign-In'}
                            {isSelf && <span className="ml-1.5 font-mono text-[10px] text-blue-600">(you)</span>}
                          </p>
                          <p className="truncate font-mono text-xs text-slate-500">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={member.subteam || ''}
                        disabled={busy}
                        onChange={(e) => void handleSubteamChange(member, e.target.value)}
                        className="min-h-9 max-w-[210px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                      >
                        <option value="">Unassigned</option>
                        {OFFICIAL_SUBTEAMS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${roleInfo.badgeClass}`}
                      >
                        <ShieldCheck size={12} />
                        {roleInfo.canAccessAdmin ? 'Admin Portal' : 'Member Portal'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={member.role}
                        disabled={busy || isSelf}
                        onChange={(e) => void handleRoleChange(member, e.target.value as PortalRole)}
                        title={isSelf ? 'You cannot change your own Super Admin role here' : 'Change member role'}
                        className="min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                      >
                        {PORTAL_ROLE_LIST.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!isSelf && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemove(member.email)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
