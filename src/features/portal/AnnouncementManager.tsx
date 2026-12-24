import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Megaphone,
  Bell,
  CalendarClock,
  MapPin,
  Link as LinkIcon,
  Pin,
  Send,
  Mail,
  Trash2,
  Pencil,
  Save,
  X,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  Users,
  RotateCcw,
} from 'lucide-react';
import { getPortalApiBaseUrl, ROLE_MAP, type PortalRole } from './roles';
import { useToast } from '../../components/ui/ToastProvider';

type AnnouncementCategory = 'announcement' | 'update' | 'meeting' | 'urgent';
type AnnouncementAudience =
  | 'all'
  | 'active'
  | 'general_member'
  | 'probational_member'
  | 'leads'
  | 'alumni';

interface MemberDirectoryItem {
  email: string;
  name: string;
  role: PortalRole;
}

const AUDIENCE_OPTIONS: { value: AnnouncementAudience; label: string }[] = [
  { value: 'all', label: 'All Existing Members' },
  { value: 'active', label: 'Active Members (excl. Alumni)' },
  { value: 'general_member', label: 'General Members' },
  { value: 'probational_member', label: 'Probational Members' },
  { value: 'leads', label: 'Leads & Moderators' },
  { value: 'alumni', label: 'Alumni' },
];

function filterMembersByAudience(
  members: MemberDirectoryItem[],
  audience: AnnouncementAudience
): MemberDirectoryItem[] {
  return members.filter((m) => {
    if (!m.email) return false;
    if (audience === 'active') return m.role !== 'alumni';
    if (audience === 'leads') {
      return m.role === 'super_admin' || m.role === 'team_lead' || m.role === 'sub_team_lead';
    }
    if (audience === 'general_member') return m.role === 'general_member';
    if (audience === 'probational_member') return m.role === 'probational_member';
    if (audience === 'alumni') return m.role === 'alumni';
    return true;
  });
}

interface AnnouncementItem {
  _id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  pinned: boolean;
  audience: AnnouncementAudience;
  authorName: string;
  authorEmail: string;
  authorRole?: string;
  emailSent?: boolean;
  emailSentCount?: number;
  emailRecipients?: string[];
  emailSentAt?: string | null;
  emailError?: string;
  createdAt: string;
  updatedAt: string;
}

