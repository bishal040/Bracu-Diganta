import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Search,
  Send,
  Mail,
  Trash2,
  Pencil,
  X,
  Calendar,
  Flag,
  ListTodo,
  Users,
} from 'lucide-react';
import { getPortalApiBaseUrl, ROLE_MAP, type PortalRole } from './roles';
import { useToast } from '../../components/ui/ToastProvider';

type TaskStatus = 'todo' | 'in_progress' | 'completed';
type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

interface MemberOption {
  email: string;
  name: string;
  role: PortalRole;
}

interface TeamTaskItem {
  _id: string;
  title: string;
  description: string;
  assignedTo: { email: string; name?: string }[];
  assignedByName: string;
  assignedByEmail: string;
  assignedByRole?: string;
  subteam: string;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string;
  completedAt?: string | null;
  emailSent?: boolean;
  emailSentAt?: string | null;
  emailError?: string;
  createdAt: string;
}

const PRIORITY_STYLE: Record<TaskPriority, { label: string; cls: string }> = {
  low: { label: 'Low', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  medium: { label: 'Medium', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  high: { label: 'High', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  urgent: { label: 'Urgent', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const STATUS_STYLE: Record<TaskStatus, { label: string; cls: string; icon: React.ReactNode }> = {
  todo: {
    label: 'To Do',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: <Circle size={12} />,
  },
  in_progress: {
    label: 'In Progress',
    cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: <Clock size={12} />,
  },
  completed: {
    label: 'Completed',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: <CheckCircle2 size={12} />,
  },
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface TaskManagerProps {
  user: User;
  canManage: boolean;
}

export const TaskManager: React.FC<TaskManagerProps> = ({ user, canManage: propCanManage }) => {
  const { showToast } = useToast();
  const apiBase = getPortalApiBaseUrl();

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<TeamTaskItem[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [canManage, setCanManage] = useState(propCanManage);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [memberSubteam, setMemberSubteam] = useState('');
  const [currentUserEmail, setCurrentUserEmail] = useState((user.email || '').toLowerCase());

  const [filterMode, setFilterMode] = useState<'all' | 'mine' | TaskStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Composer state
  const [showComposer, setShowComposer] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subteam, setSubteam] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [deadline, setDeadline] = useState('');
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [customEmailInput, setCustomEmailInput] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/tasks`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTasks(data.tasks || []);
        setMembers(data.members || []);
        if (typeof data.canManage === 'boolean') setCanManage(data.canManage);
        if (typeof data.isSuperAdmin === 'boolean') setIsSuperAdmin(data.isSuperAdmin);
        if (typeof data.memberSubteam === 'string') {
          setMemberSubteam(data.memberSubteam);
          if (!data.isSuperAdmin && data.memberSubteam) setSubteam(data.memberSubteam);
        }
        if (data.currentUserEmail) setCurrentUserEmail(data.currentUserEmail);
      } else {
        showToast(data.error || 'Could not load tasks.', 'error');
      }
    } catch (err) {
      console.error('Failed to load tasks:', err);
      showToast('Failed to reach server for tasks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiBase, user, showToast]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const resetComposer = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setSubteam('');
    setPriority('medium');
    setDeadline('');
    setSelectedEmails([]);
    setCustomEmailInput('');
    setSendEmail(true);
    setShowComposer(false);
  };

  const openEdit = (task: TeamTaskItem) => {
    setEditingId(task._id);
    setTitle(task.title);
    setDescription(task.description || '');
    setSubteam(task.subteam || '');
    setPriority(task.priority || 'medium');
    setDeadline(task.deadline || '');
    setSelectedEmails((task.assignedTo || []).map((a) => a.email.toLowerCase()));
    setCustomEmailInput('');
    setSendEmail(false);
    setShowComposer(true);
  };

  const toggleEmail = (email: string) => {
    const clean = email.trim().toLowerCase();
    setSelectedEmails((prev) =>
      prev.includes(clean) ? prev.filter((e) => e !== clean) : [...prev, clean]
    );
  };

  const handleAddCustomEmail = () => {
    const clean = customEmailInput.trim().toLowerCase();
    if (!clean) return;
    if (!EMAIL_REGEX.test(clean)) {
      showToast(`Invalid email: ${clean}`, 'error');
      return;
    }
    if (!selectedEmails.includes(clean)) {
      setSelectedEmails((prev) => [...prev, clean]);
    }
    setCustomEmailInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Please enter a task title.', 'error');
      return;
    }

    setSaving(true);
    try {
      const token = await user.getIdToken();
      const isEdit = Boolean(editingId);
      const res = await fetch(isEdit ? `${apiBase}/tasks/${editingId}` : `${apiBase}/tasks`, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          subteam: subteam.trim(),
          priority,
          deadline: deadline.trim(),
          assignedTo: selectedEmails,
          sendEmail: !isEdit && sendEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to save task.', 'error');
        return;
      }

      if (isEdit) {
        setTasks((prev) => prev.map((t) => (t._id === editingId ? data.task : t)));
        showToast('Task updated.', 'success');
      } else {
        setTasks((prev) => [data.task, ...prev]);
        if (sendEmail && selectedEmails.length > 0) {
          if (data.emailSent) {
            showToast(`Task assigned & emailed to ${selectedEmails.length} member(s)!`, 'success');
          } else {
            showToast(`Task created, but email failed: ${data.emailError || 'Check SMTP'}`, 'error');
          }
        } else {
          showToast('Task created.', 'success');
        }
      }
      resetComposer();
    } catch (err) {
      console.error('Error saving task:', err);
      showToast('Failed to save task.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, status: TaskStatus) => {
    setUpdatingId(taskId);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/tasks/${taskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTasks((prev) => prev.map((t) => (t._id === taskId ? data.task : t)));
      } else {
        showToast(data.error || 'Could not update task status.', 'error');
      }
    } catch (err) {
      console.error('Failed to update task status:', err);
      showToast('Failed to update task status.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (taskId: string) => {
    setUpdatingId(taskId);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${apiBase}/tasks/${taskId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTasks((prev) => prev.filter((t) => t._id !== taskId));
        showToast('Task deleted.', 'success');
      } else {
        showToast(data.error || 'Failed to delete task.', 'error');
      }
    } catch (err) {
      console.error('Failed to delete task:', err);
      showToast('Failed to delete task.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center font-mono text-sm text-slate-500">
        Loading team tasks...
      </div>
    );
  }

  const todoCount = tasks.filter((t) => t.status === 'todo').length;
  const inProgressCount = tasks.filter((t) => t.status === 'in_progress').length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const myTasksCount = tasks.filter((t) =>
    (t.assignedTo || []).some((a) => a.email.toLowerCase() === currentUserEmail)
  ).length;

  const filteredTasks = tasks.filter((t) => {
    if (filterMode === 'mine') {
      const assigned = (t.assignedTo || []).some((a) => a.email.toLowerCase() === currentUserEmail);
      if (!assigned) return false;
    } else if (filterMode !== 'all' && t.status !== filterMode) {
      return false;
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.subteam || '').toLowerCase().includes(q) ||
      (t.assignedTo || []).some(
        (a) => a.email.toLowerCase().includes(q) || (a.name || '').toLowerCase().includes(q)
      )
    );
  });

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-slate-100 p-3 text-slate-700">
            <ListTodo size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Total Tasks</p>
            <p className="text-xl font-bold text-slate-900 sm:text-2xl">{tasks.length}</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
            <Circle size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">To Do</p>
            <p className="text-xl font-bold text-amber-600 sm:text-2xl">{todoCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
            <Clock size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">In Progress</p>
            <p className="text-xl font-bold text-indigo-600 sm:text-2xl">{inProgressCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Completed</p>
            <p className="text-xl font-bold text-emerald-600 sm:text-2xl">{completedCount}</p>
          </div>
        </div>
      </div>

      {/* Filters & Assign Button */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: 'All', count: tasks.length },
              { key: 'mine', label: 'My Tasks', count: myTasksCount },
              { key: 'todo', label: 'To Do', count: todoCount },
              { key: 'in_progress', label: 'In Progress', count: inProgressCount },
              { key: 'completed', label: 'Completed', count: completedCount },
            ] as const
          ).map((tab) => {
            const active = filterMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterMode(tab.key)}
                className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}{' '}
                <span className={active ? 'text-slate-300' : 'text-slate-400'}>({tab.count})</span>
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
              placeholder="Search tasks or assignees..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {canManage && (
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
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-blue-600"
            >
              <Plus size={14} /> Assign Task
            </button>
          )}
        </div>
      </div>

      {/* Assign / Edit Task Composer */}
      {canManage && showComposer && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-orbitron text-sm font-bold uppercase tracking-wider text-slate-900">
              <ListTodo size={16} className="text-blue-600" />
              {editingId ? 'Edit Task' : 'Assign New Team Task'}
            </h3>
            <button
              type="button"
              onClick={resetComposer}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="md:col-span-2">
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Task Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Finalize Flight Computer PCB Rev 2"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Sub-team {!isSuperAdmin ? '(Your Team)' : '(Optional)'}
              </label>
              {isSuperAdmin ? (
                <select
                  value={subteam}
                  onChange={(e) => setSubteam(e.target.value)}
                  className="w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                >
                  <option value="">All / General</option>
                  <optgroup label="Technical Subsystems">
                    <option value="Embedded Systems Subsystem">Embedded Systems Subsystem</option>
                    <option value="Communications & Data Handling Subsystem">
                      Communications &amp; Data Handling Subsystem
                    </option>
                    <option value="Mechanical Subsystem">Mechanical Subsystem</option>
                    <option value="Computational Intelligence Subsystem">
                      Computational Intelligence Subsystem
                    </option>
                  </optgroup>
                  <optgroup label="Operational Divisions">
                    <option value="Operations Division">Operations Division</option>
                    <option value="Outreach & Engagement Division">Outreach &amp; Engagement Division</option>
                    <option value="Media & Marketing Division">Media &amp; Marketing Division</option>
                  </optgroup>
                </select>
              ) : (
                <div className="flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-semibold text-slate-700">
                  {memberSubteam || 'Unassigned (ask Super Admin)'}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Deadline
                </label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 font-mono text-xs focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Task Instructions / Details
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add requirements, links, deliverables, or acceptance criteria..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Assign Members Picker */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                <Users size={13} className="text-blue-600" />
                Assign To ({selectedEmails.length} selected)
              </span>
              {selectedEmails.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedEmails([])}
                  className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700"
                >
                  Clear all
                </button>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {members.map((m) => {
                const picked = selectedEmails.includes(m.email);
                return (
                  <button
                    key={m.email}
                    type="button"
                    onClick={() => toggleEmail(m.email)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                      picked
                        ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                    }`}
                  >
                    <span className="font-medium">{m.name || m.email}</span>
                    <span
                      className={`font-mono text-[9px] uppercase ${
                        picked ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      ({ROLE_MAP[m.role]?.shortLabel || m.role})
                    </span>
                  </button>
                );
              })}
            </div>

            {isSuperAdmin && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  value={customEmailInput}
                  onChange={(e) => setCustomEmailInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomEmail();
                    }
                  }}
                  placeholder="Or add any other email address..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddCustomEmail}
                  disabled={!customEmailInput.trim()}
                  className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white hover:bg-blue-600 disabled:opacity-40"
                >
                  <Plus size={12} /> Add Email
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            {!editingId ? (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                <Mail size={14} className="text-blue-600" />
                Email assigned member(s) immediately
              </label>
            ) : (
              <span />
            )}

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
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Send size={13} />
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Assign Task'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-14 text-center">
          <ListTodo size={28} className="mx-auto text-slate-300" />
          <p className="mt-3 font-mono text-sm text-slate-500">No tasks found.</p>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowComposer(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-blue-600"
            >
              <Plus size={14} /> Assign First Task
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const pStyle = PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.medium;
            const sStyle = STATUS_STYLE[task.status] || STATUS_STYLE.todo;
            const isAssignedToMe = (task.assignedTo || []).some(
              (a) => a.email.toLowerCase() === currentUserEmail
            );
            const canChangeStatus = canManage || isAssignedToMe;

            return (
              <div
                key={task._id}
                className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${sStyle.cls}`}
                      >
                        {sStyle.icon} {sStyle.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${pStyle.cls}`}
                      >
                        <Flag size={10} /> {pStyle.label}
                      </span>
                      {task.subteam && (
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          {task.subteam}
                        </span>
                      )}
                      {task.deadline && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                          <Calendar size={11} /> Due: {task.deadline}
                        </span>
                      )}
                      {task.emailSent && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-600">
                          <Mail size={10} /> Emailed
                        </span>
                      )}
                    </div>

                    <h3
                      className={`font-orbitron text-base font-bold ${
                        task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </h3>

                    {task.description && (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                        {task.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canChangeStatus && (
                      <select
                        value={task.status}
                        disabled={updatingId === task._id}
                        onChange={(e) => void handleStatusChange(task._id, e.target.value as TaskStatus)}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-50"
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    )}

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(task)}
                          title="Edit task"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:bg-slate-50 hover:text-blue-600"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === task._id}
                          onClick={() => void handleDelete(task._id)}
                          title="Delete task"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Assignees & Meta */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Assigned:
                    </span>
                    {task.assignedTo && task.assignedTo.length > 0 ? (
                      task.assignedTo.map((a) => (
                        <span
                          key={a.email}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] text-slate-700"
                        >
                          {a.name ? `${a.name} (${a.email})` : a.email}
                        </span>
                      ))
                    ) : (
                      <span className="font-mono text-[11px] text-slate-400">Unassigned</span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    By {task.assignedByName || task.assignedByEmail}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
