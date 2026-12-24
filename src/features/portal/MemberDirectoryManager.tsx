import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Users,
  Copy,
  Check,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Download,
  Trash2,
  ExternalLink,
  Phone,
  Mail,
} from 'lucide-react';
import { getPortalApiBaseUrl, PORTAL_ROLE_LIST, type PortalRole } from './roles';
import { useToast } from '../../components/ui/ToastProvider';

type DirectoryStatus = 'pending' | 'approved' | 'rejected';

interface MemberDirectoryEntry {
  _id: string;
  fullName: string;
  studentId: string;
  gsuiteEmail: string;
  gmail: string;
  phoneNumber: string;
  subteam?: string;
  status: DirectoryStatus;
  assignedRole: PortalRole;
  reviewedBy?: string;
  reviewedAt?: string | null;
  createdAt: string;
}

interface MemberDirectoryManagerProps {
  user: User;
  isSuperAdmin: boolean;
}

export const MemberDirectoryManager: React.FC<MemberDirectoryManagerProps> = ({
  user,
  isSuperAdmin,
}) => {
  const { showToast } = useToast();
  const apiBase = getPortalApiBaseUrl();

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<MemberDirectoryEntry[]>([]);
  const [canEdit, setCanEdit] = useState(isSuperAdmin);
  const [canChangeRoles, setCanChangeRoles] = useState(isSuperAdmin);
  const [canDelete, setCanDelete] = useState(isSuperAdmin);
  const [memberSubteam, setMemberSubteam] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DirectoryStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleDrafts, setRoleDrafts] = useState<Record<string, PortalRole>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const registrationUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/member-register`
      : 'https://bracudiganta.com/member-register';

  const loadEntries = useCallback(async () => {
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/member-directory`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const list: MemberDirectoryEntry[] = data.entries || [];
        setEntries(list);
        if (typeof data.canEdit === 'boolean') setCanEdit(data.canEdit);
        if (typeof data.canChangeRoles === 'boolean') setCanChangeRoles(data.canChangeRoles);
        if (typeof data.canDelete === 'boolean') setCanDelete(data.canDelete);
        if (typeof data.memberSubteam === 'string') setMemberSubteam(data.memberSubteam);
        const drafts: Record<string, PortalRole> = {};
        for (const item of list) {
          drafts[item._id] = item.assignedRole || 'general_member';
        }
        setRoleDrafts(drafts);
      } else {
        showToast(data.error || 'Could not load member directory.', 'error');
      }
    } catch (err) {
      console.error('Failed to load member directory:', err);
      showToast('Failed to reach server for member directory.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiBase, user, showToast]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopiedLink(true);
      showToast('Registration link copied! Share it with existing members.', 'success');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast('Could not copy automatically. Copy the link from the box.', 'error');
    }
  };

  const handleReview = async (entry: MemberDirectoryEntry, status: DirectoryStatus) => {
    setBusyId(entry._id);
    const chosenRole = roleDrafts[entry._id] || entry.assignedRole || 'general_member';
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/member-directory/${entry._id}/review`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status, assignedRole: chosenRole }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.entry) {
        setEntries((prev) => prev.map((e) => (e._id === entry._id ? data.entry : e)));
        showToast(
          status === 'approved'
            ? `${entry.fullName} approved! Added to Portal & Announcement mailing list.`
            : status === 'rejected'
              ? `${entry.fullName} marked as rejected.`
              : 'Status updated.',
          'success'
        );
      } else {
        showToast(data.error || 'Failed to update member status.', 'error');
      }
    } catch (err) {
      console.error('Error reviewing member entry:', err);
      showToast('Failed to update member status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/member-directory/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEntries((prev) => prev.filter((e) => e._id !== id));
        showToast('Entry removed.', 'success');
      } else {
        showToast(data.error || 'Failed to delete entry.', 'error');
      }
    } catch (err) {
      console.error('Failed to delete member directory entry:', err);
      showToast('Failed to delete entry.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const assignableRoles = PORTAL_ROLE_LIST.filter(
    (r) => canChangeRoles || r.id === 'general_member' || r.id === 'probational_member'
  );

  const pendingCount = entries.filter((e) => e.status === 'pending').length;
  const approvedCount = entries.filter((e) => e.status === 'approved').length;
  const rejectedCount = entries.filter((e) => e.status === 'rejected').length;

  const filtered = entries.filter((e) => {
    if (statusFilter !== 'all' && e.status !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      e.fullName.toLowerCase().includes(q) ||
      e.studentId.toLowerCase().includes(q) ||
      e.gsuiteEmail.toLowerCase().includes(q) ||
      e.gmail.toLowerCase().includes(q) ||
      e.phoneNumber.toLowerCase().includes(q) ||
      (e.subteam || '').toLowerCase().includes(q)
    );
  });

  const exportCSV = () => {
    const headers = [
      'Name',
      'Student ID',
      'BRACU G-Suite',
      'Personal Gmail',
      'Phone Number',
      'Sub-team',
      'Role',
      'Status',
      'Submitted At',
    ];
    const esc = (v?: string | null) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = filtered.map((e) => [
      esc(e.fullName),
      esc(e.studentId),
      esc(e.gsuiteEmail),
      esc(e.gmail),
      esc(e.phoneNumber),
      esc(e.subteam),
      esc(e.assignedRole),
      esc(e.status),
      esc(new Date(e.createdAt).toLocaleDateString()),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diganta-member-directory-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center font-mono text-sm text-slate-500">
        Loading member directory...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Shareable Registration Link Banner */}
      <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/70 via-white to-slate-50 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-blue-600">
              Existing Member Onboarding Link
              {!isSuperAdmin && memberSubteam ? ` · ${memberSubteam}` : ''}
            </p>
            <h2 className="font-orbitron text-lg font-bold text-slate-900">
              Share Member Directory Registration Form
            </h2>
            <p className="text-xs text-slate-600">
              Send this link to existing BRACU Diganta members to collect their Name, Student ID, G-Suite,
              Gmail, and Phone Number. Once approved below, their emails automatically appear in{' '}
              <strong>Announcements</strong>, <strong>Weekly Meeting Reminders</strong>, and{' '}
              <strong>Assign Tasks</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-700">
              {registrationUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-blue-600"
            >
              {copiedLink ? <Check size={13} /> : <Copy size={13} />}
              {copiedLink ? 'Copied!' : 'Copy Link'}
            </button>
            <a
              href="/member-register"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700 transition hover:bg-slate-50"
            >
              <ExternalLink size={13} /> Open Form
            </a>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
            <Users size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Total Submitted</p>
            <p className="text-xl font-bold text-slate-900 sm:text-2xl">{entries.length}</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
            <Clock size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Pending Review</p>
            <p className="text-xl font-bold text-amber-600 sm:text-2xl">{pendingCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Approved</p>
            <p className="text-xl font-bold text-emerald-600 sm:text-2xl">{approvedCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-rose-50 p-3 text-rose-600">
            <XCircle size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Rejected</p>
            <p className="text-xl font-bold text-rose-600 sm:text-2xl">{rejectedCount}</p>
          </div>
        </div>
      </div>

      {/* Filters + Search + Export */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'all', label: 'All', count: entries.length },
              { key: 'pending', label: 'Pending', count: pendingCount },
              { key: 'approved', label: 'Approved', count: approvedCount },
              { key: 'rejected', label: 'Rejected', count: rejectedCount },
            ] as const
          ).map((t) => {
            const active = statusFilter === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}{' '}
                <span className={active ? 'text-slate-300' : 'text-slate-400'}>({t.count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, ID, email, phone..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={exportCSV}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      {/* Directory Table */}
      <div className="no-scrollbar overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        {filtered.length === 0 ? (
          <div className="py-12 text-center font-mono text-sm text-slate-500">
            No member submissions yet. Share the link above to collect member details!
          </div>
        ) : (
          <table className="w-full min-w-[1000px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Member</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Student ID</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Emails</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Phone</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Role</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Status</th>
                {canEdit && (
                  <th className="pb-3 text-right font-mono text-xs uppercase tracking-wider text-slate-400">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => {
                const roleLocked = !canEdit || (!canChangeRoles && entry.status === 'approved');
                return (
                <tr key={entry._id} className="border-b border-slate-50 transition hover:bg-slate-50/70">
                  <td className="py-3.5 pr-3">
                    <p className="font-semibold text-slate-900">{entry.fullName}</p>
                    {entry.subteam && (
                      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        {entry.subteam}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 pr-3 font-mono text-sm text-slate-600">{entry.studentId}</td>
                  <td className="py-3.5 pr-3">
                    <div className="space-y-0.5 font-mono text-xs">
                      <p className="flex items-center gap-1.5 text-slate-700">
                        <Mail size={11} className="shrink-0 text-blue-500" /> {entry.gsuiteEmail}
                      </p>
                      <p className="flex items-center gap-1.5 text-slate-500">
                        <Mail size={11} className="shrink-0 text-slate-400" /> {entry.gmail}
                      </p>
                    </div>
                  </td>
                  <td className="py-3.5 pr-3 font-mono text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Phone size={11} className="text-slate-400" /> {entry.phoneNumber}
                    </span>
                  </td>
                  <td className="py-3.5 pr-3">
                    {roleLocked ? (
                      <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        {entry.assignedRole || 'general_member'}
                      </span>
                    ) : (
                      <select
                        value={roleDrafts[entry._id] || entry.assignedRole || 'general_member'}
                        onChange={(e) =>
                          setRoleDrafts((prev) => ({
                            ...prev,
                            [entry._id]: e.target.value as PortalRole,
                          }))
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                      >
                        {assignableRoles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="py-3.5 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                        entry.status === 'approved'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : entry.status === 'rejected'
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </td>
                  {canEdit && (
                    <td className="py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(entry.status !== 'approved' || canChangeRoles) && (
                          <button
                            type="button"
                            disabled={busyId === entry._id}
                            onClick={() => void handleReview(entry, 'approved')}
                            className="rounded-full bg-emerald-600 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {entry.status === 'approved' ? 'Update' : 'Approve'}
                          </button>
                        )}
                        {entry.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busyId === entry._id}
                            onClick={() => void handleReview(entry, 'rejected')}
                            className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            disabled={busyId === entry._id}
                            onClick={() => void handleDelete(entry._id)}
                            title="Delete entry"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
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
