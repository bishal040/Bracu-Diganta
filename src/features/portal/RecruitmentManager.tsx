import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Search,
  Filter,
  Download,
  Users,
  X,
  FileText,
  ExternalLink,
  ChevronDown,
  CheckCircle2,
  Star,
  XCircle,
  RotateCcw,
  CheckSquare,
  Square,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Clock,
  UserCheck,
  Save,
  Mail,
  Send,
  MapPin,
  AlertCircle,
} from 'lucide-react';
import { getCareersApiUrl } from './roles';
import { useToast } from '../../components/ui/ToastProvider';

type ApplicationStatus = 'applied' | 'shortlisted' | 'interview' | 'selected' | 'rejected';

type TrackingFilter =
  | 'all'
  | 'interview_attended'
  | 'interview_not_attended'
  | 'task_assigned'
  | 'task_not_assigned'
  | 'task_completed'
  | 'task_pending';

type BulkTrackingAction =
  | 'mark_interview_attended'
  | 'mark_interview_not_attended'
  | 'assign_task'
  | 'unassign_task'
  | 'complete_task'
  | 'incomplete_task';

export interface Application {
  _id: string;
  fullName: string;
  universityEmail: string;
  personalEmail: string;
  studentId: string;
  department: string;
  currentSemester: string;
  completedCredits?: string;
  teamType: string;
  firstPreference: string;
  firstPreferenceSubsection?: string;
  secondPreference?: string;
  secondPreferenceSubsection?: string;
  whyDiganta: string;
  aspectsOfInterest: string;
  clubInvolvement?: string;
  softwareTools?: string[];
  comfortableTasks?: string[];
  technicalSkills?: string[];
  portfolioLinks?: string;
  skillsOrStrengths: string;
  relevantExperiences: string;
  hopeToLearn: string;
  createdAt: string;
  status?: ApplicationStatus;
  interviewScheduledAt?: string | null;
  interviewLocation?: string;
  interviewInviteSent?: boolean;
  interviewInviteSentAt?: string | null;
  interviewInviteError?: string;
  interviewReminderSent?: boolean;
  interviewReminderSentAt?: string | null;
  interviewReminderError?: string;
  shortlistEmailSent?: boolean;
  shortlistEmailSentAt?: string | null;
  shortlistEmailError?: string;
  interviewAttended?: boolean;
  interviewAttendedAt?: string | null;
  taskAssigned?: boolean;
  taskAssignedAt?: string | null;
  taskCompleted?: boolean;
  taskCompletedAt?: string | null;
  taskDetails?: string;
  taskDeadline?: string;
  cvFileUrl?: string;
  cvFilename?: string;
  cvFile?: {
    filename: string;
    contentType: string;
  };
}

const STATUS_CONFIG: Record<
  ApplicationStatus,
  { label: string; color: string; bg: string; border: string; icon: React.ReactNode }
> = {
  applied: {
    label: 'Applied',
    color: 'text-gray-600',
    bg: 'bg-gray-100',
    border: 'border-gray-200',
    icon: <FileText size={14} />,
  },
  shortlisted: {
    label: 'Shortlisted',
    color: 'text-amber-700',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    icon: <Star size={14} />,
  },
  interview: {
    label: 'Interview',
    color: 'text-indigo-700',
    bg: 'bg-indigo-50',
    border: 'border-indigo-200',
    icon: <CalendarClock size={14} />,
  },
  selected: {
    label: 'Selected',
    color: 'text-emerald-700',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    icon: <CheckCircle2 size={14} />,
  },
  rejected: {
    label: 'Rejected',
    color: 'text-red-700',
    bg: 'bg-red-50',
    border: 'border-red-200',
    icon: <XCircle size={14} />,
  },
};

const TAB_LIST: { key: 'all' | ApplicationStatus; label: string }[] = [
  { key: 'all', label: 'All Applications' },
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'interview', label: 'Interview' },
  { key: 'selected', label: 'Selected' },
  { key: 'rejected', label: 'Rejected' },
];

const TRACKING_FILTERS: { key: TrackingFilter; label: string }[] = [
  { key: 'all', label: 'All Stages' },
  { key: 'interview_attended', label: 'Attended Interview' },
  { key: 'interview_not_attended', label: 'Not Attended' },
  { key: 'task_assigned', label: 'Task Assigned' },
  { key: 'task_not_assigned', label: 'No Task Assigned' },
  { key: 'task_completed', label: 'Task Completed' },
  { key: 'task_pending', label: 'Task Pending' },
];

function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatShortDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

interface RecruitmentManagerProps {
  user: User;
  onTotalChange?: (count: number) => void;
}

