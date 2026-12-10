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
} from 'lucide-react';
import { getCareersApiUrl } from './roles';
import { useToast } from '../../components/ui/ToastProvider';

type ApplicationStatus = 'applied' | 'shortlisted' | 'selected' | 'rejected';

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
  { key: 'selected', label: 'Selected' },
  { key: 'rejected', label: 'Rejected' },
];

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
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [teamFilter, setTeamFilter] = useState('All');
  const [activeTab, setActiveTab] = useState<'all' | ApplicationStatus>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null);

  const apiUrl = getCareersApiUrl();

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

  const updateStatus = async (id: string, status: ApplicationStatus) => {
    setStatusUpdating(id);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${apiUrl}/applications/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (data.success) {
        setApplications((prev) => prev.map((app) => (app._id === id ? { ...app, status } : app)));
        if (selectedApp && selectedApp._id === id) {
          setSelectedApp({ ...selectedApp, status });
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

  const bulkUpdateStatus = async (status: ApplicationStatus) => {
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
        body: JSON.stringify({ ids, status }),
      });
      const data = await response.json();
      if (data.success) {
        setApplications((prev) => prev.map((app) => (ids.includes(app._id) ? { ...app, status } : app)));
        setSelectedIds(new Set());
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
  const selectedCount = applications.filter((a) => getAppStatus(a) === 'selected').length;
  const rejectedCount = applications.filter((a) => getAppStatus(a) === 'rejected').length;

  const filteredApplications = applications.filter((app) => {
    const matchesSearch =
      (app.fullName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.studentId || '').includes(searchQuery) ||
      (app.universityEmail || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesDept = departmentFilter === 'All' ? true : app.department === departmentFilter;
    const matchesTeam = teamFilter === 'All' ? true : app.teamType === teamFilter;
    const matchesTab = activeTab === 'all' ? true : getAppStatus(app) === activeTab;
    return matchesSearch && matchesDept && matchesTeam && matchesTab;
  });

  const uniqueDepartments = ['All', ...Array.from(new Set(applications.map((a) => a.department)))];

  const exportToCSV = () => {
    const headers = [
      'Date',
      'Status',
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

  return (
    <div className="space-y-6">
      {/* Analytics Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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

      {/* Bulk Action Toolbar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-900 p-4">
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-white">
            {selectedIds.size} selected
          </span>
          <div className="h-4 w-px bg-slate-600" />
          <button
            onClick={() => void bulkUpdateStatus('shortlisted')}
            disabled={statusUpdating === 'bulk'}
            className="rounded-full bg-amber-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-amber-600 disabled:opacity-50"
          >
            <Star size={12} className="-mt-0.5 mr-1 inline" /> Shortlist
          </button>
          <button
            onClick={() => void bulkUpdateStatus('selected')}
            disabled={statusUpdating === 'bulk'}
            className="rounded-full bg-emerald-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-emerald-600 disabled:opacity-50"
          >
            <CheckCircle2 size={12} className="-mt-0.5 mr-1 inline" /> Select
          </button>
          <button
            onClick={() => void bulkUpdateStatus('rejected')}
            disabled={statusUpdating === 'bulk'}
            className="rounded-full bg-red-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-red-600 disabled:opacity-50"
          >
            <XCircle size={12} className="-mt-0.5 mr-1 inline" /> Reject
          </button>
          <button
            onClick={() => void bulkUpdateStatus('applied')}
            disabled={statusUpdating === 'bulk'}
            className="rounded-full bg-slate-600 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-slate-500 disabled:opacity-50"
          >
            <RotateCcw size={12} className="-mt-0.5 mr-1 inline" /> Reset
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

      {/* Search and Filters Toolbar */}
      <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row">
        <div className="relative w-full lg:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            placeholder="Search by Name, ID, or Email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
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
          <table className="w-full min-w-[860px] border-collapse text-left">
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
                <div className="mt-1 flex items-center gap-2">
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
                  onClick={() => void updateStatus(selectedApp._id, 'shortlisted')}
                  disabled={statusUpdating === selectedApp._id}
                  className="flex items-center gap-1.5 rounded-full bg-amber-500 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-amber-600 disabled:opacity-50"
                >
                  <Star size={12} /> Shortlist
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
    </div>
  );
};
