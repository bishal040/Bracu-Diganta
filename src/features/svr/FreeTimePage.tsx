import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  Users,
  BookOpen,
  Calendar,
  X,
  Check,
  LogOut,
  ShieldCheck,
  ClipboardList,
  Megaphone,
  Menu,
  ArrowLeft,
  ListTodo,
} from 'lucide-react';
import { svrAuth, svrProvider } from './firebase';
import { auth as digantaAuth } from '../../config/firebase';
import {
  ROLE_MAP,
  type PortalRole,
  fetchMyPortalProfile,
  isAdminRole,
  isSuperAdminRole,
} from '../portal/roles';

const RecruitmentManager = lazy(() =>
  import('../portal/RecruitmentManager').then((m) => ({ default: m.RecruitmentManager }))
);
const AdminBlogManager = lazy(() =>
  import('../../components/pages/AdminBlogManager').then((m) => ({ default: m.AdminBlogManager }))
);
const RoleManager = lazy(() =>
  import('../portal/RoleManager').then((m) => ({ default: m.RoleManager }))
);
const AnnouncementManager = lazy(() =>
  import('../portal/AnnouncementManager').then((m) => ({ default: m.AnnouncementManager }))
);
const TaskManager = lazy(() =>
  import('../portal/TaskManager').then((m) => ({ default: m.TaskManager }))
);
const MemberDirectoryManager = lazy(() =>
  import('../portal/MemberDirectoryManager').then((m) => ({ default: m.MemberDirectoryManager }))
);

const API_URL = import.meta.env.VITE_SVR_API_URL || 'https://svr-avh9.onrender.com/api/users';
const digantaProvider = new GoogleAuthProvider();

function getAuthOrder(): Array<{ auth: Auth; provider: GoogleAuthProvider; label: string }> {
  const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const useDigantaFirst =
    host.includes('bracudiganta.com') || host.endsWith('.github.io');

  const digantaEntry = { auth: digantaAuth, provider: digantaProvider, label: 'bracu-diganta' };
  const svrEntry = { auth: svrAuth, provider: svrProvider, label: 'free-time-checker' };
  return useDigantaFirst ? [digantaEntry, svrEntry] : [svrEntry, digantaEntry];
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code || '';
  const msg = (err as { message?: string } | null)?.message || '';
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Sign-in domain "${host}" is not authorized in Firebase Auth settings.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google Sign-In. Please check your connection and try again.';
  }
  return msg || 'Google sign-in failed. Please try again.';
}

type PortalTab =
  | 'routine'
  | 'announcements'
  | 'tasks'
  | 'applications'
  | 'directory'
  | 'blogs'
  | 'roles';

const DAYS = [
  { id: 'SUN', short: 'Sun', full: 'Sunday' },
  { id: 'MON', short: 'Mon', full: 'Monday' },
  { id: 'TUE', short: 'Tue', full: 'Tuesday' },
  { id: 'WED', short: 'Wed', full: 'Wednesday' },
  { id: 'THU', short: 'Thu', full: 'Thursday' },
  { id: 'FRI', short: 'Fri', full: 'Friday' },
  { id: 'SAT', short: 'Sat', full: 'Saturday' },
] as const;

const SLOTS = [
  { id: '08:00-09:20', start: '8:00 AM', end: '9:20 AM', shortStart: '8:00a', from: 480, to: 560 },
  { id: '09:30-10:50', start: '9:30 AM', end: '10:50 AM', shortStart: '9:30a', from: 570, to: 650 },
  { id: '11:00-12:20', start: '11:00 AM', end: '12:20 PM', shortStart: '11:00a', from: 660, to: 740 },
  { id: '12:30-13:50', start: '12:30 PM', end: '1:50 PM', shortStart: '12:30p', from: 750, to: 830 },
  { id: '14:00-15:20', start: '2:00 PM', end: '3:20 PM', shortStart: '2:00p', from: 840, to: 920 },
  { id: '15:30-16:50', start: '3:30 PM', end: '4:50 PM', shortStart: '3:30p', from: 930, to: 1010 },
  { id: '17:00-18:20', start: '5:00 PM', end: '6:20 PM', shortStart: '5:00p', from: 1020, to: 1100 },
] as const;

type DayId = (typeof DAYS)[number]['id'];
type MobileView = 'schedule' | 'setup';

type TimeBlock = {
  day?: string;
  startTime?: string;
  endTime?: string;
};

type Section = {
  sectionId?: string | number;
  courseCode?: string;
  courseName?: string;
  faculties?: string;
  sectionName?: string;
  sectionSchedule?: string | { classSchedules?: TimeBlock[] };
  labSchedules?: string | TimeBlock[];
  roomName?: string;
  roomNumber?: string;
  labRoomName?: string;
  labCourseCode?: string;
};

type Person = {
  uid: string;
  name?: string | null;
  email?: string | null;
  photo?: string | null;
  courses?: Section[];
};

type Meeting = {
  type: 'theory' | 'lab';
  day: string;
  from: number;
  to: number;
  text: string;
  room: string;
  labCode?: string;
};

type Cell = {
  free: Person[];
  busy: { user: Person; codes: string[] }[];
};

type Suggestion = Cell & {
  day: (typeof DAYS)[number];
  slot: (typeof SLOTS)[number];
  order: number;
};

type CourseGroup = {
  code: string;
  courseName: string;
  searchKey: string;
  sections: Section[];
};

/* ---------- Shared Tailwind class strings ---------- */

const panelTitle = 'font-orbitron text-sm font-bold tracking-tight text-slate-900 sm:text-base';
const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600';
const btnGhost =
  'inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm';
const btnSmall =
  'min-h-8 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-emerald-500 hover:text-emerald-700 disabled:cursor-default disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-700';
const btnDanger =
  'min-h-7 shrink-0 rounded-md px-2 py-0.5 text-xs font-medium text-red-600 transition hover:bg-red-50';
const panelFlex = 'flex min-h-0 flex-col gap-3 py-4';
const scrollContainer = 'overflow-y-auto overscroll-contain no-scrollbar';
const fieldText = 'text-base sm:text-sm';

/* ---------- Module cache & Helpers ---------- */

let schedulesCache: Section[] | null = null;
let schedulesPromise: Promise<Section[]> | null = null;

function loadSchedulesOnce(): Promise<Section[]> {
  if (schedulesCache) return Promise.resolve(schedulesCache);
  if (!schedulesPromise) {
    schedulesPromise = fetch(`${import.meta.env.BASE_URL}svr/schedules.json`)
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load schedule catalog');
        return r.json() as Promise<Section[] | { courses?: Section[] }>;
      })
      .then((data) => {
        const list = Array.isArray(data) ? data : data.courses || [];
        schedulesCache = list;
        return list;
      })
      .catch((err) => {
        schedulesPromise = null;
        throw err;
      });
  }
  return schedulesPromise;
}

const toMins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const heat = (share: number) =>
  share <= 0 ? 'rgb(241 245 249)' : `rgba(16, 185, 129, ${(0.14 + share * 0.54).toFixed(2)})`;

