import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  IdCard,
  Mail,
  Phone,
  Layers,
  ChevronDown,
  CheckCircle2,
  Send,
  ArrowLeft,
  ShieldCheck,
  Clock,
  Lock,
} from 'lucide-react';
import { getPortalApiBaseUrl } from '../../features/portal/roles';
import { useToast } from '../ui/ToastProvider';

// 2-day registration window (closes Dec 27, 2026 at 12:05 AM BST / Asia/Dhaka)
const REGISTRATION_DEADLINE_ISO = '2026-12-27T00:05:00+06:00';
const REGISTRATION_DEADLINE_MS = new Date(REGISTRATION_DEADLINE_ISO).getTime();

function getRemainingTime(nowMs: number) {
  const diff = Math.max(0, REGISTRATION_DEADLINE_MS - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { diff, days, hours, minutes, seconds };
}

const TECH_SUBSYSTEMS = [
  'Embedded Systems Subsystem',
  'Communications & Data Handling Subsystem',
  'Mechanical Subsystem',
  'Computational Intelligence Subsystem',
];

const OPERATIONAL_DIVISIONS = [
  'Operations Division',
  'Outreach & Engagement Division',
  'Media & Marketing Division',
];

const OTHER_ROLES = ['Executive / Leadership', 'Alumni'];

function getMemberRegisterEndpoint(): string {
  const portalBase = getPortalApiBaseUrl();
  return portalBase.replace(/\/api\/portal$/, '/api/members/register');
}

export const MemberRegisterPage: React.FC = () => {
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [gsuiteEmail, setGsuiteEmail] = useState('');
  const [gmail, setGmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [subteam, setSubteam] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = getRemainingTime(nowMs);
  const isClosed = remaining.diff <= 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isClosed) {
      showToast('Member registration has closed', 'error');
      return;
    }

    if (
      !fullName.trim() ||
      !studentId.trim() ||
      !gsuiteEmail.trim() ||
      !gmail.trim() ||
      !phoneNumber.trim()
    ) {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(getMemberRegisterEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim(),
          studentId: studentId.trim(),
          gsuiteEmail: gsuiteEmail.trim().toLowerCase(),
          gmail: gmail.trim().toLowerCase(),
          phoneNumber: phoneNumber.trim(),
          subteam: subteam.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showToast(data.error || 'Submission failed. Please try again.', 'error');
        return;
      }

      const msg =
        data.message ||
        'Your member details have been submitted! An admin will verify and enable your portal access shortly.';
      setSubmittedMessage(msg);
      showToast(
        data.updated ? 'Member details updated successfully' : 'Member details submitted successfully',
        'success'
      );
    } catch (err) {
      console.error('Member registration failed:', err);
      showToast('Could not reach the server. Try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eef2f5] px-4 pb-24 pt-28 font-aeonik text-slate-900 sm:px-6 md:pt-32 lg:px-8">
      <div className="mx-auto max-w-3xl">
        {/* Top Breadcrumb + Pill */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white px-4 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600 shadow-xs transition hover:border-slate-300 hover:text-slate-900"
          >
            <ArrowLeft size={14} /> Back to Website
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-blue-700">
            <ShieldCheck size={13} /> Existing Members Only
          </span>
        </div>

        {/* Clean Editorial Page Heading */}
        <div className="mb-8 space-y-3">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.25em] text-blue-600">
            BRACU Diganta · Internal Directory
          </p>
          <h1 className="font-orbitron text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Existing Member Onboarding
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Register your contact details so admins can add you to the Member Directory, activate your
            Portal account, and include you in announcements &amp; weekly meeting reminders.
          </p>
        </div>

        {/* 2-Day Live Countdown Banner */}
        <div
          className={`mb-6 flex flex-col items-start justify-between gap-4 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center ${
            isClosed
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : 'border-slate-200 bg-white shadow-xs'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl p-2.5 ${
                isClosed ? 'bg-rose-100 text-rose-600' : 'bg-blue-50 text-blue-600'
              }`}
            >
              {isClosed ? <Lock size={18} /> : <Clock size={18} />}
            </div>
            <div>
              <p
                className={`font-mono text-[10px] font-bold uppercase tracking-[0.18em] ${
                  isClosed ? 'text-rose-600' : 'text-blue-600'
                }`}
              >
                {isClosed ? 'Registration Closed' : 'Form Closes In'}
              </p>
              <p className="text-xs text-slate-600">
                {isClosed
                  ? 'The 2-day member registration window has ended.'
                  : 'Deadline: Sunday, Dec 27, 2026 · 12:05 AM (BST)'}
              </p>
            </div>
          </div>

          {!isClosed && (
            <div className="flex items-center gap-2">
              {[
                { label: 'Days', value: remaining.days },
                { label: 'Hrs', value: remaining.hours },
                { label: 'Min', value: remaining.minutes },
                { label: 'Sec', value: remaining.seconds },
              ].map((unit) => (
                <div
                  key={unit.label}
                  className="flex min-w-[54px] flex-col items-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                >
                  <span className="font-orbitron text-base font-bold text-slate-900 sm:text-lg">
                    {String(unit.value).padStart(2, '0')}
                  </span>
                  <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    {unit.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Main Card */}
        <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.06)]">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#14213d] via-[#2b62ad] to-[#8c1c47]" />

          <div className="p-6 sm:p-10">
            {isClosed && !submittedMessage ? (
              <div className="space-y-5 py-8 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
                  <Lock size={30} />
                </div>
                <div className="space-y-2">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-rose-600">
                    Submissions Closed
                  </p>
                  <h2 className="font-orbitron text-2xl font-bold text-slate-900">
                    Registration Window Ended
                  </h2>
                  <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                    The 2-day onboarding window for existing BRACU Diganta members has closed. If you
                    missed it, please reach out to a Team Lead or Super Admin to be added manually.
                  </p>
                </div>
                <div className="pt-2">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-7 py-3 font-mono text-xs font-bold uppercase tracking-[0.15em] text-white transition hover:bg-blue-600"
                  >
                    <ArrowLeft size={14} /> Return to Website
                  </Link>
                </div>
              </div>
            ) : submittedMessage ? (
              <div className="space-y-6 py-8 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={34} />
                </div>
                <div className="space-y-2">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-600">
                    Registration Received
                  </p>
                  <h2 className="font-orbitron text-2xl font-bold text-slate-900">
                    You&apos;re in the Queue!
                  </h2>
                  <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                    {submittedMessage}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Link
                    to="/portal"
                    className="rounded-full bg-slate-900 px-7 py-3 font-mono text-xs font-bold uppercase tracking-[0.15em] text-white shadow-sm transition hover:bg-blue-600"
                  >
                    Open Member Portal
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedMessage('');
                      setFullName('');
                      setStudentId('');
                      setGsuiteEmail('');
                      setGmail('');
                      setPhoneNumber('');
                      setSubteam('');
                    }}
                    className="rounded-full border border-slate-200 bg-white px-6 py-3 font-mono text-xs font-bold uppercase tracking-[0.15em] text-slate-600 transition hover:bg-slate-50"
                  >
                    Register Another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-8">
                {/* Section 01: Identity */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                    <span className="font-mono text-xs font-bold text-blue-600">01</span>
                    <h2 className="font-orbitron text-xs font-bold uppercase tracking-[0.18em] text-slate-800">
                      Member Identity
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="member-fullName"
                        className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500"
                      >
                        Full Name <span className="text-blue-600">*</span>
                      </label>
                      <div className="relative">
                        <User
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="member-fullName"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g., Istiak Ahmmed Bishal"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-10 pr-4 text-sm font-medium text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="member-studentId"
                        className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500"
                      >
                        Student ID <span className="text-blue-600">*</span>
                      </label>
                      <div className="relative">
                        <IdCard
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="member-studentId"
                          type="text"
                          required
                          value={studentId}
                          onChange={(e) => setStudentId(e.target.value)}
                          placeholder="e.g., 22101234"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-10 pr-4 font-mono text-sm font-medium text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 02: Contact & Emails */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                    <span className="font-mono text-xs font-bold text-blue-600">02</span>
                    <h2 className="font-orbitron text-xs font-bold uppercase tracking-[0.18em] text-slate-800">
                      Emails &amp; Contact
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="member-gsuite"
                        className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500"
                      >
                        BRACU G-Suite Email <span className="text-blue-600">*</span>
                      </label>
                      <div className="relative">
                        <Mail
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="member-gsuite"
                          type="email"
                          required
                          value={gsuiteEmail}
                          onChange={(e) => setGsuiteEmail(e.target.value)}
                          placeholder="name@g.bracu.ac.bd"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-10 pr-4 text-sm font-medium text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="member-gmail"
                        className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500"
                      >
                        Personal Gmail <span className="text-blue-600">*</span>
                      </label>
                      <div className="relative">
                        <Mail
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="member-gmail"
                          type="email"
                          required
                          value={gmail}
                          onChange={(e) => setGmail(e.target.value)}
                          placeholder="yourname@gmail.com"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-10 pr-4 text-sm font-medium text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="member-phone"
                        className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500"
                      >
                        Phone Number <span className="text-blue-600">*</span>
                      </label>
                      <div className="relative">
                        <Phone
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="member-phone"
                          type="tel"
                          required
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-10 pr-4 font-mono text-sm font-medium text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="member-subteam"
                        className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500"
                      >
                        Sub-team / Division
                      </label>
                      <div className="relative">
                        <Layers
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <select
                          id="member-subteam"
                          value={subteam}
                          onChange={(e) => setSubteam(e.target.value)}
                          className="w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-10 pr-10 text-sm font-medium text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/10"
                        >
                          <option value="">Select your sub-team...</option>
                          <optgroup label="Technical Subsystems">
                            {TECH_SUBSYSTEMS.map((team) => (
                              <option key={team} value={team}>
                                {team}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Operational Divisions">
                            {OPERATIONAL_DIVISIONS.map((team) => (
                              <option key={team} value={team}>
                                {team}
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Other">
                            {OTHER_ROLES.map((team) => (
                              <option key={team} value={team}>
                                {team}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                        <ChevronDown
                          size={16}
                          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Submit Bar */}
                <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-100 pt-6 sm:flex-row">
                  <p className="text-xs text-slate-500">
                    Both your G-Suite &amp; Gmail will be verified by an admin before portal activation.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full bg-[#2563EB] px-8 py-3.5 font-mono text-xs font-bold uppercase tracking-[0.16em] text-white shadow-[0_10px_25px_rgba(37,99,235,0.28)] transition hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
                  >
                    <Send size={14} />
                    {submitting ? 'Submitting...' : 'Submit Details'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
