import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  IdCard,
  Mail,
  Phone,
  Layers,
  CheckCircle2,
  Send,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { getPortalApiBaseUrl } from '../../features/portal/roles';

function getMemberRegisterEndpoint(): string {
  const portalBase = getPortalApiBaseUrl(); // e.g. https://bracu-diganta.onrender.com/api/portal
  return portalBase.replace(/\/api\/portal$/, '/api/members/register');
}

export const MemberRegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [gsuiteEmail, setGsuiteEmail] = useState('');
  const [gmail, setGmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [subteam, setSubteam] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (
      !fullName.trim() ||
      !studentId.trim() ||
      !gsuiteEmail.trim() ||
      !gmail.trim() ||
      !phoneNumber.trim()
    ) {
      setError('Please fill in all required fields.');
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
        setError(data.error || 'Could not submit your details. Please try again.');
        return;
      }
      setSubmittedMessage(
        data.message ||
          'Your member details have been submitted! An admin will verify and enable your portal access shortly.'
      );
    } catch (err) {
      console.error('Member registration failed:', err);
      setError('Could not reach the server. Please try again in a moment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eef2f5] px-4 pb-20 pt-28 font-aeonik text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft size={14} /> Back to Website
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-blue-700">
            <ShieldCheck size={12} /> Existing Members Only
          </span>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
          {/* Header Banner */}
          <div className="bg-slate-900 px-6 py-7 text-white sm:px-9">
            <div className="flex items-center gap-3">
              <img
                src={`${import.meta.env.BASE_URL}Diganta%20Logo.png`}
                alt="BRACU Diganta"
                className="h-11 w-auto object-contain"
              />
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-sky-400">
                  BRACU Diganta Portal Onboarding
                </p>
                <h1 className="mt-0.5 font-orbitron text-xl font-bold sm:text-2xl">
                  Existing Member Directory Form
                </h1>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Submit your contact details below so admins can register you in the BRACU Diganta Member
              Directory, grant portal access, and include you in team announcements &amp; weekly meeting
              reminders.
            </p>
          </div>

          {/* Body */}
          <div className="p-6 sm:p-9">
            {submittedMessage ? (
              <div className="space-y-5 py-6 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={32} />
                </div>
                <div className="space-y-2">
                  <h2 className="font-orbitron text-xl font-bold text-slate-900">Details Submitted!</h2>
                  <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                    {submittedMessage}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <Link
                    to="/portal"
                    className="rounded-full bg-slate-900 px-6 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white transition hover:bg-blue-600"
                  >
                    Go to Member Portal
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
                    className="rounded-full border border-slate-200 bg-white px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-slate-600 transition hover:bg-slate-50"
                  >
                    Submit Another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User
                        size={15}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Student ID <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <IdCard
                        size={15}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        required
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        placeholder="e.g., 22101234"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 font-mono text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      BRACU G-Suite Email <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail
                        size={15}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="email"
                        required
                        value={gsuiteEmail}
                        onChange={(e) => setGsuiteEmail(e.target.value)}
                        placeholder="name@g.bracu.ac.bd"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Personal Gmail <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail
                        size={15}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="email"
                        required
                        value={gmail}
                        onChange={(e) => setGmail(e.target.value)}
                        placeholder="yourname@gmail.com"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Phone Number <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone
                        size={15}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="tel"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 font-mono text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Sub-team (Optional)
                    </label>
                    <div className="relative">
                      <Layers
                        size={15}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        value={subteam}
                        onChange={(e) => setSubteam(e.target.value)}
                        placeholder="e.g., Avionics, Mechanical, Software"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 text-sm font-medium focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-3.5 font-mono text-xs font-bold uppercase tracking-[0.15em] text-white transition hover:bg-blue-600 disabled:opacity-50"
                  >
                    <Send size={14} />
                    {submitting ? 'Submitting...' : 'Submit Member Details'}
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