// Cache parsed schedules per Section object reference to eliminate repeated JSON.parse calls
const meetingsWeakCache = new WeakMap<Section, Meeting[]>();
const slotKeysWeakCache = new WeakMap<Section, string[]>();

function meetings(course: Section | null | undefined): Meeting[] {
  if (!course) return [];
  const cached = meetingsWeakCache.get(course);
  if (cached) return cached;

  const list: Meeting[] = [];

  if (course.sectionSchedule) {
    try {
      const s =
        typeof course.sectionSchedule === 'string'
          ? (JSON.parse(course.sectionSchedule) as { classSchedules?: TimeBlock[] })
          : course.sectionSchedule;
      (s.classSchedules || []).forEach((c) => {
        if (c.day && c.startTime && c.endTime) {
          list.push({
            type: 'theory',
            day: c.day.slice(0, 3).toUpperCase(),
            from: toMins(c.startTime),
            to: toMins(c.endTime),
            text: `${c.day.slice(0, 3)} ${c.startTime.slice(0, 5)}–${c.endTime.slice(0, 5)}`,
            room: course.roomName || course.roomNumber || '',
          });
        }
      });
    } catch {
      /* ignore malformed theory schedule */
    }
  }

  if (course.labSchedules) {
    try {
      const labs =
        typeof course.labSchedules === 'string'
          ? (JSON.parse(course.labSchedules) as TimeBlock[])
          : course.labSchedules;
      (labs || []).forEach((c) => {
        if (c.day && c.startTime && c.endTime) {
          const room = course.labRoomName ? ` (${course.labRoomName})` : '';
          list.push({
            type: 'lab',
            day: c.day.slice(0, 3).toUpperCase(),
            from: toMins(c.startTime),
            to: toMins(c.endTime),
            text: `Lab: ${c.day.slice(0, 3)} ${c.startTime.slice(0, 5)}–${c.endTime.slice(0, 5)}${room}`,
            room: course.labRoomName || '',
            labCode: course.labCourseCode || '',
          });
        }
      });
    } catch {
      /* ignore malformed lab schedule */
    }
  }

  meetingsWeakCache.set(course, list);
  return list;
}

function slotEntriesForSection(course: Section): { key: string; label: string }[] {
  const mList = meetings(course);
  const out: { key: string; label: string }[] = [];
  for (const m of mList) {
    for (const slot of SLOTS) {
      if (Math.max(m.from, slot.from) < Math.min(m.to, slot.to)) {
        const key = `${m.day}|${slot.id}`;
        const label = m.type === 'lab' ? `${course.courseCode} (Lab)` : course.courseCode || '';
        out.push({ key, label });
      }
    }
  }
  return out;
}

function slotKeysForSection(course: Section): string[] {
  const cached = slotKeysWeakCache.get(course);
  if (cached) return cached;
  const keys = slotEntriesForSection(course).map((e) => e.key);
  slotKeysWeakCache.set(course, keys);
  return keys;
}

function busyMapFor(courses: Section[]) {
  const map = new Map<string, string[]>();
  for (const course of courses) {
    for (const { key, label } of slotEntriesForSection(course)) {
      if (!label) continue;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, [label]);
      } else if (!existing.includes(label)) {
        existing.push(label);
      }
    }
  }
  return map;
}

const sameId = (a: string | number | undefined, b: string | number | undefined) => String(a) === String(b);

/* ---------- Memoized Subcomponents ---------- */