export const RecruitmentManager: React.FC<RecruitmentManagerProps> = ({ user, onTotalChange }) => {
  const { showToast } = useToast();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);
  const [isCvVisible, setIsCvVisible] = useState(false);
  const [cvUrls, setCvUrls] = useState<Record<string, string>>({});
  const [isCvLoading, setIsCvLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [teamFilter, setTeamFilter] = useState('All');
  const [trackingFilter, setTrackingFilter] = useState<TrackingFilter>('all');
  const [activeTab, setActiveTab] = useState<'all' | ApplicationStatus>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null);
  const [trackingUpdating, setTrackingUpdating] = useState<string | null>(null);
  const [emailSending, setEmailSending] = useState<string | null>(null);
  const [mailerConfigured, setMailerConfigured] = useState<boolean>(true);

  // Editable draft fields in the slide-over modal
  const [draftAttendedAt, setDraftAttendedAt] = useState('');
  const [draftTaskDetails, setDraftTaskDetails] = useState('');
  const [draftTaskDeadline, setDraftTaskDeadline] = useState('');

  // Shortlist & Email Assigned Task modal state
  const [shortlistModal, setShortlistModal] = useState<{
    mode: 'single' | 'bulk';
    targetApp?: Application;
    ids: string[];
  } | null>(null);
  const [shortlistTaskInput, setShortlistTaskInput] = useState('');
  const [shortlistDeadlineInput, setShortlistDeadlineInput] = useState('');

  // Quick Assign Task modal state (works for any applicant from table or drawer)
  const [assignTaskApp, setAssignTaskApp] = useState<Application | null>(null);
  const [assignTaskDetails, setAssignTaskDetails] = useState('');
  const [assignTaskDeadline, setAssignTaskDeadline] = useState('');
  const [assignTaskSendMail, setAssignTaskSendMail] = useState(true);

  const apiUrl = getCareersApiUrl();

  useEffect(() => {
    if (selectedApp) {
      setDraftAttendedAt(toDateTimeLocalValue(selectedApp.interviewAttendedAt));
      setDraftTaskDetails(selectedApp.taskDetails || '');
      setDraftTaskDeadline(selectedApp.taskDeadline || '');
    } else {
      setDraftAttendedAt('');
      setDraftTaskDetails('');
      setDraftTaskDeadline('');
    }
  }, [
    selectedApp?._id,
    selectedApp?.interviewAttendedAt,
    selectedApp?.taskDetails,
    selectedApp?.taskDeadline,
  ]);

  useEffect(() => {
    let cancelled = false;
    const fetchApplications = async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch(`${apiUrl}/applications`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!cancelled && data.success) {
          setApplications(data.applications);
          if (typeof data.mailerConfigured === 'boolean') {
            setMailerConfigured(data.mailerConfigured);
          }
          onTotalChange?.(data.applications.length);
        } else if (!cancelled && !response.ok) {
          showToast(data.error || 'Could not load recruitment applications.', 'error');
        }
      } catch (error) {
        console.error('Failed to fetch applications', error);
        if (!cancelled) showToast('Failed to reach recruitment server.', 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void fetchApplications();
    return () => {
      cancelled = true;
    };
  }, [user, apiUrl, onTotalChange, showToast]);

  const openShortlistModal = (target: Application | 'bulk') => {
    if (target === 'bulk') {
      if (selectedIds.size === 0) return;
      setShortlistTaskInput('');
      setShortlistDeadlineInput('');
      setShortlistModal({ mode: 'bulk', ids: Array.from(selectedIds) });
    } else {
      setShortlistTaskInput(target.taskDetails || '');
      setShortlistDeadlineInput(target.taskDeadline || '');
      setShortlistModal({ mode: 'single', targetApp: target, ids: [target._id] });
    }
  };

  const updateStatus = async (
    id: string,
    status: ApplicationStatus,
    extra?: { taskDetails?: string; taskDeadline?: string }
  ) => {
    setStatusUpdating(id);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${apiUrl}/applications/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status, ...extra }),
      });
      const data = await response.json();
      if (data.success) {
        const updated: Application | undefined = data.application;
        setApplications((prev) =>
          prev.map((app) => (app._id === id ? { ...app, ...(updated || { status }) } : app))
        );
        if (selectedApp && selectedApp._id === id) {
          setSelectedApp((prev) => (prev ? { ...prev, ...(updated || { status }) } : prev));
        }
        if (status === 'shortlisted') {
          if (data.shortlistEmailSent) {
            showToast('Candidate shortlisted and assigned task email sent!', 'success');
          } else if (data.shortlistEmailError) {
            showToast(`Shortlisted, but email failed: ${data.shortlistEmailError}`, 'error');
          } else {
            showToast('Candidate moved to Shortlisted.', 'success');
          }
        }
      } else {
        showToast(data.error || 'Failed to update status', 'error');
      }
    } catch (error) {
      console.error('Failed to update status', error);
      showToast('Failed to update status', 'error');
    } finally {
      setStatusUpdating(null);
    }
  };

  const bulkUpdateStatus = async (
    status: ApplicationStatus,
    extra?: { taskDetails?: string; taskDeadline?: string }
  ) => {
    if (selectedIds.size === 0) return;
    setStatusUpdating('bulk');
    try {
      const ids = Array.from(selectedIds);
      const token = await user.getIdToken();
      const response = await fetch(`${apiUrl}/applications/bulk-status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids, status, ...extra }),
      });
      const data = await response.json();
      if (data.success) {
        if (Array.isArray(data.applications) && data.applications.length > 0) {
          const updatedMap = new Map<string, Application>(
            data.applications.map((a: Application) => [a._id, a])
          );
          setApplications((prev) =>
            prev.map((app) => (updatedMap.has(app._id) ? { ...app, ...updatedMap.get(app._id) } : app))
          );
          if (selectedApp && updatedMap.has(selectedApp._id)) {
            setSelectedApp((prev) => (prev ? { ...prev, ...updatedMap.get(prev._id) } : prev));
          }
        } else {
          setApplications((prev) => prev.map((app) => (ids.includes(app._id) ? { ...app, status } : app)));
        }
        setSelectedIds(new Set());
        if (status === 'shortlisted') {
          const sent = Number(data.emailsSent || 0);
          const failed = Number(data.emailsFailed || 0);
          if (failed > 0) {
            showToast(`Shortlisted! Task emails sent: ${sent}, failed: ${failed}.`, 'error');
          } else if (sent > 0) {
            showToast(`Shortlisted and assigned task emailed to ${sent} candidate(s)!`, 'success');
          } else {
            showToast('Candidates moved to Shortlisted.', 'success');
          }
        }
      } else {
        showToast(data.error || 'Bulk update failed', 'error');
      }
    } catch (error) {
      console.error('Failed to bulk update status', error);
      showToast('Failed to bulk update status', 'error');
    } finally {
      setStatusUpdating(null);
    }
  };

  const openAssignTaskModal = (app: Application) => {
    setAssignTaskApp(app);
    setAssignTaskDetails(app.taskDetails || '');
    setAssignTaskDeadline(app.taskDeadline || '');
    setAssignTaskSendMail(true);
  };

  const handleConfirmAssignTask = async () => {
    if (!assignTaskApp) return;
    const target = assignTaskApp;
    const shouldMail = assignTaskSendMail;
    const details = assignTaskDetails.trim();
    const deadline = assignTaskDeadline.trim();
    setAssignTaskApp(null);

    await updateTracking(
      target._id,
      {
        taskAssigned: true,
        taskDetails: details,
        taskDeadline: deadline,
      },
      shouldMail ? undefined : 'Task assigned to candidate'
    );

    if (shouldMail) {
      await sendApplicationEmail(target._id, 'shortlist');
    }
  };

  const handleConfirmShortlist = async () => {
    if (!shortlistModal) return;
    const payload = {
      taskDetails: shortlistTaskInput.trim(),
      taskDeadline: shortlistDeadlineInput.trim(),
    };
    const modal = shortlistModal;
    setShortlistModal(null);
    if (modal.mode === 'single' && modal.targetApp) {
      await updateStatus(modal.targetApp._id, 'shortlisted', payload);
    } else {
      await bulkUpdateStatus('shortlisted', payload);
    }
  };

  const updateTracking = async (
    id: string,
    payload: {
      interviewAttended?: boolean;
      interviewAttendedAt?: string | null;
      taskAssigned?: boolean;
      taskCompleted?: boolean;
      taskDetails?: string;
      taskDeadline?: string;
    },
    successMessage?: string
  ) => {
    setTrackingUpdating(id);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${apiUrl}/applications/${id}/tracking`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (data.success && data.application) {
        const updated: Application = data.application;
        setApplications((prev) => prev.map((app) => (app._id === id ? { ...app, ...updated } : app)));
        if (selectedApp && selectedApp._id === id) {
          setSelectedApp((prev) => (prev ? { ...prev, ...updated } : prev));
        }
        if (successMessage) {
          showToast(successMessage, 'success');
        }
      } else {
        showToast(data.error || 'Failed to update interview/task tracking', 'error');
      }
    } catch (error) {
      console.error('Failed to update tracking', error);
      showToast('Failed to update interview/task tracking', 'error');
    } finally {
      setTrackingUpdating(null);
    }
  };

  const bulkUpdateTracking = async (action: BulkTrackingAction, successMessage: string) => {
    if (selectedIds.size === 0) return;
    setTrackingUpdating('bulk');
    try {
      const ids = Array.from(selectedIds);
      const token = await user.getIdToken();
      const response = await fetch(`${apiUrl}/applications/bulk-tracking`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids, action }),
      });
      const data = await response.json();
      if (data.success) {
        const updatedMap = new Map<string, Application>(
          (data.applications || []).map((a: Application) => [a._id, a])
        );
        setApplications((prev) =>
          prev.map((app) => (updatedMap.has(app._id) ? { ...app, ...updatedMap.get(app._id) } : app))
        );
        if (selectedApp && updatedMap.has(selectedApp._id)) {
          setSelectedApp((prev) => (prev ? { ...prev, ...updatedMap.get(prev._id) } : prev));
        }
        setSelectedIds(new Set());
        showToast(successMessage, 'success');
      } else {
        showToast(data.error || 'Bulk tracking update failed', 'error');
      }
    } catch (error) {
      console.error('Failed to bulk update tracking', error);
      showToast('Failed to bulk update tracking', 'error');
    } finally {
      setTrackingUpdating(null);
    }
  };

  const sendApplicationEmail = async (id: string, type: 'invite' | 'reminder' | 'shortlist') => {
    const key = `${id}:${type}`;
    setEmailSending(key);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${apiUrl}/applications/${id}/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ type }),
      });
      const data = await response.json();
      if (data.application) {
        const updated: Application = data.application;
        setApplications((prev) => prev.map((app) => (app._id === id ? { ...app, ...updated } : app)));
        if (selectedApp && selectedApp._id === id) {
          setSelectedApp((prev) => (prev ? { ...prev, ...updated } : prev));
        }
      }
      if (response.ok && data.success) {
        showToast(
          type === 'invite'
            ? 'Interview invitation email sent successfully.'
            : type === 'reminder'
              ? '1-day interview reminder email sent successfully.'
              : 'Shortlist & assigned task email sent successfully.',
          'success'
        );
      } else {
        showToast(data.error || 'Could not send email. Check SMTP configuration.', 'error');
      }
    } catch (error) {
      console.error('Failed to send recruitment email', error);
      showToast('Failed to send recruitment email.', 'error');
    } finally {
      setEmailSending(null);
    }
  };

  const fetchCv = async (app: Application) => {
    if (app.cvFileUrl) return app.cvFileUrl;
    if (cvUrls[app._id]) return cvUrls[app._id];

    setIsCvLoading(true);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${apiUrl}/cv/${app._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        setCvUrls((prev) => ({ ...prev, [app._id]: objectUrl }));
        return objectUrl;
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsCvLoading(false);
    }
    return '';
  };

  const getAppStatus = (app: Application): ApplicationStatus => app.status || 'applied';

  const matchesTrackingFilter = (app: Application, filter: TrackingFilter): boolean => {
    switch (filter) {
      case 'all':
        return true;
      case 'interview_attended':
        return Boolean(app.interviewAttended);
      case 'interview_not_attended':
        return !app.interviewAttended;
      case 'task_assigned':
        return Boolean(app.taskAssigned);
      case 'task_not_assigned':
        return (Boolean(app.interviewAttended) || getAppStatus(app) === 'shortlisted') && !app.taskAssigned;
      case 'task_completed':
        return Boolean(app.taskAssigned) && Boolean(app.taskCompleted);
      case 'task_pending':
        return Boolean(app.taskAssigned) && !app.taskCompleted;
      default:
        return true;
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (apps: Application[]) => {
    const allIds = apps.map((a) => a._id);
    const allSelected = allIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) allIds.forEach((id) => next.delete(id));
      else allIds.forEach((id) => next.add(id));
      return next;
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center font-mono text-sm text-slate-500">
        Loading recruitment pipeline...
      </div>
    );
  }

  const totalApps = applications.length;
  const shortlistedCount = applications.filter((a) => getAppStatus(a) === 'shortlisted').length;
  const interviewCount = applications.filter((a) => getAppStatus(a) === 'interview').length;
  const attendedCount = applications.filter((a) => Boolean(a.interviewAttended)).length;
  const selectedCount = applications.filter((a) => getAppStatus(a) === 'selected').length;
  const rejectedCount = applications.filter((a) => getAppStatus(a) === 'rejected').length;

  const tabScopedApps =
    activeTab === 'all' ? applications : applications.filter((a) => getAppStatus(a) === activeTab);

  const filteredApplications = applications.filter((app) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      (app.fullName || '').toLowerCase().includes(query) ||
      (app.studentId || '').toLowerCase().includes(query) ||
      (app.universityEmail || '').toLowerCase().includes(query);

    let matchesDateRange = true;
    if (dateFrom || dateTo) {
      const createdTime = new Date(app.createdAt).getTime();
      if (dateFrom) {
        const [y, m, d] = dateFrom.split('-').map(Number);
        const startMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
        if (createdTime < startMs) matchesDateRange = false;
      }
      if (dateTo) {
        const [y, m, d] = dateTo.split('-').map(Number);
        const endMs = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
        if (createdTime > endMs) matchesDateRange = false;
      }
    }

    const matchesDept = departmentFilter === 'All' ? true : app.department === departmentFilter;
    const matchesTeam = teamFilter === 'All' ? true : app.teamType === teamFilter;
    const matchesTab = activeTab === 'all' ? true : getAppStatus(app) === activeTab;
    const matchesTracking = matchesTrackingFilter(app, trackingFilter);

    return matchesSearch && matchesDateRange && matchesDept && matchesTeam && matchesTab && matchesTracking;
  });

  const uniqueDepartments = ['All', ...Array.from(new Set(applications.map((a) => a.department)))];

  const exportToCSV = () => {
    const headers = [
      'Date',
      'Status',
      'Scheduled Interview',
      'Interview Location',
      'Invite Email Sent',
      'Reminder Email Sent',
      'Interview Attended',
      'Interview Attended At',
      'Task Assigned',
      'Task Completed',
      'Task Notes',
      'Name',
      'Student ID',
      'University Email',
      'Personal Email',
      'Department',
      'Semester',
      'Completed Credits',
      'Team Type',
      'First Preference',
      'First Preference Subsection',
      'Second Preference',
      'Second Preference Subsection',
      'Technical Skills',
      'Software Tools',
      'Comfortable Tasks',
      'Club Involvement',
      'Portfolio Links',
      'Why Diganta',
      'Aspects of Interest',
      'Skills/Strengths',
      'Relevant Experiences',
      'Hope to Learn',
    ];

    const escapeCSV = (str: string | undefined | null) => {
      if (!str) return '""';
      const stringified = String(str);
      if (stringified.includes('"') || stringified.includes(',') || stringified.includes('\n')) {
        return `"${stringified.replace(/"/g, '""')}"`;
      }
      return `"${stringified}"`;
    };

    const csvData = filteredApplications.map((app) => [
      escapeCSV(new Date(app.createdAt).toLocaleDateString()),
      escapeCSV(getAppStatus(app)),
      escapeCSV(app.interviewScheduledAt ? formatShortDateTime(app.interviewScheduledAt) : ''),
      escapeCSV(app.interviewLocation || '12B 16L'),
      escapeCSV(app.interviewInviteSent ? 'Yes' : 'No'),
      escapeCSV(app.interviewReminderSent ? 'Yes' : 'No'),
      escapeCSV(app.interviewAttended ? 'Yes' : 'No'),
      escapeCSV(app.interviewAttendedAt ? formatShortDateTime(app.interviewAttendedAt) : ''),
      escapeCSV(app.interviewAttended ? (app.taskAssigned ? 'Yes' : 'No') : 'N/A'),
      escapeCSV(app.interviewAttended && app.taskAssigned ? (app.taskCompleted ? 'Completed' : 'Pending') : 'N/A'),
      escapeCSV(app.taskDetails),
      escapeCSV(app.fullName),
      escapeCSV(app.studentId),
      escapeCSV(app.universityEmail),
      escapeCSV(app.personalEmail),
      escapeCSV(app.department),
      escapeCSV(app.currentSemester),
      escapeCSV(app.completedCredits),
      escapeCSV(app.teamType),
      escapeCSV(app.firstPreference),
      escapeCSV(app.firstPreferenceSubsection),
      escapeCSV(app.secondPreference),
      escapeCSV(app.secondPreferenceSubsection),
      escapeCSV(app.technicalSkills?.join(', ')),
      escapeCSV(app.softwareTools?.join(', ')),
      escapeCSV(app.comfortableTasks?.join(', ')),
      escapeCSV(app.clubInvolvement),
      escapeCSV(app.portfolioLinks),
      escapeCSV(app.whyDiganta),
      escapeCSV(app.aspectsOfInterest),
      escapeCSV(app.skillsOrStrengths),
      escapeCSV(app.relevantExperiences),
      escapeCSV(app.hopeToLearn),
    ]);

    const csvString = [headers.join(','), ...csvData.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvString], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diganta-applications-${activeTab}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const isAttendedAtDirty =
    selectedApp !== null && draftAttendedAt !== toDateTimeLocalValue(selectedApp.interviewAttendedAt);
  const isTaskDetailsDirty =
    selectedApp !== null &&
    (draftTaskDetails.trim() !== (selectedApp.taskDetails || '').trim() ||
      draftTaskDeadline.trim() !== (selectedApp.taskDeadline || '').trim());

  return (
    <div className="space-y-6">
      {!mailerConfigured && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600" />
          <div>
            <p className="font-mono font-bold uppercase tracking-wider text-amber-800">
              Automated Interview Emails Not Configured Yet
            </p>
            <p className="mt-0.5 text-amber-800/90">
              Add <code className="rounded bg-amber-100 px-1 font-mono">SMTP_USER</code> and{' '}
              <code className="rounded bg-amber-100 px-1 font-mono">SMTP_PASS</code> (Gmail App Password) to your
              server environment to enable automatic Thursday interview invitations and 1-day-before reminders.
            </p>
          </div>
        </div>
      )}

      {/* Analytics Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
            <Users size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Total</p>
            <p className="text-xl font-bold text-slate-900 sm:text-2xl">{totalApps}</p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
            <Star size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Shortlisted</p>
            <p className="text-xl font-bold text-amber-600 sm:text-2xl">{shortlistedCount}</p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
            <CalendarClock size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Interview</p>
            <div className="flex items-baseline gap-2">
              <p className="text-xl font-bold text-indigo-600 sm:text-2xl">{interviewCount}</p>
              <span className="font-mono text-[10px] text-slate-400">{attendedCount} attended</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Selected</p>
            <p className="text-xl font-bold text-emerald-600 sm:text-2xl">{selectedCount}</p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-red-50 p-3 text-red-600">
            <XCircle size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Rejected</p>
            <p className="text-xl font-bold text-red-600 sm:text-2xl">{rejectedCount}</p>
          </div>
        </div>
      </div>

      {/* Pipeline Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {TAB_LIST.map((tab) => {
            const count =
              tab.key === 'all' ? totalApps : applications.filter((a) => getAppStatus(a) === tab.key).length;
            return (
              <button
                key={tab.key}
                onClick={() => {
                  setActiveTab(tab.key);
                  setSelectedIds(new Set());
                }}
                className={`rounded-full px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-all ${
                  activeTab === tab.key
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}{' '}
                <span className={`ml-1 ${activeTab === tab.key ? 'text-slate-300' : 'text-slate-400'}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Interview Attendance & Task Sub-Filters */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white/80 px-3.5 py-2.5">
          <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Interview &amp; Tasks:
          </span>
          {TRACKING_FILTERS.map((f) => {
            const count = tabScopedApps.filter((app) => matchesTrackingFilter(app, f.key)).length;
            const active = trackingFilter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => {
                  setTrackingFilter(f.key);
                  setSelectedIds(new Set());
                }}
                className={`rounded-full px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {f.label}{' '}
                <span className={active ? 'text-indigo-200' : 'text-slate-400'}>({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-slate-900 p-4">
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
            {selectedIds.size} selected
          </span>
          <div className="h-4 w-px bg-slate-600" />
          <button
            onClick={() => openShortlistModal('bulk')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-amber-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-amber-600 disabled:opacity-50"
          >
            <Star size={12} className="-mt-0.5 mr-1 inline" /> Shortlist
          </button>
          <button
            onClick={() => void bulkUpdateStatus('interview')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-indigo-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-indigo-600 disabled:opacity-50"
          >
            <CalendarClock size={12} className="-mt-0.5 mr-1 inline" /> Interview
          </button>
          <button
            onClick={() => void bulkUpdateStatus('selected')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-emerald-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-emerald-600 disabled:opacity-50"
          >
            <CheckCircle2 size={12} className="-mt-0.5 mr-1 inline" /> Select
          </button>
          <button
            onClick={() => void bulkUpdateStatus('rejected')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-red-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-red-600 disabled:opacity-50"
          >
            <XCircle size={12} className="-mt-0.5 mr-1 inline" /> Reject
          </button>
          <button
            onClick={() => void bulkUpdateStatus('applied')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-slate-600 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-slate-500 disabled:opacity-50"
          >
            <RotateCcw size={12} className="-mt-0.5 mr-1 inline" /> Reset
          </button>
          <div className="h-4 w-px bg-slate-600" />
          <button
            onClick={() => void bulkUpdateTracking('mark_interview_attended', 'Marked selected as interview attended')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-sky-600 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-sky-700 disabled:opacity-50"
          >
            <UserCheck size={12} className="-mt-0.5 mr-1 inline" /> Attended
          </button>
          <button
            onClick={() => void bulkUpdateTracking('assign_task', 'Assigned task to selected candidates')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-violet-600 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-violet-700 disabled:opacity-50"
          >
            <ClipboardList size={12} className="-mt-0.5 mr-1 inline" /> Assign Task
          </button>
          <button
            onClick={() => void bulkUpdateTracking('complete_task', 'Marked task completed for selected candidates')}
            disabled={statusUpdating === 'bulk' || trackingUpdating === 'bulk'}
            className="rounded-full bg-teal-600 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-teal-700 disabled:opacity-50"
          >
            <ClipboardCheck size={12} className="-mt-0.5 mr-1 inline" /> Task Done
          </button>
          <div className="flex-1" />
          <button
            onClick={() => setSelectedIds(new Set())}
            className="px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white"
          >
            Clear
          </button>
        </div>
      )}

      {/* Search, Date Range, and Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-center xl:justify-between">
        {/* Left: Search Bar + Date-to-Date Range Filter */}
        <div className="flex flex-1 flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full lg:w-72 xl:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Search by Name, ID, or Email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Date-to-Date Range Filter beside the search bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
            <Calendar size={15} className="shrink-0 text-slate-400" />
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">From</span>
              <input
                type="date"
                aria-label="Filter from date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <span className="font-mono text-xs text-slate-400">to</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">To</span>
              <input
                type="date"
                aria-label="Filter to date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              />
            </div>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                title="Clear date range"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Right: Department, Team, and Export CSV */}
        <div className="flex w-full flex-col gap-3 sm:flex-row xl:w-auto">
          <div className="flex flex-1 gap-3 sm:flex-none">
            <div className="relative flex-1 sm:flex-none">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-8 text-sm font-medium focus:outline-none"
              >
                {uniqueDepartments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept === 'All' ? 'All Departments' : dept}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 sm:flex-none">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-8 text-sm font-medium focus:outline-none"
              >
                <option value="All">All Teams</option>
                <option value="Technical">Technical</option>
                <option value="Non-Technical">Non-Technical</option>
              </select>
            </div>
          </div>

          <button
            onClick={exportToCSV}
            className="flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Applications Table */}
      <div className="no-scrollbar overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        {applications.length === 0 ? (
          <div className="py-10 text-center font-mono text-sm text-slate-500">No applications received yet.</div>
        ) : filteredApplications.length === 0 ? (
          <div className="py-10 text-center font-mono text-sm text-slate-500">
            No applications match your search criteria.
          </div>
        ) : (
          <table className="w-full min-w-[1060px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="w-10 pb-3 pl-2">
                  <button
                    onClick={() => toggleSelectAll(filteredApplications)}
                    className="text-slate-400 transition hover:text-blue-500"
                  >
                    {filteredApplications.length > 0 &&
                    filteredApplications.every((a) => selectedIds.has(a._id)) ? (
                      <CheckSquare size={18} className="text-blue-500" />
                    ) : (
                      <Square size={18} />
                    )}
                  </button>
                </th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Date</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Name</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Student ID</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Dept</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Status</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Interview</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Task</th>
                <th className="pb-3 font-mono text-xs uppercase tracking-wider text-slate-400">Preference</th>
                <th className="pb-3 text-right font-mono text-xs uppercase tracking-wider text-slate-400">
                  Resume
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredApplications.map((app) => {
                const status = getAppStatus(app);
                const config = STATUS_CONFIG[status];
                const isChecked = selectedIds.has(app._id);
                return (
                  <tr
                    key={app._id}
                    onClick={() => setSelectedApp(app)}
                    className={`cursor-pointer border-b border-slate-50 transition hover:bg-blue-50/40 ${
                      isChecked ? 'bg-blue-50/30' : ''
                    }`}
                  >
                    <td className="py-3.5 pl-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => toggleSelect(app._id)}
                        className="text-slate-400 transition hover:text-blue-500"
                      >
                        {isChecked ? <CheckSquare size={18} className="text-blue-500" /> : <Square size={18} />}
                      </button>
                    </td>
                    <td className="py-3.5 font-mono text-sm text-slate-500">
                      {new Date(app.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 font-medium text-slate-900">{app.fullName}</td>
                    <td className="py-3.5 font-mono text-sm text-slate-600">{app.studentId}</td>
                    <td className="py-3.5 font-mono text-sm text-slate-600">{app.department}</td>
                    <td className="py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${config.bg} ${config.color} ${config.border}`}
                      >
                        {config.icon}
                        {config.label}
                      </span>
                    </td>
                    <td className="py-3.5">
                      {app.interviewAttended ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700">
                            <UserCheck size={11} /> Attended
                          </span>
                          {app.interviewAttendedAt && (
                            <span className="font-mono text-[10px] text-slate-400">
                              {formatShortDateTime(app.interviewAttendedAt)}
                            </span>
                          )}
                        </div>
                      ) : app.interviewScheduledAt ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                            <CalendarClock size={11} /> Scheduled
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {formatShortDateTime(app.interviewScheduledAt)}
                          </span>
                        </div>
                      ) : status === 'interview' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <Clock size={11} /> Pending
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3.5" onClick={(e) => e.stopPropagation()}>
                      {app.taskAssigned ? (
                        app.taskCompleted ? (
                          <button
                            type="button"
                            onClick={() => openAssignTaskModal(app)}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 transition hover:bg-emerald-100"
                          >
                            <ClipboardCheck size={11} /> Completed
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openAssignTaskModal(app)}
                            className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-violet-700 transition hover:bg-violet-100"
                          >
                            <ClipboardList size={11} /> Assigned
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => openAssignTaskModal(app)}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                        >
                          <ClipboardList size={11} /> Assign Task
                        </button>
                      )}
                    </td>
                    <td className="py-3.5">
                      <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                        {app.firstPreference}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      {app.cvFileUrl || app.cvFile ? (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedApp(app);
                              setIsCvVisible(true);
                            }}
                            className="hidden rounded-full bg-emerald-500 px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-emerald-600 lg:inline-block"
                          >
                            View CV
                          </button>
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              const url = await fetchCv(app);
                              if (url) window.open(url, '_blank');
                            }}
                            className="inline-block rounded-full bg-emerald-500 px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-emerald-600 lg:hidden"
                          >
                            View CV
                          </button>
                        </>
                      ) : (
                        <span className="inline-block rounded-full border border-slate-200 bg-slate-100 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          No CV
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Slide-over Modal for Application Details */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
            onClick={() => {
              setSelectedApp(null);
              setIsCvVisible(false);
            }}
          />

          {isCvVisible && (selectedApp.cvFileUrl || selectedApp.cvFile) && (
            <div className="relative z-10 hidden flex-1 flex-col border-r border-slate-700 bg-slate-800/90 p-4 backdrop-blur lg:flex lg:p-8">
              <div className="mb-4 flex items-center justify-between text-white">
                <h3 className="font-orbitron text-sm font-bold uppercase tracking-widest">Resume Preview</h3>
                <button
                  onClick={() => setIsCvVisible(false)}
                  className="rounded-full p-2 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
                >
                  <X size={20} />
                </button>
              </div>
              {isCvLoading ? (
                <div className="flex h-full w-full items-center justify-center rounded-xl bg-white font-mono text-slate-400">
                  Loading secure PDF...
                </div>
              ) : (
                <iframe
                  src={selectedApp.cvFileUrl || cvUrls[selectedApp._id]}
                  className="h-full w-full rounded-xl bg-white shadow-2xl"
                  title="CV Preview"
                />
              )}
            </div>
          )}

          {(!isCvVisible || (!selectedApp.cvFileUrl && !selectedApp.cvFile)) && (
            <div
              className="hidden flex-1 lg:block"
              onClick={() => {
                setSelectedApp(null);
                setIsCvVisible(false);
              }}
            />
          )}

          <div
            data-lenis-prevent
            className="relative z-20 flex h-full w-full max-w-full flex-col bg-white shadow-2xl lg:w-[48rem]"
          >
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-4">
              <div>
                <h2 className="font-orbitron text-xl font-bold text-slate-900">{selectedApp.fullName}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="font-mono text-sm text-slate-500">
                    {selectedApp.studentId} • {selectedApp.department}
                  </p>
                  {(() => {
                    const s = getAppStatus(selectedApp);
                    const c = STATUS_CONFIG[s];
                    return (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${c.bg} ${c.color} ${c.border}`}
                      >
                        {c.icon} {c.label}
                      </span>
                    );
                  })()}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {(selectedApp.cvFileUrl || selectedApp.cvFile) && (
                  <>
                    <button
                      onClick={async () => {
                        if (!isCvVisible) await fetchCv(selectedApp);
                        setIsCvVisible(!isCvVisible);
                      }}
                      className="hidden items-center gap-2 rounded-full bg-blue-600 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-widest text-white transition hover:bg-blue-700 lg:flex"
                    >
                      <ExternalLink size={14} />
                      {isCvVisible ? 'Hide CV' : 'View CV'}
                    </button>
                    <button
                      onClick={async () => {
                        const url = await fetchCv(selectedApp);
                        if (url) window.open(url, '_blank');
                      }}
                      className="flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-widest text-white transition hover:bg-blue-700 lg:hidden"
                    >
                      <ExternalLink size={14} />
                      View CV
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setSelectedApp(null);
                    setIsCvVisible(false);
                  }}
                  className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                >
                  <X size={22} />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-6 py-3">
              <span className="mr-2 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Move to:
              </span>
              {getAppStatus(selectedApp) !== 'shortlisted' && (
                <button
                  onClick={() => openShortlistModal(selectedApp)}
                  disabled={statusUpdating === selectedApp._id}
                  className="flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-amber-600 disabled:opacity-50"
                >
                  <Star size={12} /> Shortlist
                </button>
              )}
              {getAppStatus(selectedApp) !== 'interview' && (
                <button
                  onClick={() => void updateStatus(selectedApp._id, 'interview')}
                  disabled={statusUpdating === selectedApp._id}
                  className="flex items-center gap-1.5 rounded-full bg-indigo-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-indigo-600 disabled:opacity-50"
                >
                  <CalendarClock size={12} /> Interview
                </button>
              )}
              {getAppStatus(selectedApp) !== 'selected' && (
                <button
                  onClick={() => void updateStatus(selectedApp._id, 'selected')}
                  disabled={statusUpdating === selectedApp._id}
                  className="flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-emerald-600 disabled:opacity-50"
                >
                  <CheckCircle2 size={12} /> Select
                </button>
              )}
              {getAppStatus(selectedApp) !== 'rejected' && (
                <button
                  onClick={() => void updateStatus(selectedApp._id, 'rejected')}
                  disabled={statusUpdating === selectedApp._id}
                  className="flex items-center gap-1.5 rounded-full bg-red-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-red-600 disabled:opacity-50"
                >
                  <XCircle size={12} /> Reject
                </button>
              )}
              {getAppStatus(selectedApp) !== 'applied' && (
                <button
                  onClick={() => void updateStatus(selectedApp._id, 'applied')}
                  disabled={statusUpdating === selectedApp._id}
                  className="flex items-center gap-1.5 rounded-full bg-slate-400 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-slate-500 disabled:opacity-50"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              )}
            </div>

            <div className="no-scrollbar flex-1 space-y-6 overflow-y-auto p-6" data-lenis-prevent>
              {/* Interview & Task Tracking Card */}
              <div className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-orbitron text-xs font-bold uppercase tracking-wider text-indigo-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" /> Interview &amp; Task Management
                  </h3>
                  {trackingUpdating === selectedApp._id && (
                    <span className="font-mono text-[10px] uppercase tracking-wider text-indigo-500">
                      Saving...
                    </span>
                  )}
                </div>

                {/* Scheduled Interview & Automated Email Status */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Scheduled Interview &amp; Automated Emails
                      </p>
                      <p className="text-sm font-semibold text-slate-900">
                        {selectedApp.interviewScheduledAt
                          ? formatShortDateTime(selectedApp.interviewScheduledAt)
                          : 'Auto-calculated on next email send'}
                      </p>
                      <p className="flex items-center gap-1 font-mono text-[11px] text-slate-500">
                        <MapPin size={12} className="text-indigo-500" />
                        Location: {selectedApp.interviewLocation || '12B 16L'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={emailSending === `${selectedApp._id}:invite`}
                        onClick={() => void sendApplicationEmail(selectedApp._id, 'invite')}
                        className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Send size={11} />
                        {emailSending === `${selectedApp._id}:invite`
                          ? 'Sending...'
                          : selectedApp.interviewInviteSent
                            ? 'Resend Invite'
                            : 'Send Invite'}
                      </button>
                      <button
                        type="button"
                        disabled={emailSending === `${selectedApp._id}:reminder`}
                        onClick={() => void sendApplicationEmail(selectedApp._id, 'reminder')}
                        className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <Mail size={11} />
                        {emailSending === `${selectedApp._id}:reminder`
                          ? 'Sending...'
                          : selectedApp.interviewReminderSent
                            ? 'Resend Reminder'
                            : 'Send Reminder'}
                      </button>
                      {(getAppStatus(selectedApp) === 'shortlisted' || selectedApp.taskAssigned) && (
                        <button
                          type="button"
                          disabled={emailSending === `${selectedApp._id}:shortlist`}
                          onClick={() => void sendApplicationEmail(selectedApp._id, 'shortlist')}
                          className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                        >
                          <Send size={11} />
                          {emailSending === `${selectedApp._id}:shortlist`
                            ? 'Sending...'
                            : selectedApp.shortlistEmailSent
                              ? 'Resend Task Mail'
                              : 'Send Task Mail'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 font-mono text-[10px]">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold uppercase tracking-wider ${
                        selectedApp.interviewInviteSent
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      <Mail size={10} />
                      {selectedApp.interviewInviteSent
                        ? `Invite Sent${selectedApp.interviewInviteSentAt ? ` (${formatShortDateTime(selectedApp.interviewInviteSentAt)})` : ''}`
                        : 'Invite Not Sent'}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold uppercase tracking-wider ${
                        selectedApp.interviewReminderSent
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-700'
                      }`}
                    >
                      <Clock size={10} />
                      {selectedApp.interviewReminderSent
                        ? `1-Day Reminder Sent${selectedApp.interviewReminderSentAt ? ` (${formatShortDateTime(selectedApp.interviewReminderSentAt)})` : ''}`
                        : '1-Day Reminder Auto-Queued'}
                    </span>

                    {(selectedApp.shortlistEmailSent || getAppStatus(selectedApp) === 'shortlisted') && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold uppercase tracking-wider ${
                          selectedApp.shortlistEmailSent
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        <ClipboardList size={10} />
                        {selectedApp.shortlistEmailSent
                          ? `Task Mail Sent${selectedApp.shortlistEmailSentAt ? ` (${formatShortDateTime(selectedApp.shortlistEmailSentAt)})` : ''}`
                          : 'Task Mail Not Sent'}
                      </span>
                    )}
                  </div>

                  {(selectedApp.interviewInviteError ||
                    selectedApp.interviewReminderError ||
                    selectedApp.shortlistEmailError) && (
                    <p className="mt-2 font-mono text-[10px] text-red-600">
                      Last email note:{' '}
                      {selectedApp.shortlistEmailError ||
                        selectedApp.interviewInviteError ||
                        selectedApp.interviewReminderError}
                    </p>
                  )}
                </div>

                {/* Interview Attendance Section */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Interview Attendance
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-slate-700">
                        {selectedApp.interviewAttended
                          ? selectedApp.interviewAttendedAt
                            ? `Attended on ${formatShortDateTime(selectedApp.interviewAttendedAt)}`
                            : 'Marked as attended'
                          : 'Has not attended the interview yet'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={trackingUpdating === selectedApp._id}
                      onClick={() => {
                        const nextAttended = !selectedApp.interviewAttended;
                        void updateTracking(
                          selectedApp._id,
                          {
                            interviewAttended: nextAttended,
                            interviewAttendedAt: nextAttended
                              ? selectedApp.interviewAttendedAt || new Date().toISOString()
                              : null,
                          },
                          nextAttended ? 'Interview marked as attended' : 'Interview attendance cleared'
                        );
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition disabled:opacity-50 ${
                        selectedApp.interviewAttended
                          ? 'bg-sky-600 text-white hover:bg-sky-700'
                          : 'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <UserCheck size={13} />
                      {selectedApp.interviewAttended ? 'Attended' : 'Mark Attended'}
                    </button>
                  </div>

                  {selectedApp.interviewAttended && (
                    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
                      <div className="min-w-[210px] flex-1">
                        <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-slate-400">
                          When Attended (Date &amp; Time)
                        </label>
                        <input
                          type="datetime-local"
                          value={draftAttendedAt}
                          onChange={(e) => setDraftAttendedAt(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={trackingUpdating === selectedApp._id}
                        onClick={() => {
                          const nowIso = new Date().toISOString();
                          setDraftAttendedAt(toDateTimeLocalValue(nowIso));
                          void updateTracking(
                            selectedApp._id,
                            { interviewAttended: true, interviewAttendedAt: nowIso },
                            'Attendance timestamp set to now'
                          );
                        }}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                      >
                        Now
                      </button>
                      {isAttendedAtDirty && (
                        <button
                          type="button"
                          disabled={trackingUpdating === selectedApp._id}
                          onClick={() =>
                            void updateTracking(
                              selectedApp._id,
                              {
                                interviewAttended: true,
                                interviewAttendedAt: draftAttendedAt
                                  ? new Date(draftAttendedAt).toISOString()
                                  : null,
                              },
                              'Attendance time updated'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <Save size={12} /> Save Time
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Task Assignment & Completion Section */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Assigned Task
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-slate-700">
                        {selectedApp.taskAssigned
                          ? selectedApp.taskCompleted
                            ? 'Task assigned & completed'
                            : 'Task assigned — awaiting completion'
                          : 'No task assigned yet'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={trackingUpdating === selectedApp._id}
                        onClick={() => {
                          if (!selectedApp.taskAssigned) {
                            openAssignTaskModal(selectedApp);
                          } else {
                            void updateTracking(
                              selectedApp._id,
                              { taskAssigned: false },
                              'Task unassigned'
                            );
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          selectedApp.taskAssigned
                            ? 'bg-violet-600 text-white hover:bg-violet-700'
                            : 'border border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100'
                        }`}
                      >
                        <ClipboardList size={13} />
                        {selectedApp.taskAssigned ? 'Task Assigned' : 'Assign Task'}
                      </button>

                      <button
                        type="button"
                        disabled={!selectedApp.taskAssigned || trackingUpdating === selectedApp._id}
                        onClick={() => {
                          const nextCompleted = !selectedApp.taskCompleted;
                          void updateTracking(
                            selectedApp._id,
                            { taskCompleted: nextCompleted },
                            nextCompleted ? 'Task marked as completed' : 'Task marked as pending'
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          selectedApp.taskCompleted
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <ClipboardCheck size={13} />
                        {selectedApp.taskCompleted ? 'Completed' : 'Mark Completed'}
                      </button>
                    </div>
                  </div>

                  {selectedApp.taskAssigned && (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-slate-400">
                        {selectedApp.taskAssignedAt && (
                          <span>Assigned: {formatShortDateTime(selectedApp.taskAssignedAt)}</span>
                        )}
                        {selectedApp.taskCompleted && selectedApp.taskCompletedAt && (
                          <span className="text-emerald-600">
                            Completed: {formatShortDateTime(selectedApp.taskCompletedAt)}
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={draftTaskDetails}
                        onChange={(e) => setDraftTaskDetails(e.target.value)}
                        placeholder="Task description, instructions, or link..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={draftTaskDeadline}
                          onChange={(e) => setDraftTaskDeadline(e.target.value)}
                          placeholder="Deadline (e.g., Dec 30, 11:59 PM)"
                          className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
                        />
                        {isTaskDetailsDirty && (
                          <button
                            type="button"
                            disabled={trackingUpdating === selectedApp._id}
                            onClick={() =>
                              void updateTracking(
                                selectedApp._id,
                                { taskDetails: draftTaskDetails, taskDeadline: draftTaskDeadline },
                                'Task details saved'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-indigo-700 disabled:opacity-50"
                          >
                            <Save size={12} /> Save Task
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-5">
                  <h3 className="flex items-center gap-2 font-orbitron text-xs font-bold uppercase tracking-wider text-blue-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600" /> Basic Information
                  </h3>
                  <div className="space-y-2.5 text-sm">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">University Email</p>
                      <p className="font-medium text-slate-900">{selectedApp.universityEmail}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Personal Email</p>
                      <p className="font-medium text-slate-900">{selectedApp.personalEmail}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Semester</p>
                        <p className="font-medium text-slate-900">{selectedApp.currentSemester}</p>
                      </div>
                      {selectedApp.completedCredits && (
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Credits</p>
                          <p className="font-medium text-slate-900">{selectedApp.completedCredits}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-5">
                  <h3 className="flex items-center gap-2 font-orbitron text-xs font-bold uppercase tracking-wider text-blue-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600" /> Application Preferences
                  </h3>
                  <div className="space-y-2.5 text-sm">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Team Type</p>
                      <span className="inline-block rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-bold text-slate-700">
                        {selectedApp.teamType}
                      </span>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">First Choice</p>
                      <p className="font-bold text-slate-900">{selectedApp.firstPreference}</p>
                      {selectedApp.firstPreferenceSubsection && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                          <ChevronDown size={12} className="-rotate-90" /> {selectedApp.firstPreferenceSubsection}
                        </p>
                      )}
                    </div>
                    {selectedApp.secondPreference && (
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">Second Choice</p>
                        <p className="font-bold text-slate-900">{selectedApp.secondPreference}</p>
                        {selectedApp.secondPreferenceSubsection && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <ChevronDown size={12} className="-rotate-90" /> {selectedApp.secondPreferenceSubsection}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {(selectedApp.technicalSkills?.length ||
                selectedApp.softwareTools?.length ||
                selectedApp.comfortableTasks?.length ||
                selectedApp.clubInvolvement ||
                selectedApp.portfolioLinks) && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(selectedApp.technicalSkills?.length ||
                    selectedApp.softwareTools?.length ||
                    selectedApp.comfortableTasks?.length) && (
                    <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-5">
                      <h3 className="flex items-center gap-2 font-orbitron text-xs font-bold uppercase tracking-wider text-blue-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600" /> Skills & Tools
                      </h3>
                      {selectedApp.technicalSkills && selectedApp.technicalSkills.length > 0 && (
                        <div>
                          <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            Technical Skills
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedApp.technicalSkills.map((skill, i) => (
                              <span
                                key={i}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedApp.softwareTools && selectedApp.softwareTools.length > 0 && (
                        <div>
                          <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            Software Tools
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedApp.softwareTools.map((tool, i) => (
                              <span
                                key={i}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                              >
                                {tool}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedApp.comfortableTasks && selectedApp.comfortableTasks.length > 0 && (
                        <div>
                          <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            Comfortable Tasks
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedApp.comfortableTasks.map((task, i) => (
                              <span
                                key={i}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                              >
                                {task}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(selectedApp.clubInvolvement || selectedApp.portfolioLinks) && (
                    <div className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-5">
                      <h3 className="flex items-center gap-2 font-orbitron text-xs font-bold uppercase tracking-wider text-blue-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600" /> Additional Links
                      </h3>
                      {selectedApp.clubInvolvement && (
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            Club Involvements
                          </p>
                          <p className="whitespace-pre-wrap text-sm font-medium text-slate-800">
                            {selectedApp.clubInvolvement}
                          </p>
                        </div>
                      )}
                      {selectedApp.portfolioLinks && (
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                            Portfolio & Links
                          </p>
                          <a
                            href={selectedApp.portfolioLinks}
                            target="_blank"
                            rel="noreferrer"
                            className="break-all whitespace-pre-wrap text-sm font-medium text-blue-600 hover:underline"
                          >
                            {selectedApp.portfolioLinks}
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-4 border-t border-slate-100 pt-4">
                <h3 className="font-orbitron text-sm font-bold uppercase tracking-wider text-slate-900">
                  Written Responses
                </h3>
                {[
                  { title: 'Why Diganta?', value: selectedApp.whyDiganta },
                  { title: 'Aspects of Interest', value: selectedApp.aspectsOfInterest },
                  { title: 'Skills & Strengths', value: selectedApp.skillsOrStrengths },
                  { title: 'Relevant Experiences', value: selectedApp.relevantExperiences },
                  { title: 'Hopes to Learn', value: selectedApp.hopeToLearn },
                ].map((q) => (
                  <div key={q.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-blue-600">
                      {q.title}
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{q.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Assign Task Modal */}
      {assignTaskApp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-violet-600">
                  Assign Candidate Task
                </p>
                <h3 className="mt-1 font-orbitron text-lg font-bold text-slate-900">
                  {assignTaskApp.fullName}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {assignTaskApp.studentId} • {assignTaskApp.firstPreference}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTaskApp(null)}
                className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Task Instructions
                </label>
                <textarea
                  rows={4}
                  value={assignTaskDetails}
                  onChange={(e) => setAssignTaskDetails(e.target.value)}
                  placeholder="Describe the task, requirements, or paste a document/repo link..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 focus:border-violet-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Deadline (Optional)
                </label>
                <input
                  type="text"
                  value={assignTaskDeadline}
                  onChange={(e) => setAssignTaskDeadline(e.target.value)}
                  placeholder="e.g., Wednesday, Dec 30 at 11:59 PM"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-violet-500 focus:bg-white focus:outline-none"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={assignTaskSendMail}
                  onChange={(e) => setAssignTaskSendMail(e.target.checked)}
                  className="h-4 w-4 accent-violet-600"
                />
                <Mail size={14} className="text-violet-600" />
                Email task details to candidate immediately
              </label>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignTaskApp(null)}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmAssignTask()}
                className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-violet-700"
              >
                <ClipboardList size={13} />
                {assignTaskSendMail ? 'Assign & Email Task' : 'Save Task'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shortlist & Email Assigned Task Modal */}
      {shortlistModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-600">
                  Shortlist &amp; Automated Email
                </p>
                <h3 className="mt-1 font-orbitron text-lg font-bold text-slate-900">
                  {shortlistModal.mode === 'single' && shortlistModal.targetApp
                    ? `Shortlist ${shortlistModal.targetApp.fullName}`
                    : `Shortlist ${shortlistModal.ids.length} Selected Candidates`}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Moving status to <strong>Shortlisted</strong> will immediately email the assigned task to{' '}
                  {shortlistModal.mode === 'single' ? "the candidate's" : "each candidate's"} university &amp; personal
                  email.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShortlistModal(null)}
                className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Assigned Task Instructions
                </label>
                <textarea
                  rows={4}
                  value={shortlistTaskInput}
                  onChange={(e) => setShortlistTaskInput(e.target.value)}
                  placeholder="Enter the assigned task details, requirements, or submission link to include in the email..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 focus:border-amber-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Submission Deadline (Optional)
                </label>
                <input
                  type="text"
                  value={shortlistDeadlineInput}
                  onChange={(e) => setShortlistDeadlineInput(e.target.value)}
                  placeholder="e.g., Wednesday, Dec 30 at 11:59 PM"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-amber-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShortlistModal(null)}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmShortlist()}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-amber-600"
              >
                <Send size={13} /> Shortlist &amp; Send Task Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