interface WeeklyMeetingConfig {
  enabled: boolean;
  title: string;
  dayOfWeek: number;
  timeHHMM: string;
  location: string;
  meetingLink: string;
  agenda: string;
  reminderHoursBefore: number;
  audience: AnnouncementAudience;
  extraEmails?: string[];
  excludedEmails?: string[];
  lastReminderForOccurrence?: string;
  lastReminderSentAt?: string | null;
  lastReminderCount?: number;
  lastReminderError?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ResolvedRecipient {
  email: string;
  roleLabel: string;
  isCustom: boolean;
}

function resolveRecipients(
  members: MemberDirectoryItem[],
  audience: AnnouncementAudience,
  extraEmails: string[] = [],
  excludedEmails: string[] = []
): ResolvedRecipient[] {
  const excludedSet = new Set(excludedEmails.map((e) => e.trim().toLowerCase()));
  const baseMembers = filterMembersByAudience(members, audience);
  const byEmail = new Map<string, ResolvedRecipient>();

  for (const m of baseMembers) {
    const clean = m.email.trim().toLowerCase();
    if (!excludedSet.has(clean)) {
      byEmail.set(clean, {
        email: clean,
        roleLabel: ROLE_MAP[m.role]?.shortLabel || m.role,
        isCustom: false,
      });
    }
  }

  for (const raw of extraEmails) {
    const clean = raw.trim().toLowerCase();
    if (clean && !excludedSet.has(clean) && !byEmail.has(clean)) {
      byEmail.set(clean, {
        email: clean,
        roleLabel: 'Custom',
        isCustom: true,
      });
    }
  }

  return Array.from(byEmail.values());
}

interface RecipientEmailEditorProps {
  label: string;
  recipients: ResolvedRecipient[];
  hasOverrides: boolean;
  busy?: boolean;
  onAddEmails: (emails: string[]) => void;
  onRemoveEmail: (email: string) => void;
  onReset: () => void;
}

const RecipientEmailEditor: React.FC<RecipientEmailEditorProps> = ({
  label,
  recipients,
  hasOverrides,
  busy = false,
  onAddEmails,
  onRemoveEmail,
  onReset,
}) => {
  const [inputVal, setInputVal] = useState('');
  const [inputError, setInputError] = useState('');

  const handleAdd = () => {
    const parts = inputVal
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (parts.length === 0) return;

    const invalid = parts.filter((p) => !EMAIL_REGEX.test(p));
    if (invalid.length > 0) {
      setInputError(`Invalid email: ${invalid[0]}`);
      return;
    }

    setInputError('');
    onAddEmails(parts);
    setInputVal('');
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
          <Mail size={13} className="text-blue-600" />
          {label}{' '}
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-slate-700">
            {recipients.length}
          </span>
        </span>
        {hasOverrides && (
          <button
            type="button"
            disabled={busy}
            onClick={onReset}
            className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500 transition hover:text-slate-800 disabled:opacity-50"
          >
            <RotateCcw size={11} /> Reset list
          </button>
        )}
      </div>

      {/* Add Email Input Row */}
      <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={inputVal}
          disabled={busy}
          onChange={(e) => {
            setInputVal(e.target.value);
            if (inputError) setInputError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="Add email address (e.g., member@gmail.com)..."
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none disabled:opacity-50"
        />
        <button
          type="button"
          disabled={busy || !inputVal.trim()}
          onClick={handleAdd}
          className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-blue-600 disabled:opacity-40"
        >
          <Plus size={12} /> Add Email
        </button>
      </div>
      {inputError && <p className="mt-1 font-mono text-[10px] text-rose-600">{inputError}</p>}

      {/* Email Chips */}
      <div className="mt-3">
        {recipients.length === 0 ? (
          <p className="rounded-lg border border-dashed border-amber-200 bg-amber-50/70 px-3 py-2 font-mono text-[11px] text-amber-800">
            No recipients selected. Switch the audience or add an email above.
          </p>
        ) : (
          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
            {recipients.map((r) => (
              <span
                key={r.email}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                  r.isCustom
                    ? 'border-indigo-200 bg-indigo-50/80 text-indigo-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <span className="font-mono text-[11px]">{r.email}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    r.isCustom
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {r.roleLabel}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRemoveEmail(r.email)}
                  title={`Remove ${r.email}`}
                  className="ml-0.5 rounded p-0.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const CATEGORY_CONFIG: Record<
  AnnouncementCategory,
  { label: string; bg: string; text: string; border: string }
> = {
  announcement: {
    label: 'Announcement',
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
  },
  update: {
    label: 'Update',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  meeting: {
    label: 'Meeting',
    bg: 'bg-violet-50',
    text: 'text-violet-700',
    border: 'border-violet-200',
  },
  urgent: {
    label: 'Urgent',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
  },
};

function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

interface AnnouncementManagerProps {
  user: User;
  portalRole: PortalRole;
  canModerate: boolean;
}

export const AnnouncementManager: React.FC<AnnouncementManagerProps> = ({
  user,
  canModerate: propCanModerate,
}) => {
  const { showToast } = useToast();
  const apiBase = getPortalApiBaseUrl();

  const [loading, setLoading] = useState(true);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [weeklyMeeting, setWeeklyMeeting] = useState<WeeklyMeetingConfig | null>(null);
  const [nextMeetingAt, setNextMeetingAt] = useState<string | null>(null);
  const [memberCount, setMemberCount] = useState(0);
  const [members, setMembers] = useState<MemberDirectoryItem[]>([]);
  const [showMeetingRecipients, setShowMeetingRecipients] = useState(false);
  const [expandedRecipientsId, setExpandedRecipientsId] = useState<string | null>(null);
  const [canModerate, setCanModerate] = useState(propCanModerate);
  const [canEditMeetingSchedule, setCanEditMeetingSchedule] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [memberSubteam, setMemberSubteam] = useState('');
  const [mailerConfigured, setMailerConfigured] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | AnnouncementCategory>('all');

  // Composer state
  const [showComposer, setShowComposer] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('announcement');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [pinned, setPinned] = useState(false);
  const [sendEmail, setSendEmail] = useState(true);
  const [composerExtraEmails, setComposerExtraEmails] = useState<string[]>([]);
  const [composerExcludedEmails, setComposerExcludedEmails] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Weekly meeting editor state
  const [editingMeeting, setEditingMeeting] = useState(false);
  const [meetingDraft, setMeetingDraft] = useState<WeeklyMeetingConfig>({
    enabled: true,
    title: 'BRACU Diganta Weekly Team Meeting',
    dayOfWeek: 4,
    timeHHMM: '17:00',
    location: '12B 16L',
    meetingLink: '',
    agenda: '',
    reminderHoursBefore: 24,
    audience: 'all',
    extraEmails: [],
    excludedEmails: [],
  });
  const [savingMeeting, setSavingMeeting] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/announcements`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAnnouncements(data.announcements || []);
        if (data.weeklyMeeting) {
          setWeeklyMeeting(data.weeklyMeeting);
          setMeetingDraft({
            enabled: Boolean(data.weeklyMeeting.enabled),
            title: data.weeklyMeeting.title || 'BRACU Diganta Weekly Team Meeting',
            dayOfWeek: Number(data.weeklyMeeting.dayOfWeek ?? 4),
            timeHHMM: data.weeklyMeeting.timeHHMM || '17:00',
            location: data.weeklyMeeting.location || '12B 16L',
            meetingLink: data.weeklyMeeting.meetingLink || '',
            agenda: data.weeklyMeeting.agenda || '',
            reminderHoursBefore: Number(data.weeklyMeeting.reminderHoursBefore ?? 24),
            audience: (data.weeklyMeeting.audience || 'all') as AnnouncementAudience,
            extraEmails: Array.isArray(data.weeklyMeeting.extraEmails)
              ? data.weeklyMeeting.extraEmails
              : [],
            excludedEmails: Array.isArray(data.weeklyMeeting.excludedEmails)
              ? data.weeklyMeeting.excludedEmails
              : [],
          });
        }
        setNextMeetingAt(data.nextMeetingAt || null);
        setMemberCount(Number(data.memberCount || 0));
        if (Array.isArray(data.members)) setMembers(data.members);
        if (typeof data.canModerate === 'boolean') setCanModerate(data.canModerate);
        if (typeof data.canEditMeetingSchedule === 'boolean') {
          setCanEditMeetingSchedule(data.canEditMeetingSchedule);
        }
        if (typeof data.isSuperAdmin === 'boolean') setIsSuperAdmin(data.isSuperAdmin);
        if (typeof data.memberSubteam === 'string') setMemberSubteam(data.memberSubteam);
        if (typeof data.mailerConfigured === 'boolean') setMailerConfigured(data.mailerConfigured);
      } else {
        showToast(data.error || 'Could not load announcements.', 'error');
      }
    } catch (error) {
      console.error('Failed to fetch announcements:', error);
      showToast('Failed to reach server for announcements.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiBase, user, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetComposer = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setCategory('announcement');
    setAudience('all');
    setPinned(false);
    setSendEmail(true);
    setComposerExtraEmails([]);
    setComposerExcludedEmails([]);
    setShowComposer(false);
  };

  const openEditComposer = (item: AnnouncementItem) => {
    setEditingId(item._id);
    setTitle(item.title);
    setContent(item.content);
    setCategory(item.category || 'announcement');
    setAudience(item.audience || 'all');
    setPinned(Boolean(item.pinned));
    setSendEmail(false);
    setComposerExtraEmails([]);
    setComposerExcludedEmails([]);
    setShowComposer(true);
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      showToast('Please enter both a title and message.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const token = await user.getIdToken();
      const isEdit = Boolean(editingId);
      const url = isEdit ? `${apiBase}/announcements/${editingId}` : `${apiBase}/announcements`;
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          category,
          audience,
          pinned,
          sendEmail,
          recipients: sendEmail ? composerRecipients.map((r) => r.email) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to save announcement.', 'error');
        return;
      }

      if (isEdit) {
        setAnnouncements((prev) =>
          prev
            .map((a) => (a._id === editingId ? data.announcement : a))
            .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
        );
        if (sendEmail) {
          if (data.emailSent) {
            showToast(`Updated & emailed to ${data.emailSentCount} member(s)!`, 'success');
          } else {
            showToast(`Updated, but email failed: ${data.emailError || 'Check SMTP'}`, 'error');
          }
        } else {
          showToast('Announcement updated.', 'success');
        }
      } else {
        setAnnouncements((prev) =>
          [data.announcement, ...prev].sort(
            (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)
          )
        );
        if (sendEmail) {
          if (data.emailSent) {
            showToast(`Announcement posted & emailed to ${data.emailSentCount} member(s)!`, 'success');
          } else {
            showToast(`Posted, but email failed: ${data.emailError || 'Check SMTP'}`, 'error');
          }
        } else {
          showToast('Announcement published.', 'success');
        }
      }
      resetComposer();
    } catch (error) {
      console.error('Error saving announcement:', error);
      showToast('Failed to save announcement.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePin = async (item: AnnouncementItem) => {
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/announcements/${item._id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pinned: !item.pinned }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAnnouncements((prev) =>
          prev
            .map((a) => (a._id === item._id ? data.announcement : a))
            .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
        );
      }
    } catch (error) {
      console.error('Failed to toggle pin:', error);
      showToast('Failed to update pin status.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/announcements/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAnnouncements((prev) => prev.filter((a) => a._id !== id));
        showToast('Announcement deleted.', 'success');
      } else {
        showToast(data.error || 'Failed to delete announcement.', 'error');
      }
    } catch (error) {
      console.error('Failed to delete announcement:', error);
      showToast('Failed to delete announcement.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const persistMeetingRecipients = async (nextExtra: string[], nextExcluded: string[]) => {
    setSavingMeeting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/weekly-meeting`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...meetingDraft,
          extraEmails: nextExtra,
          excludedEmails: nextExcluded,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWeeklyMeeting(data.weeklyMeeting);
        setMeetingDraft((prev) => ({
          ...prev,
          extraEmails: data.weeklyMeeting.extraEmails || [],
          excludedEmails: data.weeklyMeeting.excludedEmails || [],
        }));
      } else {
        showToast(data.error || 'Could not update meeting recipients.', 'error');
      }
    } catch (error) {
      console.error('Error updating meeting recipients:', error);
      showToast('Could not update meeting recipients.', 'error');
    } finally {
      setSavingMeeting(false);
    }
  };

  const handleSaveWeeklyMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeeting(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/weekly-meeting`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(meetingDraft),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWeeklyMeeting(data.weeklyMeeting);
        setNextMeetingAt(data.nextMeetingAt || null);
        setEditingMeeting(false);
        showToast('Weekly meeting schedule & auto-reminder saved!', 'success');
      } else {
        showToast(data.error || 'Failed to save weekly meeting settings.', 'error');
      }
    } catch (error) {
      console.error('Error saving weekly meeting:', error);
      showToast('Failed to save weekly meeting settings.', 'error');
    } finally {
      setSavingMeeting(false);
    }
  };

  const handleSendWeeklyReminderNow = async () => {
    setSendingReminder(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/weekly-meeting/send-now`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.weeklyMeeting) setWeeklyMeeting(data.weeklyMeeting);
      if (data.nextMeetingAt) setNextMeetingAt(data.nextMeetingAt);
      if (res.ok && data.success) {
        showToast(`Weekly meeting reminder emailed to ${data.sentCount} member(s)!`, 'success');
      } else {
        showToast(data.error || 'Could not send weekly meeting reminder.', 'error');
      }
    } catch (error) {
      console.error('Failed to send weekly reminder:', error);
      showToast('Failed to send weekly meeting reminder.', 'error');
    } finally {
      setSendingReminder(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center font-mono text-sm text-slate-500">
        Loading announcements &amp; weekly meeting schedule...
      </div>
    );
  }

  const visibleAnnouncements =
    categoryFilter === 'all'
      ? announcements
      : announcements.filter((a) => a.category === categoryFilter);

  const composerRecipients = resolveRecipients(
    members,
    audience,
    composerExtraEmails,
    composerExcludedEmails
  );
  const activeMeetingAudience = editingMeeting
    ? meetingDraft.audience
    : (weeklyMeeting?.audience || 'all');
  const activeMeetingExtra = editingMeeting
    ? meetingDraft.extraEmails || []
    : weeklyMeeting?.extraEmails || [];
  const activeMeetingExcluded = editingMeeting
    ? meetingDraft.excludedEmails || []
    : weeklyMeeting?.excludedEmails || [];
  const meetingRecipients = resolveRecipients(
    members,
    activeMeetingAudience,
    activeMeetingExtra,
    activeMeetingExcluded
  );

  return (
    <div className="space-y-6">
      {!mailerConfigured && canModerate && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600" />
          <div>
            <p className="font-mono font-bold uppercase tracking-wider text-amber-800">
              Email Delivery Not Configured
            </p>
            <p className="mt-0.5 text-amber-800/90">
              Set <code className="rounded bg-amber-100 px-1 font-mono">SMTP_USER</code> and{' '}
              <code className="rounded bg-amber-100 px-1 font-mono">SMTP_PASS</code> in your server environment to
              email announcements and weekly meeting reminders to members.
            </p>
          </div>
        </div>
      )}

      {/* Weekly Meeting Schedule & Auto-Reminder Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-slate-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-100/80 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                <Bell size={11} /> Weekly Meeting Reminder
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                  weeklyMeeting?.enabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-500'
                }`}
              >
                {weeklyMeeting?.enabled
                  ? `Auto-Email: ${weeklyMeeting.reminderHoursBefore}h Before`
                  : 'Auto-Reminder Paused'}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                <Users size={12} /> {memberCount} members
              </span>
            </div>

            <h2 className="font-orbitron text-lg font-bold text-slate-900 sm:text-xl">
              {weeklyMeeting?.title || 'BRACU Diganta Weekly Team Meeting'}
            </h2>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-sm text-slate-700">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CalendarClock size={15} className="text-indigo-600" />
                Every {DAY_NAMES[weeklyMeeting?.dayOfWeek ?? 4]} at {weeklyMeeting?.timeHHMM || '17:00'} (BST)
              </span>
              {nextMeetingAt && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-500">
                  <Clock size={13} className="text-slate-400" />
                  Next: {formatDateTime(nextMeetingAt)}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 font-medium">
                <MapPin size={15} className="text-indigo-600" />
                {weeklyMeeting?.location || '12B 16L'}
              </span>
              {weeklyMeeting?.meetingLink && (
                <a
                  href={weeklyMeeting.meetingLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                >
                  <LinkIcon size={14} /> Join Link
                </a>
              )}
            </div>

            {weeklyMeeting?.agenda && (
              <p className="mt-2 whitespace-pre-wrap rounded-xl border border-indigo-100 bg-white/80 px-3.5 py-2.5 text-sm text-slate-700">
                <span className="mr-2 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                  Agenda:
                </span>
                {weeklyMeeting.agenda}
              </p>
            )}

            {weeklyMeeting?.lastReminderSentAt && (
              <p className="pt-1 font-mono text-[11px] text-slate-400">
                Last weekly reminder emailed on {formatDateTime(weeklyMeeting.lastReminderSentAt)} (
                {weeklyMeeting.lastReminderCount || 0} members)
              </p>
            )}

            {canModerate && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowMeetingRecipients((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-700 transition hover:bg-indigo-50"
                >
                  <Mail size={12} />
                  {showMeetingRecipients ? 'Hide' : 'Manage'} Recipient Emails ({meetingRecipients.length})
                </button>
              </div>
            )}
          </div>

          {canModerate && (
            <div className="flex flex-wrap items-center gap-2">
              {canEditMeetingSchedule && (
                <button
                  type="button"
                  onClick={() => setEditingMeeting((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700 transition hover:bg-slate-50"
                >
                  <Pencil size={13} /> {editingMeeting ? 'Close Settings' : 'Edit Schedule'}
                </button>
              )}
              <button
                type="button"
                disabled={sendingReminder}
                onClick={() => void handleSendWeeklyReminderNow()}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send size={13} />{' '}
                {sendingReminder
                  ? 'Sending...'
                  : isSuperAdmin
                    ? 'Send Reminder Now'
                    : 'Send to Team'}
              </button>
            </div>
          )}
        </div>

        {/* Full-width Manage Weekly Meeting Recipients Panel */}
        {canEditMeetingSchedule && showMeetingRecipients && (
          <div className="mt-4">
            <RecipientEmailEditor
              label="Weekly Meeting Email Recipients"
              recipients={meetingRecipients}
              hasOverrides={activeMeetingExtra.length > 0 || activeMeetingExcluded.length > 0}
              busy={savingMeeting}
              onAddEmails={(emails) => {
                const nextExcluded = activeMeetingExcluded.filter((e) => !emails.includes(e));
                const nextExtra = Array.from(new Set([...activeMeetingExtra, ...emails]));
                if (editingMeeting) {
                  setMeetingDraft((p) => ({
                    ...p,
                    extraEmails: nextExtra,
                    excludedEmails: nextExcluded,
                  }));
                } else {
                  void persistMeetingRecipients(nextExtra, nextExcluded);
                }
              }}
              onRemoveEmail={(email) => {
                const nextExtra = activeMeetingExtra.filter((e) => e !== email);
                const nextExcluded = Array.from(new Set([...activeMeetingExcluded, email]));
                if (editingMeeting) {
                  setMeetingDraft((p) => ({
                    ...p,
                    extraEmails: nextExtra,
                    excludedEmails: nextExcluded,
                  }));
                } else {
                  void persistMeetingRecipients(nextExtra, nextExcluded);
                }
              }}
              onReset={() => {
                if (editingMeeting) {
                  setMeetingDraft((p) => ({ ...p, extraEmails: [], excludedEmails: [] }));
                } else {
                  void persistMeetingRecipients([], []);
                }
              }}
            />
          </div>
        )}

        {/* Inline Weekly Meeting Settings Form (Team Leads & Super Admins) */}
        {canEditMeetingSchedule && editingMeeting && (
          <form
            onSubmit={handleSaveWeeklyMeeting}
            className="mt-5 grid grid-cols-1 gap-4 border-t border-indigo-100 pt-5 md:grid-cols-2 lg:grid-cols-3"
          >
            <div className="md:col-span-2 lg:col-span-2">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Meeting Title
              </label>
              <input
                type="text"
                value={meetingDraft.title}
                onChange={(e) => setMeetingDraft((p) => ({ ...p, title: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-700">
                  Auto-Reminder Active
                </span>
                <input
                  type="checkbox"
                  checked={meetingDraft.enabled}
                  onChange={(e) => setMeetingDraft((p) => ({ ...p, enabled: e.target.checked }))}
                  className="h-4 w-4 accent-indigo-600"
                />
              </label>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Day of Week
              </label>
              <select
                value={meetingDraft.dayOfWeek}
                onChange={(e) => setMeetingDraft((p) => ({ ...p, dayOfWeek: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {DAY_NAMES.map((day, idx) => (
                  <option key={day} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Time (Bangladesh Time)
              </label>
              <input
                type="time"
                value={meetingDraft.timeHHMM}
                onChange={(e) => setMeetingDraft((p) => ({ ...p, timeHHMM: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Send Reminder Before
              </label>
              <select
                value={meetingDraft.reminderHoursBefore}
                onChange={(e) =>
                  setMeetingDraft((p) => ({ ...p, reminderHoursBefore: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value={2}>2 hours before</option>
                <option value={6}>6 hours before</option>
                <option value={12}>12 hours before</option>
                <option value={24}>24 hours (1 day) before</option>
                <option value={48}>48 hours (2 days) before</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Location
              </label>
              <input
                type="text"
                value={meetingDraft.location}
                onChange={(e) => setMeetingDraft((p) => ({ ...p, location: e.target.value }))}
                placeholder="e.g., 12B 16L"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Online Meeting Link (Optional)
              </label>
              <input
                type="url"
                value={meetingDraft.meetingLink}
                onChange={(e) => setMeetingDraft((p) => ({ ...p, meetingLink: e.target.value }))}
                placeholder="https://meet.google.com/..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Recipients
              </label>
              <select
                value={meetingDraft.audience}
                onChange={(e) =>
                  setMeetingDraft((p) => ({
                    ...p,
                    audience: e.target.value as AnnouncementAudience,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({filterMembersByAudience(members, opt.value).length})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Recurring Agenda / Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={meetingDraft.agenda}
                onChange={(e) => setMeetingDraft((p) => ({ ...p, agenda: e.target.value }))}
                placeholder="Sub-team progress updates, upcoming milestones, action items..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 md:col-span-2 lg:col-span-3">
              <button
                type="button"
                onClick={() => setEditingMeeting(false)}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMeeting}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                <Save size={13} /> {savingMeeting ? 'Saving...' : 'Save Weekly Schedule'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Announcements Header & Category Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'announcement', 'update', 'meeting', 'urgent'] as const).map((cat) => {
            const active = categoryFilter === cat;
            const count =
              cat === 'all' ? announcements.length : announcements.filter((a) => a.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat === 'all' ? 'All Updates' : CATEGORY_CONFIG[cat].label}{' '}
                <span className={active ? 'text-slate-300' : 'text-slate-400'}>({count})</span>
              </button>
            );
          })}
        </div>

        {canModerate && (
          <button
            type="button"
            onClick={() => {
              if (showComposer && !editingId) {
                resetComposer();
              } else {
                resetComposer();
                setShowComposer(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-blue-600"
          >
            <Plus size={14} /> New Announcement
          </button>
        )}
      </div>

      {/* Announcement Composer (Admins & Moderators) */}
      {canModerate && showComposer && (
        <form
          onSubmit={handleSaveAnnouncement}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-orbitron text-sm font-bold uppercase tracking-wider text-slate-900">
              <Megaphone size={16} className="text-blue-600" />
              {editingId ? 'Edit Announcement' : 'Post New Announcement / Update'}
            </h3>
            <button
              type="button"
              onClick={resetComposer}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Lab Safety Briefing & Subsystem Deadlines"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                >
                  <option value="announcement">Announcement</option>
                  <option value="update">Update</option>
                  <option value="meeting">Meeting</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Audience
                </label>
                {isSuperAdmin ? (
                  <select
                    value={audience}
                    onChange={(e) => {
                      setAudience(e.target.value as AnnouncementAudience);
                      setComposerExcludedEmails([]);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    {AUDIENCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label} ({filterMembersByAudience(members, opt.value).length})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-700">
                    {memberSubteam || 'Your Team'} ({members.length})
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Email Recipients Manager (Add / Remove Emails) */}
          {sendEmail && (
            <RecipientEmailEditor
              label="Will Be Emailed To"
              recipients={composerRecipients}
              hasOverrides={composerExtraEmails.length > 0 || composerExcludedEmails.length > 0}
              busy={submitting}
              onAddEmails={(emails) => {
                setComposerExcludedEmails((prev) => prev.filter((e) => !emails.includes(e)));
                setComposerExtraEmails((prev) => Array.from(new Set([...prev, ...emails])));
              }}
              onRemoveEmail={(email) => {
                setComposerExtraEmails((prev) => prev.filter((e) => e !== email));
                setComposerExcludedEmails((prev) => Array.from(new Set([...prev, email])));
              }}
              onReset={() => {
                setComposerExtraEmails([]);
                setComposerExcludedEmails([]);
              }}
            />
          )}

          <div>
            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Announcement Message
            </label>
            <textarea
              required
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your announcement or team update here. All existing members will receive this in their email..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                <Mail size={14} className="text-blue-600" />
                {editingId ? 'Email updated announcement to members' : 'Email immediately to all members'}
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                <Pin size={14} className="text-amber-600" />
                Pin to top
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetComposer}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Send size={13} />
                {submitting
                  ? 'Publishing...'
                  : editingId
                    ? sendEmail
                      ? 'Save & Email Members'
                      : 'Save Changes'
                    : sendEmail
                      ? 'Publish & Email Members'
                      : 'Publish Only'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Announcements List */}
      {visibleAnnouncements.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-14 text-center">
          <Megaphone size={28} className="mx-auto text-slate-300" />
          <p className="mt-3 font-mono text-sm text-slate-500">No announcements posted yet.</p>
          {canModerate && (
            <button
              type="button"
              onClick={() => setShowComposer(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-blue-600"
            >
              <Plus size={14} /> Post First Announcement
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleAnnouncements.map((item) => {
            const cat = CATEGORY_CONFIG[item.category] || CATEGORY_CONFIG.announcement;
            const authorRoleDef = item.authorRole
              ? ROLE_MAP[item.authorRole as PortalRole]
              : undefined;

            return (
              <article
                key={item._id}
                className={`rounded-2xl border bg-white p-5 transition sm:p-6 ${
                  item.pinned ? 'border-amber-200 ring-1 ring-amber-100' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700">
                          <Pin size={10} /> Pinned
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${cat.bg} ${cat.text} ${cat.border}`}
                      >
                        {cat.label}
                      </span>
                      {item.emailSent && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRecipientsId((prev) => (prev === item._id ? null : item._id))
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <CheckCircle2 size={10} /> Emailed ({item.emailSentCount || 0})
                        </button>
                      )}
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>

                    <h3 className="font-orbitron text-base font-bold text-slate-900 sm:text-lg">
                      {item.title}
                    </h3>
                  </div>

                  {canModerate && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleTogglePin(item)}
                        title={item.pinned ? 'Unpin' : 'Pin to top'}
                        className={`rounded-lg border p-1.5 transition ${
                          item.pinned
                            ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                            : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50 hover:text-slate-700'
                        }`}
                      >
                        <Pin size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditComposer(item)}
                        title="Edit announcement"
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:bg-slate-50 hover:text-blue-600"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item._id}
                        onClick={() => void handleDelete(item._id)}
                        title="Delete announcement"
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {item.content}
                </p>

                {canModerate &&
                  expandedRecipientsId === item._id &&
                  item.emailRecipients &&
                  item.emailRecipients.length > 0 && (
                    <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
                      <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        Sent To ({item.emailRecipients.length} emails)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {item.emailRecipients.map((email) => (
                          <span
                            key={email}
                            className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 font-mono text-[11px] text-slate-700"
                          >
                            {email}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-700">
                      {item.authorName || item.authorEmail}
                    </span>
                    {authorRoleDef && (
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${authorRoleDef.badgeClass}`}
                      >
                        {authorRoleDef.shortLabel}
                      </span>
                    )}
                  </div>
                  {item.emailError && canModerate && (
                    <span className="font-mono text-[10px] text-rose-600">
                      Email note: {item.emailError}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