const Avatar = memo(function Avatar({
  person,
  size = 28,
}: {
  person?: { name?: string | null; photo?: string | null };
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: size * 0.42 };
  if (person?.photo) {
    return (
      <img
        className="shrink-0 rounded-full bg-slate-200 object-cover ring-1 ring-slate-200/80"
        style={style}
        src={person.photo}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-400 font-semibold text-emerald-950"
      style={style}
    >
      {(person?.name || '?').charAt(0).toUpperCase()}
    </span>
  );
});

const Landing = memo(function Landing({
  onLogin,
  loggingIn,
  authError,
}: {
  onLogin: () => void;
  loggingIn: boolean;
  authError?: string;
}) {
  const demo = [
    [1, 0.75, 0.5, 1, 0.25],
    [0.5, 1, 1, 0.75, 0],
    [0.25, 0.5, 0.75, 1, 1],
    [1, 0.25, 0, 0.5, 0.75],
  ];
  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-8 px-5 sm:px-6 md:grid-cols-[1.1fr_0.9fr] md:gap-12">
      <div className="order-2 grid justify-items-start gap-5 md:order-1">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-xs font-semibold tracking-wide text-emerald-800">
          BRACU Diganta Member Portal
        </span>
        <h1 className="font-orbitron text-[2rem] font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.06]">
          Stop asking “when are you free?”
        </h1>
        <p className="max-w-md text-base text-slate-600 sm:text-lg">
          Add your sections once. Pick who’s coming. See the slots where everyone is out of class.
        </p>
        {authError && (
          <div
            role="alert"
            className="w-full max-w-md rounded-xl border border-red-200 bg-red-50 px-4 py-3 font-mono text-xs text-red-700"
          >
            {authError}
          </div>
        )}
        <button
          disabled={loggingIn}
          className={`inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 sm:w-auto ${focusRing}`}
          onClick={onLogin}
        >
          {loggingIn ? 'Connecting…' : 'Continue with Google'}
        </button>
      </div>
      <div
        className="order-1 mx-auto grid w-full max-w-xs gap-1.5 sm:max-w-sm md:order-2 md:max-w-none"
        aria-hidden="true"
      >
        {demo.map((row, y) => (
          <div className="grid grid-cols-5 gap-1.5" key={y}>
            {row.map((r, x) => (
              <span key={x} className="aspect-[1.4] rounded-lg" style={{ backgroundColor: heat(r) }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
});

const PersonRow = memo(function PersonRow({
  person,
  isSelf,
  selected,
  canDelete,
  onToggle,
  onDelete,
}: {
  person: Person;
  isSelf: boolean;
  selected: boolean;
  canDelete: boolean;
  onToggle: (uid: string) => void;
  onDelete: (person: Person) => void;
}) {
  return (
    <li>
      <div className="flex items-center gap-1">
        <button
          className={`flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1 text-left transition ${focusRing} ${
            selected
              ? 'text-slate-900 hover:bg-slate-100/70'
              : 'text-slate-500 opacity-55 hover:bg-slate-100/60'
          }`}
          onClick={() => onToggle(person.uid)}
          aria-pressed={selected}
        >
          <Avatar person={person} size={24} />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">
            {person.name}
            {isSelf && <em className="not-italic text-slate-400"> (you)</em>}
          </span>
          <span
            className={`grid size-[17px] shrink-0 place-items-center rounded-[4px] border-[1.5px] transition ${
              selected
                ? 'border-emerald-500 bg-emerald-400 text-emerald-950'
                : 'border-slate-300 text-transparent'
            }`}
            aria-hidden="true"
          >
            <Check className="size-3 stroke-[3]" />
          </span>
        </button>
        {canDelete && (
          <button
            className={`${btnDanger} ${focusRing}`}
            onClick={() => onDelete(person)}
            title={`Remove ${person.name}`}
          >
            Remove
          </button>
        )}
      </div>
    </li>
  );
});

/* ---------- Page ---------- */

export function FreeTimePage() {
  const [user, setUser] = useState<User | null>(null);
  const [portalRole, setPortalRole] = useState<PortalRole>('probational_member');
  const [memberSubteam, setMemberSubteam] = useState('');
  const [teamMemberEmails, setTeamMemberEmails] = useState<string[]>([]);
  const [serverIsAdmin, setServerIsAdmin] = useState(false);
  const [serverIsSuperAdmin, setServerIsSuperAdmin] = useState(false);
  const [roleResolved, setRoleResolved] = useState(false);
  const [portalAuthorized, setPortalAuthorized] = useState(false);
  const [verifyingAccess, setVerifyingAccess] = useState(false);
  const [authError, setAuthError] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [schedulesData, setSchedulesData] = useState<Section[]>(() => schedulesCache || []);
  const [allUsers, setAllUsers] = useState<Person[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [myCourses, setMyCourses] = useState<Section[]>([]);

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [peopleFilter, setPeopleFilter] = useState('');
  const [pickedSection, setPickedSection] = useState<Record<string, string | number>>({});
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [showFriday, setShowFriday] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [bestDay, setBestDay] = useState<'ALL' | DayId>('ALL');
  const [mobileView, setMobileView] = useState<MobileView>('schedule');

  const mainScrollRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const svrUserRef = useRef<User | null>(null);
  const digantaUserRef = useRef<User | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3200);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const fetchAllUsers = useCallback(
    async (uid: string) => {
      setLoadingUsers(true);
      try {
        const res = await fetch(`${API_URL}?t=${Date.now()}`);
        if (!res.ok) throw new Error('load failed');
        const data = (await res.json()) as Person[];
        setAllUsers(data);
        const me = data.find((u) => u.uid === uid);
        setMyCourses(me?.courses || []);
      } catch (e) {
        console.error(e);
        flash('Could not load people. The server may be waking up — try again in a moment.');
      } finally {
        setLoadingUsers(false);
      }
    },
    [flash]
  );

  useEffect(() => {
    const syncActiveUser = () => {
      const next = svrUserRef.current ?? digantaUserRef.current;
      setUser(next);
      setLoggingIn(false);
      if (!next) {
        setPortalRole('probational_member');
        setServerIsAdmin(false);
        setServerIsSuperAdmin(false);
        setRoleResolved(false);
        setPortalAuthorized(false);
        setVerifyingAccess(false);
        setMyCourses([]);
        setAllUsers([]);
      } else {
        setPortalRole('probational_member');
        setServerIsAdmin(false);
        setServerIsSuperAdmin(false);
        setRoleResolved(false);
        setPortalAuthorized(false);
        setVerifyingAccess(true);
        setAuthError('');
      }
    };

    const unsubSvr = onAuthStateChanged(svrAuth, (next) => {
      svrUserRef.current = next;
      syncActiveUser();
    });
    const unsubDiganta = onAuthStateChanged(digantaAuth, (next) => {
      digantaUserRef.current = next;
      syncActiveUser();
    });

    getRedirectResult(digantaAuth).catch((err) => {
      console.error('Redirect sign-in error (diganta):', err);
      setAuthError(formatAuthError(err));
      setLoggingIn(false);
    });
    getRedirectResult(svrAuth).catch((err) => {
      console.error('Redirect sign-in error (svr):', err);
      setAuthError(formatAuthError(err));
      setLoggingIn(false);
    });

    return () => {
      unsubSvr();
      unsubDiganta();
    };
  }, []);

  // Verify backend portal authorization BEFORE loading schedules or SVR data
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      const profile = await fetchMyPortalProfile(user);
      if (cancelled) return;

      if (!profile.authorized) {
        setPortalAuthorized(false);
        setRoleResolved(false);
        setServerIsAdmin(false);
        setServerIsSuperAdmin(false);
        setVerifyingAccess(false);
        setAuthError(
          profile.error || 'Access denied. Only authorized BRACU Diganta members can access this portal.'
        );
        await Promise.all([
          signOut(svrAuth).catch(() => undefined),
          signOut(digantaAuth).catch(() => undefined),
        ]);
        return;
      }

      setPortalRole(profile.role);
      setMemberSubteam(profile.subteam || '');
      setTeamMemberEmails(profile.teamMemberEmails || []);
      setServerIsAdmin(profile.isAdmin);
      setServerIsSuperAdmin(profile.isSuperAdmin);
      setRoleResolved(true);
      setPortalAuthorized(true);
      setVerifyingAccess(false);

      if (schedulesCache) {
        setSchedulesData(schedulesCache);
      } else {
        loadSchedulesOnce()
          .then((list) => {
            if (!cancelled) setSchedulesData(list);
          })
          .catch((e) => console.error(e));
      }

      try {
        await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: user.uid, name: user.displayName, photo: user.photoURL }),
        });
      } catch (e) {
        console.error('Failed to register user:', e);
      }
      if (!cancelled) await fetchAllUsers(user.uid);
    })();

    return () => {
      cancelled = true;
    };
  }, [user, fetchAllUsers]);

  // Smoothly scroll ONLY Container 3 on desktop when a slot breakdown opens
  useEffect(() => {
    if (!selected || !window.matchMedia('(min-width: 1024px)').matches) return;
    const container = mainScrollRef.current;
    const detail = detailRef.current;
    if (!container || !detail) return;

    const delta = detail.getBoundingClientRect().top - container.getBoundingClientRect().top;
    const top = Math.max(0, container.scrollTop + delta - 16);
    container.scrollTo({ top, behavior: 'smooth' });
  }, [selected]);

  // Esc closes the detail panel
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const saveCourses = useCallback(
    async (next: Section[], previous: Section[]) => {
      if (!user || !portalAuthorized) return;
      setMyCourses(next);
      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: user.uid,
            name: user.displayName,
            photo: user.photoURL,
            courses: next,
          }),
        });
        if (!res.ok) throw new Error('save failed');
        await fetchAllUsers(user.uid);
      } catch (e) {
        console.error(e);
        setMyCourses(previous);
        flash('Could not save your courses. Check your connection and try again.');
      }
    },
    [user, portalAuthorized, fetchAllUsers, flash]
  );

  // Build section lookup map and pre-grouped sorted course catalog ONCE per schedules load
  const { scheduleBySectionId, courseCatalog } = useMemo(() => {
    const byId = new Map<string, Section>();
    const grouped = new Map<string, CourseGroup>();

    for (const s of schedulesData) {
      if (s.sectionId != null) byId.set(String(s.sectionId), s);
      if (!s.courseCode) continue;

      let group = grouped.get(s.courseCode);
      if (!group) {
        const name = s.courseName || '';
        group = {
          code: s.courseCode,
          courseName: name,
          searchKey: `${s.courseCode} ${name}`.toLowerCase(),
          sections: [],
        };
        grouped.set(s.courseCode, group);
      }
      group.sections.push(s);
    }

    const catalog = [...grouped.values()];
    for (const g of catalog) {
      g.sections.sort((a, b) =>
        (a.sectionName || '').localeCompare(b.sectionName || '', undefined, { numeric: true })
      );
    }
    catalog.sort((a, b) => a.code.localeCompare(b.code));

    return { scheduleBySectionId: byId, courseCatalog: catalog };
  }, [schedulesData]);

  const enrichCourse = useCallback(
    (course: Section | null | undefined) => {
      if (!course) return course;
      const full = scheduleBySectionId.get(String(course.sectionId));
      return full ? { ...course, ...full } : course;
    },
    [scheduleBySectionId]
  );

  const addCourse = useCallback(
    (course: Section) => {
      const full = enrichCourse(course);
      if (!full || myCourses.some((c) => sameId(c.sectionId, full.sectionId))) return;
      void saveCourses([...myCourses, full], myCourses);
      setSearch('');
    },
    [enrichCourse, myCourses, saveCourses]
  );

  const dropCourse = useCallback(
    (sectionId: string | number | undefined) => {
      void saveCourses(
        myCourses.filter((c) => !sameId(c.sectionId, sectionId)),
        myCourses
      );
    },
    [myCourses, saveCourses]
  );

  const deleteUser = useCallback(
    async (target: Person) => {
      if (!user) return;
      if (!window.confirm(`Remove ${target.name}?`)) return;
      try {
        const res = await fetch(
          `${API_URL}/${target.uid}?requesterEmail=${encodeURIComponent(user.email || '')}`,
          { method: 'DELETE' }
        );
        if (!res.ok) {
          let message = 'Could not remove this person.';
          try {
            const body = (await res.json()) as { error?: string };
            if (body.error) message = body.error;
          } catch {
            /* keep default message */
          }
          flash(message);
          return;
        }
        await fetchAllUsers(user.uid);
      } catch {
        flash('Could not remove this person.');
      }
    },
    [user, portalAuthorized, fetchAllUsers, flash]
  );

  const myEnrichedCourses = useMemo(
    () => myCourses.map((c) => enrichCourse(c)).filter((c): c is Section => Boolean(c)),
    [myCourses, enrichCourse]
  );

  const myBusy = useMemo(() => busyMapFor(myEnrichedCourses), [myEnrichedCourses]);

  // Search over ~549 unique courses instead of ~2,131 raw section rows
  const searchResults = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    if (term.length < 2) return [];

    const matches: CourseGroup[] = [];
    for (const g of courseCatalog) {
      if (g.searchKey.includes(term)) {
        matches.push(g);
        if (matches.length >= 8) break;
      }
    }
    return matches;
  }, [deferredSearch, courseCatalog]);

  const clashLabelFor = useCallback(
    (course: Section): string | null => {
      const enriched = enrichCourse(course);
      if (!enriched) return null;
      for (const k of slotKeysForSection(enriched)) {
        const codes = myBusy.get(k);
        if (codes && codes.length > 0) return codes[0];
      }
      return null;
    },
    [enrichCourse, myBusy]
  );

  // Scope Routine & Free Time teammates per RBAC:
  // Super Admin -> Full | Team Lead & Sub Team Lead -> Own + Team | Member & Probationary -> Own only
  const sortedUsers = useMemo(() => {
    const teamEmailSet = new Set(teamMemberEmails.map((e) => e.toLowerCase()));
    const scoped = allUsers.filter((u) => {
      if (u.uid === user?.uid) return true;
      if (serverIsSuperAdmin) return true;
      if (portalRole === 'team_lead' || portalRole === 'sub_team_lead') {
        const uEmail = (u.email || '').trim().toLowerCase();
        return Boolean(uEmail && teamEmailSet.has(uEmail));
      }
      return false;
    });
    return scoped.sort((a, b) => {
      if (a.uid === user?.uid) return -1;
      if (b.uid === user?.uid) return 1;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [allUsers, user?.uid, serverIsSuperAdmin, portalRole, teamMemberEmails]);

  const filteredUsers = useMemo(() => {
    const q = peopleFilter.trim().toLowerCase();
    if (!q) return sortedUsers;
    return sortedUsers.filter((u) => (u.name || '').toLowerCase().includes(q));
  }, [sortedUsers, peopleFilter]);

  const people = useMemo(() => sortedUsers.filter((u) => !hidden.has(u.uid)), [sortedUsers, hidden]);

  // Precompute busy map per user decoupled from `hidden` so toggling checkboxes is O(users * slots)
  const busyByUserUid = useMemo(() => {
    const out: Record<string, Map<string, string[]>> = {};
    for (const u of sortedUsers) {
      const rawCourses = u.uid === user?.uid ? myCourses : u.courses || [];
      const userCourses = rawCourses.map((c) => enrichCourse(c)).filter((c): c is Section => Boolean(c));
      out[u.uid] = busyMapFor(userCourses);
    }
    return out;
  }, [sortedUsers, myCourses, user?.uid, enrichCourse]);

  const cells = useMemo(() => {
    const out: Record<string, Cell> = {};
    for (const d of DAYS) {
      for (const s of SLOTS) {
        const key = `${d.id}|${s.id}`;
        const free: Person[] = [];
        const busy: Cell['busy'] = [];
        for (const u of people) {
          const codes = busyByUserUid[u.uid]?.get(key);
          if (codes) busy.push({ user: u, codes });
          else free.push(u);
        }
        out[key] = { free, busy };
      }
    }
    return out;
  }, [people, busyByUserUid]);

  const visibleDays = useMemo(
    () => (showFriday ? DAYS : DAYS.filter((d) => d.id !== 'FRI')),
    [showFriday]
  );

  const dayBest = useMemo(() => {
    const out = {} as Record<DayId, { list: Suggestion[]; max: number }>;
    visibleDays.forEach((d, di) => {
      const list: Suggestion[] = [];
      SLOTS.forEach((s, si) => {
        const c = cells[`${d.id}|${s.id}`];
        if (c.free.length > 0) list.push({ day: d, slot: s, order: di * 10 + si, ...c });
      });
      list.sort((a, b) => b.free.length - a.free.length || a.order - b.order);
      out[d.id] = { list, max: list[0]?.free.length || 0 };
    });
    return out;
  }, [cells, visibleDays]);

  const activeTab = bestDay === 'ALL' || dayBest[bestDay] ? bestDay : 'ALL';

  const suggestions = useMemo<Suggestion[]>(() => {
    if (people.length === 0) return [];
    if (activeTab === 'ALL') {
      return visibleDays
        .map((d) => dayBest[d.id].list[0])
        .filter((x): x is Suggestion => Boolean(x))
        .sort((a, b) => b.free.length - a.free.length || a.order - b.order);
    }
    return dayBest[activeTab].list.slice(0, 4);
  }, [activeTab, dayBest, visibleDays, people]);

  const togglePerson = useCallback((uid: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  }, []);

  const everyone = useCallback(() => setHidden(new Set()), []);
  const onlyMe = useCallback(
    () => setHidden(new Set(allUsers.filter((u) => u.uid !== user?.uid).map((u) => u.uid))),
    [allUsers, user?.uid]
  );

  const login = useCallback(async () => {
    setLoggingIn(true);
    setAuthError('');
    const candidates = getAuthOrder();

    for (let i = 0; i < candidates.length; i++) {
      const { auth: targetAuth, provider } = candidates[i];
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await signInWithPopup(targetAuth, provider);
        return;
      } catch (e) {
        const code = (e as { code?: string }).code || '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          setLoggingIn(false);
          return;
        }
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          try {
            await signInWithRedirect(targetAuth, provider);
            return;
          } catch (redirectErr) {
            const redirectCode = (redirectErr as { code?: string }).code || '';
            const canTryNext =
              i < candidates.length - 1 &&
              (redirectCode === 'auth/unauthorized-domain' ||
                redirectCode === 'auth/operation-not-allowed' ||
                redirectCode === 'auth/invalid-api-key');
            if (canTryNext) continue;
            console.error(redirectErr);
            setAuthError(formatAuthError(redirectErr));
            setLoggingIn(false);
            return;
          }
        }

        const shouldTryFallback =
          i < candidates.length - 1 &&
          (code === 'auth/unauthorized-domain' ||
            code === 'auth/operation-not-allowed' ||
            code === 'auth/invalid-api-key' ||
            code === 'auth/internal-error');
        if (shouldTryFallback) {
          console.warn(`Primary auth failed (${code}), trying fallback auth project.`);
          continue;
        }

        console.error(e);
        setAuthError(formatAuthError(e));
        setLoggingIn(false);
        return;
      }
    }
    setLoggingIn(false);
  }, []);

  const handleSignOut = useCallback(async () => {
    await Promise.all([
      signOut(svrAuth).catch(() => undefined),
      signOut(digantaAuth).catch(() => undefined),
    ]);
  }, []);

  const isAdmin = roleResolved && serverIsAdmin && isAdminRole(portalRole);
  const isSuperAdmin = roleResolved && serverIsSuperAdmin && isSuperAdminRole(portalRole);
  const canModerateAnnouncements =
    roleResolved && (isAdmin || portalRole === 'sub_team_lead');
  const roleInfo = ROLE_MAP[portalRole] || ROLE_MAP.probational_member;

  const rawTab = searchParams.get('tab');
  const activePortalTab: PortalTab = useMemo(() => {
    if (rawTab === 'announcements') return 'announcements';
    if (rawTab === 'tasks') return 'tasks';
    if ((rawTab === 'directory' || rawTab === 'members') && canModerateAnnouncements) return 'directory';
    if (!isAdmin) return 'routine';
    if (rawTab === 'applications' || rawTab === 'recruitment') return 'applications';
    if (rawTab === 'blogs') return 'blogs';
    if (rawTab === 'roles' && isSuperAdmin) return 'roles';
    return 'routine';
  }, [rawTab, isAdmin, isSuperAdmin, canModerateAnnouncements]);

  const setPortalTab = useCallback(
    (tab: PortalTab) => {
      if (tab === 'routine') {
        setSearchParams({}, { replace: true });
      } else {
        setSearchParams({ tab }, { replace: true });
      }
      setSelected(null);
    },
    [setSearchParams]
  );

  if (user && verifyingAccess) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#eef2f5] px-4 pb-8 pt-20 font-aeonik text-slate-900">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
          <p className="font-mono text-xs uppercase tracking-widest text-slate-600">
            Verifying portal access…
          </p>
        </div>
      </div>
    );
  }

  if (!user || !portalAuthorized) {
    return (
      <div className="relative grid min-h-screen place-items-center bg-slate-50 px-4 py-12 font-aeonik text-slate-900">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-600 shadow-sm transition hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft className="size-3.5" /> Back to Website
        </button>
        <Landing onLogin={() => void login()} loggingIn={loggingIn} authError={authError} />
      </div>
    );
  }

  const selectedCell = selected ? cells[selected] : null;
  const [selDayId, selSlotId] = selected ? selected.split('|') : [];
  const selDay = DAYS.find((d) => d.id === selDayId);
  const selSlot = SLOTS.find((s) => s.id === selSlotId);
  const activeDay = activeTab === 'ALL' ? null : DAYS.find((d) => d.id === activeTab) ?? null;

  let introText = 'The strongest open slot on each day, ranked highest first.';
  if (activeDay) {
    const max = dayBest[activeDay.id].max;
    const total = people.length;
    if (max === 0) introText = `Nobody is free on ${activeDay.full}.`;
    else if (max === total)
      introText = total === 1 ? `You’re free on ${activeDay.full} at:` : `Everyone is free on ${activeDay.full} at:`;
    else
      introText = `Peak overlap on ${activeDay.full} is ${max} of ${total} people. Top options:`;
  }

  const mobileTabs: { id: MobileView; label: string; Icon: typeof Calendar }[] = [
    { id: 'schedule', label: 'Schedule', Icon: Calendar },
    { id: 'setup', label: 'People', Icon: Users },
  ];

  const workspaceTabs: {
    id: PortalTab;
    label: string;
    Icon: typeof Calendar;
    badge?: string;
  }[] = [
    {
      id: 'routine',
      label: 'Routine & Free Time',
      Icon: Calendar,
      badge: `${myCourses.length}`,
    },
    { id: 'announcements', label: 'Announcements', Icon: Megaphone },
    { id: 'tasks', label: 'Assign Tasks', Icon: ListTodo },
  ];

  const adminTabs: { id: PortalTab; label: string; Icon: typeof Calendar }[] = [
    ...(isAdmin ? [{ id: 'applications' as const, label: 'Recruitment', Icon: ClipboardList }] : []),
    ...(canModerateAnnouncements
      ? [{ id: 'directory' as const, label: 'Member Directory', Icon: Users }]
      : []),
    ...(isAdmin ? [{ id: 'blogs' as const, label: 'Blogs (.MD)', Icon: BookOpen }] : []),
    ...(isSuperAdmin ? [{ id: 'roles' as const, label: 'Roles & Access', Icon: ShieldCheck }] : []),
  ];

  const sectionMeta: Record<PortalTab, { title: string; subtitle: string }> = {
    routine: {
      title: 'Routine & Free Time',
      subtitle: 'Compare class schedules and find the best open meeting slots.',
    },
    announcements: {
      title: 'Announcements & Weekly Meeting',
      subtitle: 'Team updates, member email broadcasts, and recurring meeting reminders.',
    },
    tasks: {
      title: 'Team Tasks & Assignments',
      subtitle: 'Assign tasks to BRACU Diganta members, email notifications, and track progress.',
    },
    applications: {
      title: 'Recruitment Pipeline',
      subtitle: 'Review applications, schedule interviews, and track candidate tasks.',
    },
    directory: {
      title: 'Existing Member Directory',
      subtitle: 'Collect existing member details via shareable link and approve portal & mailing access.',
    },
    blogs: {
      title: 'Blog Manager (.MD)',
      subtitle: 'Create, edit, and publish Markdown engineering blog posts.',
    },
    roles: {
      title: 'Roles & Access Control',
      subtitle: 'Manage authorized BRACU Diganta portal members and permissions.',
    },
  };

  const currentMeta = sectionMeta[activePortalTab];
  const isRoutineTab = activePortalTab === 'routine';

  const handleSelectPortalTab = (tab: PortalTab) => {
    setPortalTab(tab);
    setMobileSidebarOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 text-left transition hover:opacity-80"
        >
          <img
            src={`${import.meta.env.BASE_URL}Diganta%20Logo.png`}
            alt="BRACU Diganta"
            className="h-8 w-auto object-contain"
          />
          <div className="leading-tight">
            <p className="font-orbitron text-xs font-bold tracking-wider text-slate-900">DIGANTA</p>
            <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">Portal</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        <div>
          <p className="mb-2 px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Workspace
          </p>
          <div className="space-y-1">
            {workspaceTabs.map(({ id, label, Icon, badge }) => {
              const active = activePortalTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectPortalTab(id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${focusRing} ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className={`size-4 shrink-0 ${active ? 'text-sky-400' : 'text-slate-400'}`} />
                    <span className="truncate">{label}</span>
                  </span>
                  {badge !== undefined && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        active ? 'bg-white/15 text-slate-200' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {adminTabs.length > 0 && (
          <div>
            <p className="mb-2 px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Administration
            </p>
            <div className="space-y-1">
              {adminTabs.map(({ id, label, Icon }) => {
                const active = activePortalTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPortalTab(id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${focusRing} ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`size-4 shrink-0 ${active ? 'text-sky-400' : 'text-slate-400'}`} />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Sidebar Bottom: User Profile + Actions */}
      <div className="shrink-0 space-y-2.5 border-t border-slate-200 p-3.5">
        <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
          <Avatar person={{ name: user.displayName, photo: user.photoURL }} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {user.displayName || user.email}
            </p>
            <span
              className={`mt-0.5 inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${roleInfo.badgeClass}`}
              title={roleInfo.description}
            >
              {roleResolved ? roleInfo.shortLabel : '...'}
            </span>
            {memberSubteam && (
              <p className="mt-0.5 truncate font-mono text-[9px] text-slate-400" title={memberSubteam}>
                {memberSubteam}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="size-3" /> Website
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="size-3" /> Log out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 font-aeonik text-[15px] leading-normal text-slate-900 antialiased">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 shadow-2xl">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Clean Sticky Top Workspace Bar */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-orbitron text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                {currentMeta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isRoutineTab && (
              <>
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-[11px] font-bold text-emerald-700 sm:inline-flex">
                  <Users className="size-3.5" /> {people.length}/{sortedUsers.length} active
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[11px] font-bold text-slate-600">
                  <BookOpen className="size-3.5 text-slate-400" /> {myCourses.length} courses
                </span>
              </>
            )}
          </div>
        </header>

        {/* Main Workspace Body */}
        <div
          className={`flex-1 ${
            isRoutineTab
              ? 'p-3 sm:p-5 lg:p-6'
              : 'mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-8'
          }`}
        >
        {activePortalTab === 'announcements' ? (
          <div>
            <Suspense
              fallback={
                <div className="py-16 text-center font-mono text-sm text-slate-500">
                  Loading announcements...
                </div>
              }
            >
              <AnnouncementManager
                user={user}
                portalRole={portalRole}
                canModerate={canModerateAnnouncements}
              />
            </Suspense>
          </div>
        ) : activePortalTab === 'tasks' ? (
          <div>
            <Suspense
              fallback={
                <div className="py-16 text-center font-mono text-sm text-slate-500">
                  Loading team tasks...
                </div>
              }
            >
              <TaskManager user={user} canManage={canModerateAnnouncements} />
            </Suspense>
          </div>
        ) : activePortalTab === 'applications' && isAdmin ? (
          <div>
            <Suspense
              fallback={
                <div className="py-16 text-center font-mono text-sm text-slate-500">
                  Loading recruitment manager...
                </div>
              }
            >
              <RecruitmentManager user={user} />
            </Suspense>
          </div>
        ) : activePortalTab === 'directory' && canModerateAnnouncements ? (
          <div>
            <Suspense
              fallback={
                <div className="py-16 text-center font-mono text-sm text-slate-500">
                  Loading member directory...
                </div>
              }
            >
              <MemberDirectoryManager user={user} isSuperAdmin={isSuperAdmin} />
            </Suspense>
          </div>
        ) : activePortalTab === 'blogs' && isAdmin ? (
          <div>
            <Suspense
              fallback={
                <div className="py-16 text-center font-mono text-sm text-slate-500">
                  Loading blog CMS...
                </div>
              }
            >
              <AdminBlogManager authUser={user} />
            </Suspense>
          </div>
        ) : activePortalTab === 'roles' && isSuperAdmin ? (
          <div>
            <Suspense
              fallback={
                <div className="py-16 text-center font-mono text-sm text-slate-500">
                  Loading role manager...
                </div>
              }
            >
              <RoleManager user={user} />
            </Suspense>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:grid lg:h-[calc(100dvh-7rem)] lg:min-h-[560px] lg:grid-cols-[310px_minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[340px_minmax(0,1fr)]">

        {/* ---------- Mobile / tablet view switcher ---------- */}
        <div className="border-b border-slate-200 py-2.5 lg:hidden">
          <div role="tablist" aria-label="View" className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm font-semibold">
            {mobileTabs.map(({ id, label, Icon }) => (
              <button
                key={id}
                role="tab"
                aria-selected={mobileView === id}
                className={`flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2 transition ${focusRing} ${
                  mobileView === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
                onClick={() => {
                  setMobileView(id);
                  setSelected(null);
                }}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ---------- Sidebar: Container 1 (Who's coming) & Container 2 (Your courses) ---------- */}
        <aside
          className={`${
            mobileView === 'setup' ? 'flex' : 'hidden'
          } flex-col lg:flex lg:h-full lg:min-h-0 lg:overflow-hidden lg:border-r lg:border-slate-200 lg:pr-5`}
        >
          {/* Container 1: Who's coming */}
          <section className={`${panelFlex} min-h-[260px] max-h-[48dvh] border-b border-slate-200 lg:max-h-none lg:flex-[1.35]`}>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className={panelTitle}>Who’s coming</h2>
                <span className="font-mono text-xs text-slate-400">
                  {people.length}/{sortedUsers.length}
                </span>
              </div>
              <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs font-semibold">
                <button className={`min-h-7 px-2.5 py-1 text-slate-700 hover:bg-slate-50 ${focusRing}`} onClick={everyone}>
                  Everyone
                </button>
                <button
                  className={`min-h-7 border-l border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-50 ${focusRing}`}
                  onClick={onlyMe}
                >
                  Just me
                </button>
              </div>
            </div>

            {sortedUsers.length > 8 && (
              <div className="relative shrink-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={peopleFilter}
                  onChange={(e) => setPeopleFilter(e.target.value)}
                  placeholder="Filter teammates…"
                  aria-label="Filter teammates"
                  className={`min-h-9 w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-8 text-sm text-slate-900 placeholder:text-slate-400 ${focusRing}`}
                />
                {peopleFilter && (
                  <button
                    type="button"
                    aria-label="Clear filter"
                    onClick={() => setPeopleFilter('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            )}

            <ul data-lenis-prevent className={`grid min-h-0 flex-1 content-start gap-1 ${scrollContainer}`}>
              {filteredUsers.map((u) => (
                <PersonRow
                  key={u.uid}
                  person={u}
                  isSelf={u.uid === user.uid}
                  selected={!hidden.has(u.uid)}
                  canDelete={isSuperAdmin && u.uid !== user.uid}
                  onToggle={togglePerson}
                  onDelete={deleteUser}
                />
              ))}
              {loadingUsers && sortedUsers.length === 0 && (
                <li className="py-2 text-sm text-slate-500">Loading people…</li>
              )}
              {!loadingUsers && sortedUsers.length > 0 && filteredUsers.length === 0 && (
                <li className="py-2 text-sm text-slate-500">No teammates match “{peopleFilter}”.</li>
              )}
            </ul>
          </section>

          {/* Container 2: Your courses */}
          <section className={`${panelFlex} min-h-[240px] flex-1 lg:min-h-0`}>
            <div className="flex shrink-0 items-center justify-between gap-2">
              <h2 className={panelTitle}>Your courses</h2>
              <span className="font-mono text-xs text-slate-400">
                {myCourses.length} added
              </span>
            </div>

            <div className="relative shrink-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                className={`min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-8 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white ${fieldText} ${focusRing}`}
                type="text"
                placeholder="Search course, e.g. CSE421"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search courses"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div data-lenis-prevent className={`grid min-h-0 flex-1 content-start gap-2.5 ${scrollContainer}`}>
              {deferredSearch.trim().length >= 2 && searchResults.length === 0 && (
                <p className="text-sm text-slate-500">No section matches “{deferredSearch}”.</p>
              )}

              {searchResults.map((group) => {
                const sectionId = pickedSection[group.code] ?? group.sections[0].sectionId;
                const section = group.sections.find((s) => sameId(s.sectionId, sectionId)) || group.sections[0];
                const clashCode = clashLabelFor(section);
                const owned = myCourses.some((c) => sameId(c.sectionId, section.sectionId));
                const times = meetings(enrichCourse(section) || section);
                return (
                  <div className="grid gap-1.5 rounded-lg bg-slate-50 p-2.5" key={group.code}>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="mr-auto min-w-0">
                        <strong className="block text-sm text-slate-900">{group.code}</strong>
                        {group.courseName && (
                          <span className="block truncate text-[11px] text-slate-500" title={group.courseName}>
                            {group.courseName}
                          </span>
                        )}
                      </div>
                      <select
                        className={`min-h-8 max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 ${focusRing}`}
                        value={String(section.sectionId ?? '')}
                        onChange={(e) => {
                          const value = e.target.value;
                          setPickedSection((prev) => ({ ...prev, [group.code]: value }));
                        }}
                        aria-label={`Section for ${group.code}`}
                      >
                        {group.sections.map((s) => (
                          <option key={String(s.sectionId)} value={String(s.sectionId)}>
                            Sec {s.sectionName}
                          </option>
                        ))}
                      </select>
                      <button className={`${btnSmall} ${focusRing}`} disabled={owned} onClick={() => addCourse(section)}>
                        {owned ? 'Added' : 'Add'}
                      </button>
                    </div>
                    <div className="flex flex-col gap-0.5 text-xs text-slate-600">
                      {times.map((m, idx) => (
                        <span key={idx} className={m.type === 'lab' ? 'font-semibold text-sky-700' : undefined}>
                          {m.text}
                          {m.type === 'theory' && m.room ? ` · ${m.room}` : ''}
                        </span>
                      ))}
                      {times.length === 0 && <span>No times listed</span>}
                    </div>
                    {clashCode && !owned && (
                      <p className="text-xs font-medium text-amber-700">Overlaps with {clashCode}.</p>
                    )}
                  </div>
                );
              })}

              {myCourses.length === 0 ? (
                <p className="py-1 text-sm text-slate-500">
                  Add the sections you’re taking so your teammates can see when you’re free.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {myCourses.map((rawCourse) => {
                    const c = enrichCourse(rawCourse) || rawCourse;
                    const mList = meetings(c);
                    const theoryM = mList.filter((m) => m.type === 'theory');
                    const labM = mList.find((m) => m.type === 'lab');
                    return (
                      <li
                        key={String(c.sectionId)}
                        className="flex items-start justify-between gap-2 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-sm">
                            <strong className="text-slate-900">{c.courseCode}</strong>{' '}
                            <span className="font-mono text-xs text-slate-500">sec {c.sectionName}</span>
                          </div>
                          {theoryM.length > 0 && (
                            <div className="mt-0.5 text-xs text-slate-500">{theoryM.map((m) => m.text).join(' · ')}</div>
                          )}
                          {labM && <div className="mt-0.5 text-xs font-medium text-sky-700">{labM.text}</div>}
                        </div>
                        <button className={`${btnDanger} ${focusRing}`} onClick={() => dropCourse(c.sectionId)}>
                          Drop
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </aside>

        {/* ---------- Container 3: Main Schedule Workspace ---------- */}
        <div
          ref={mainScrollRef}
          data-lenis-prevent
          className={`${
            mobileView === 'schedule' ? 'block' : 'hidden'
          } min-w-0 lg:block lg:h-full lg:min-h-0 lg:pl-6 ${scrollContainer}`}
        >
          <section className="grid content-start gap-4 py-4">
            {myCourses.length === 0 && sortedUsers.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-sm text-amber-900 lg:hidden">
                <span>You haven’t added any courses yet.</span>
                <button className={`${btnSmall} ${focusRing}`} onClick={() => setMobileView('setup')}>
                  Add courses
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={panelTitle}>Week at a glance</h2>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  Tap a day column to rank its best slots, or select any block for details.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeTab !== 'ALL' && (
                  <button
                    onClick={() => setBestDay('ALL')}
                    className={`rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 ${focusRing}`}
                  >
                    All week ×
                  </button>
                )}
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 sm:text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-emerald-600"
                    checked={showFriday}
                    onChange={(e) => setShowFriday(e.target.checked)}
                  />
                  Show Friday
                </label>
              </div>
            </div>

            {/* Heatmap Grid */}
            <div data-lenis-prevent className="-mx-1 overflow-x-auto no-scrollbar px-1 pb-1">
              <table className="w-full min-w-[300px] table-fixed border-separate [border-spacing:3px] sm:[border-spacing:6px]">
                <thead>
                  <tr>
                    <th className="w-12 sm:w-[76px]" />
                    {visibleDays.map((d) => (
                      <th key={d.id}>
                        <button
                          className={`min-h-9 w-full rounded-xl border py-1.5 text-xs font-semibold transition sm:text-sm ${focusRing} ${
                            activeTab === d.id
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                              : 'border-transparent text-slate-700 hover:bg-slate-100'
                          }`}
                          onClick={() => setBestDay(activeTab === d.id ? 'ALL' : d.id)}
                          title={`Best times on ${d.full}`}
                          aria-label={`Best times on ${d.full}`}
                          aria-pressed={activeTab === d.id}
                        >
                          {d.short}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SLOTS.map((slot) => (
                    <tr key={slot.id}>
                      <th
                        scope="row"
                        className="whitespace-nowrap pr-1 text-right text-[10px] font-medium leading-tight text-slate-700 sm:pr-2 sm:text-xs"
                      >
                        <span className="sm:hidden">{slot.shortStart}</span>
                        <span className="hidden sm:inline">{slot.start}</span>
                        <small className="hidden text-[11px] font-normal text-slate-400 sm:block">{slot.end}</small>
                      </th>
                      {visibleDays.map((day) => {
                        const key = `${day.id}|${slot.id}`;
                        const { free } = cells[key];
                        const total = people.length;
                        const r = total ? free.length / total : 0;
                        const isAll = total > 0 && free.length === total;
                        const isZero = total > 0 && free.length === 0;
                        const isSel = selected === key;
                        return (
                          <td key={key}>
                            <button
                              className={`h-10 w-full rounded-xl border text-[11px] font-semibold transition hover:border-slate-400 motion-safe:hover:-translate-y-px sm:h-12 sm:text-sm ${focusRing} ${
                                isAll
                                  ? 'border-emerald-700/80 text-emerald-950'
                                  : isZero
                                    ? 'border-transparent text-slate-400'
                                    : 'border-transparent text-slate-900'
                              } ${isSel ? 'outline outline-2 outline-offset-1 outline-slate-900 shadow-sm' : ''}`}
                              style={{ backgroundColor: heat(r) }}
                              onClick={() => setSelected(isSel ? null : key)}
                              aria-label={`${day.full} ${slot.start}: ${free.length} of ${total} free`}
                              aria-pressed={isSel}
                            >
                              {free.length}/{total}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2.5 text-xs text-slate-500">
              <span>Fewer free</span>
              <span className="h-2 w-24 rounded-full bg-gradient-to-r from-slate-200 to-emerald-500 sm:w-28" />
              <span>More free</span>
            </div>

            {/* Best Times Rankings */}
            {people.length > 0 && (
              <div className="grid gap-3 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className={panelTitle}>
                    {activeDay ? `Best times on ${activeDay.full}` : 'Best times this week'}
                  </h3>
                  <span className="text-xs text-slate-500 sm:text-sm">{introText}</span>
                </div>

                {suggestions.length > 0 && (
                  <ol className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(160px,1fr))]">
                    {suggestions.map(({ day, slot, free, busy }) => {
                      const key = `${day.id}|${slot.id}`;
                      const all = busy.length === 0;
                      const active = selected === key;
                      return (
                        <li key={key}>
                          <button
                            className={`grid h-full w-full content-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition hover:border-emerald-300 hover:bg-slate-50/70 ${focusRing} ${
                              active ? 'border-slate-900 bg-slate-50' : 'border-slate-200/80 bg-white'
                            } ${all ? 'border-l-[3px] border-l-emerald-500' : ''}`}
                            onClick={() => setSelected(active ? null : key)}
                          >
                            <span className="text-xs font-medium text-slate-500">
                              {activeTab === 'ALL' ? day.full : `until ${slot.end}`}
                            </span>
                            <span className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                              {slot.start}
                            </span>
                            <span className="text-xs font-medium text-emerald-700 sm:text-sm">
                              {all ? 'Everyone free' : `${free.length} of ${people.length} free`}
                            </span>
                            {!all && (
                              <span className="truncate text-xs text-slate-500">
                                Busy: {busy.map((b) => (b.user.name || '').split(' ')[0]).join(', ')}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            )}
          </section>

          {/* Slot Breakdown Detail Panel */}
          {selectedCell && selDay && selSlot && (
            <>
              <div
                className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
                onClick={() => setSelected(null)}
                aria-hidden="true"
              />
              <section
                ref={detailRef}
                data-lenis-prevent
                aria-label={`${selDay.full} ${selSlot.start} availability`}
                className="fixed inset-x-0 bottom-0 z-40 grid max-h-[80dvh] content-start gap-3 overflow-y-auto overscroll-contain no-scrollbar rounded-t-2xl border-t border-slate-200 bg-white px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl lg:static lg:z-auto lg:max-h-none lg:overflow-visible lg:rounded-none lg:border-t lg:border-slate-200 lg:px-5 lg:py-4 lg:shadow-none"
              >
                <span className="mx-auto h-1 w-10 rounded-full bg-slate-300 lg:hidden" aria-hidden="true" />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className={panelTitle}>
                      {selDay.full}, {selSlot.start} – {selSlot.end}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selectedCell.free.length} free · {selectedCell.busy.length} in class
                    </p>
                  </div>
                  <button className={`${btnGhost} ${focusRing}`} onClick={() => setSelected(null)}>
                    Close
                  </button>
                </div>

                {/* Quick availability ratio bar */}
                {people.length > 0 && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${Math.round((selectedCell.free.length / people.length) * 100)}%` }}
                    />
                  </div>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-2.5 text-sm font-semibold text-emerald-700">
                      Free · {selectedCell.free.length}
                    </h3>
                    <ul className="grid gap-2">
                      {selectedCell.free.map((u) => (
                        <li key={u.uid} className="flex items-center gap-2.5">
                          <Avatar person={u} size={24} />
                          <span className="min-w-0 break-words text-sm font-medium text-slate-800">{u.name}</span>
                        </li>
                      ))}
                      {selectedCell.free.length === 0 && (
                        <li className="text-sm text-slate-500">Nobody free in this slot</li>
                      )}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-2.5 text-sm font-semibold text-slate-600">
                      In class · {selectedCell.busy.length}
                    </h3>
                    <ul className="grid gap-2">
                      {selectedCell.busy.map(({ user: u }) => (
                        <li key={u.uid} className="flex items-center gap-2.5">
                          <Avatar person={u} size={24} />
                          <span className="min-w-0 break-words text-sm font-medium text-slate-800">{u.name}</span>
                        </li>
                      ))}
                      {selectedCell.busy.length === 0 && (
                        <li className="text-sm text-slate-500">Everyone is out of class</li>
                      )}
                    </ul>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
          </div>
        )}
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-1/2 z-50 w-max max-w-[min(92vw,460px)] -translate-x-1/2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-xl shadow-slate-900/10"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
