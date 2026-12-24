import nodemailer from 'nodemailer';

const BD_TIMEZONE = 'Asia/Dhaka';
const BD_UTC_OFFSET_HOURS = 6;
const DEFAULT_INTERVIEW_HOUR_BD = 17; // 5:00 PM
const DEFAULT_INTERVIEW_MINUTE_BD = 0;

export function getDefaultInterviewLocation() {
  return (process.env.INTERVIEW_LOCATION || '12B 16L').trim() || '12B 16L';
}
export const DEFAULT_INTERVIEW_LOCATION = getDefaultInterviewLocation();

const DAYS_TO_TARGET_THURSDAY = {
  Fri: 6, // Upcoming Thursday
  Sat: 5, // Upcoming Thursday
  Sun: 4, // Upcoming Thursday
  Mon: 3, // Upcoming Thursday
  Tue: 9, // Following week's Thursday
  Wed: 8, // Following week's Thursday
  Thu: 7, // Following week's Thursday
};

/**
 * Calculates the scheduled interview Date (Thursday at 5:00 PM Asia/Dhaka):
 * - Applied Fri, Sat, Sun, Mon -> Upcoming Thursday (3-6 days later)
 * - Applied Tue, Wed, Thu      -> Following week's Thursday (7-9 days later)
 */
export function calculateNextInterviewDate(appliedAt = new Date()) {
  const baseDate = appliedAt instanceof Date ? appliedAt : new Date(appliedAt);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).formatToParts(baseDate);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const weekday = map.weekday;

  const daysToAdd = DAYS_TO_TARGET_THURSDAY[weekday] ?? 7;

  return new Date(
    Date.UTC(
      year,
      month - 1,
      day + daysToAdd,
      DEFAULT_INTERVIEW_HOUR_BD - BD_UTC_OFFSET_HOURS,
      DEFAULT_INTERVIEW_MINUTE_BD,
      0,
      0
    )
  );
}

export function formatInterviewDateBD(date) {
  const d = date instanceof Date ? date : new Date(date);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: BD_TIMEZONE,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function formatInterviewTimeBD(date) {
  const d = date instanceof Date ? date : new Date(date);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: BD_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function getRecipientEmails(application) {
  const raw = [application?.universityEmail, application?.personalEmail];
  const unique = new Set();
  for (const email of raw) {
    const clean = String(email || '').trim().toLowerCase();
    if (clean && clean.includes('@')) {
      unique.add(clean);
    }
  }
  return Array.from(unique);
}

let cachedTransporter = null;
let cachedConfigKey = '';

export function isMailerConfigured() {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  return Boolean(user && pass);
}

function getTransporter() {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (!user || !pass) return null;

  const configKey = `${host}|${port}|${secure}|${user}`;
  if (cachedTransporter && cachedConfigKey === configKey) {
    return cachedTransporter;
  }

  cachedTransporter = host
    ? nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      })
    : nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
      });

  cachedConfigKey = configKey;
  return cachedTransporter;
}

function getFromAddress() {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || 'bracudiganta@gmail.com').trim();
  const fromName = (process.env.SMTP_FROM_NAME || 'BRACU Diganta Recruitment').trim();
  return `"${fromName}" <${user}>`;
}

function buildEmailHtml({ title, preheader, greeting, intro, dateStr, timeStr, location, preference, footerNote }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#0f172a;padding:28px 32px;">
              <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#38bdf8;font-weight:700;">BRACU DIGANTA</p>
              <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;color:#ffffff;font-weight:700;">${title}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">${greeting}</p>
              <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#334155;">${intro}</p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <p style="margin:0 0 10px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;font-weight:700;">Interview Details</p>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;color:#0f172a;">
                      <tr>
                        <td style="padding:6px 0;color:#64748b;width:110px;font-weight:600;">Date</td>
                        <td style="padding:6px 0;font-weight:700;">${dateStr}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;font-weight:600;">Time</td>
                        <td style="padding:6px 0;font-weight:700;">${timeStr} (Bangladesh Time)</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;font-weight:600;">Location</td>
                        <td style="padding:6px 0;font-weight:700;">${location}</td>
                      </tr>
                      ${
                        preference
                          ? `<tr>
                        <td style="padding:6px 0;color:#64748b;font-weight:600;">Applied For</td>
                        <td style="padding:6px 0;font-weight:600;">${preference}</td>
                      </tr>`
                          : ''
                      }
                    </table>
                  </td>
                </tr>
              </table>

              <p style="margin:22px 0 0;font-size:14px;line-height:1.6;color:#475569;">${footerNote}</p>
              <p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#334155;">
                Best regards,<br />
                <strong>Team BRACU Diganta</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                This is an automated recruitment email from BRACU Diganta. If you have any questions, please reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendInterviewInviteEmail(application) {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      error: 'Email service not configured (missing SMTP_USER / SMTP_PASS in .env)',
    };
  }

  const recipients = getRecipientEmails(application);
  if (recipients.length === 0) {
    return { sent: false, error: 'No valid recipient email address found' };
  }

  const scheduledAt = application.interviewScheduledAt
    ? new Date(application.interviewScheduledAt)
    : calculateNextInterviewDate(application.createdAt || new Date());
  const location = application.interviewLocation || DEFAULT_INTERVIEW_LOCATION;
  const dateStr = formatInterviewDateBD(scheduledAt);
  const timeStr = formatInterviewTimeBD(scheduledAt);
  const preference = [application.firstPreference, application.firstPreferenceSubsection]
    .filter(Boolean)
    .join(' — ');

  const subject = `BRACU Diganta Interview Invitation — ${dateStr} at ${timeStr}`;
  const text = [
    `Hello ${application.fullName},`,
    '',
    'Thank you for applying to BRACU Diganta! We have received your application and would like to invite you to your interview.',
    '',
    'Interview Details:',
    `- Date: ${dateStr}`,
    `- Time: ${timeStr} (Bangladesh Time)`,
    `- Location: ${location}`,
    preference ? `- Applied For: ${preference}` : '',
    '',
    'Please arrive at least 10 minutes before your scheduled time and bring your Student ID (and portfolio/projects if applicable). We will also send you a reminder one day before your interview.',
    '',
    'Best regards,',
    'Team BRACU Diganta',
  ]
    .filter(Boolean)
    .join('\n');

  const html = buildEmailHtml({
    title: 'Interview Invitation',
    preheader: `Your BRACU Diganta interview is scheduled for ${dateStr} at ${timeStr} (${location}).`,
    greeting: `Hello <strong>${application.fullName}</strong>,`,
    intro:
      'Thank you for applying to <strong>BRACU Diganta</strong>! We have received your application and have scheduled your interview. Please attend according to the details below:',
    dateStr,
    timeStr,
    location,
    preference,
    footerNote:
      'Please arrive at least 10 minutes early and bring your Student ID (plus any portfolio or project work you would like to share). You will also receive an automatic reminder email one day before your interview.',
  });

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      to: recipients.join(', '),
      subject,
      text,
      html,
    });
    return { sent: true, recipients, scheduledAt };
  } catch (error) {
    console.error('Failed to send interview invite email:', error);
    return { sent: false, error: error.message || 'SMTP send failed' };
  }
}

export async function sendInterviewReminderEmail(application) {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      error: 'Email service not configured (missing SMTP_USER / SMTP_PASS in .env)',
    };
  }

  const recipients = getRecipientEmails(application);
  if (recipients.length === 0) {
    return { sent: false, error: 'No valid recipient email address found' };
  }

  const scheduledAt = application.interviewScheduledAt
    ? new Date(application.interviewScheduledAt)
    : calculateNextInterviewDate(application.createdAt || new Date());
  const location = application.interviewLocation || DEFAULT_INTERVIEW_LOCATION;
  const dateStr = formatInterviewDateBD(scheduledAt);
  const timeStr = formatInterviewTimeBD(scheduledAt);
  const preference = [application.firstPreference, application.firstPreferenceSubsection]
    .filter(Boolean)
    .join(' — ');

  const subject = `Reminder: Your BRACU Diganta Interview is Tomorrow — ${dateStr} at ${timeStr}`;
  const text = [
    `Hello ${application.fullName},`,
    '',
    'This is a friendly reminder that your BRACU Diganta interview is scheduled for tomorrow.',
    '',
    'Interview Details:',
    `- Date: ${dateStr}`,
    `- Time: ${timeStr} (Bangladesh Time)`,
    `- Location: ${location}`,
    preference ? `- Applied For: ${preference}` : '',
    '',
    'Please arrive at least 10 minutes early with your Student ID. We look forward to meeting you!',
    '',
    'Best regards,',
    'Team BRACU Diganta',
  ]
    .filter(Boolean)
    .join('\n');

  const html = buildEmailHtml({
    title: 'Interview Reminder — Tomorrow!',
    preheader: `Reminder: Your BRACU Diganta interview is tomorrow (${dateStr}) at ${timeStr} in ${location}.`,
    greeting: `Hello <strong>${application.fullName}</strong>,`,
    intro:
      'This is a friendly reminder that your <strong>BRACU Diganta</strong> interview is scheduled for <strong>tomorrow</strong>. Here are your interview details:',
    dateStr,
    timeStr,
    location,
    preference,
    footerNote:
      'Please try to arrive 10 minutes before 5:00 PM with your Student ID. We look forward to seeing you there!',
  });

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      to: recipients.join(', '),
      subject,
      text,
      html,
    });
    return { sent: true, recipients, scheduledAt };
  } catch (error) {
    console.error('Failed to send interview reminder email:', error);
    return { sent: false, error: error.message || 'SMTP send failed' };
  }
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendShortlistTaskEmail(application) {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      error: 'Email service not configured (missing SMTP_USER / SMTP_PASS in .env)',
    };
  }

  const recipients = getRecipientEmails(application);
  if (recipients.length === 0) {
    return { sent: false, error: 'No valid recipient email address found' };
  }

  const preference = [application.firstPreference, application.firstPreferenceSubsection]
    .filter(Boolean)
    .join(' — ');
  const taskDetails = String(application.taskDetails || '').trim();
  const taskDeadline = String(application.taskDeadline || '').trim();

  const subject = `Congratulations! You've Been Shortlisted — BRACU Diganta Assigned Task`;

  const text = [
    `Hello ${application.fullName},`,
    '',
    'Congratulations! You have been shortlisted for the next stage of BRACU Diganta recruitment.',
    preference ? `Team / Preference: ${preference}` : '',
    '',
    'Assigned Task:',
    taskDetails || 'Your team lead will share any additional task materials with you shortly. Please reply to this email if you need clarification.',
    taskDeadline ? `\nSubmission Deadline: ${taskDeadline}` : '',
    '',
    'Please complete and submit your assigned task on time. If you have any questions regarding the task, feel free to reply directly to this email.',
    '',
    'Best regards,',
    'Team BRACU Diganta',
  ]
    .filter((line) => line !== null && line !== undefined)
    .join('\n');

  const taskHtml = taskDetails
    ? escapeHtml(taskDetails).replace(/\r?\n/g, '<br />')
    : 'Your team lead will share any additional task materials with you shortly. Please reply to this email if you have any questions.';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Shortlisted — Assigned Task</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">Congratulations! You have been shortlisted for BRACU Diganta. View your assigned task inside.</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#0f172a;padding:28px 32px;">
              <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#fbbf24;font-weight:700;">BRACU DIGANTA • SHORTLISTED</p>
              <h1 style="margin:8px 0 0;font-size:22px;line-height:1.3;color:#ffffff;font-weight:700;">You've Been Shortlisted!</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1e293b;">Hello <strong>${escapeHtml(application.fullName)}</strong>,</p>
              <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#334155;">
                Congratulations! You have been <strong>shortlisted</strong> for the next stage of <strong>BRACU Diganta</strong> recruitment${preference ? ` for <strong>${escapeHtml(preference)}</strong>` : ''}. Below is your assigned task:
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <p style="margin:0 0 10px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#b45309;font-weight:700;">Assigned Task</p>
                    <p style="margin:0;font-size:14px;line-height:1.65;color:#1e293b;">${taskHtml}</p>
                    ${
                      taskDeadline
                        ? `<p style="margin:14px 0 0;padding-top:12px;border-top:1px solid #fde68a;font-size:13px;color:#92400e;"><strong>Submission Deadline:</strong> ${escapeHtml(taskDeadline)}</p>`
                        : ''
                    }
                  </td>
                </tr>
              </table>

              <p style="margin:22px 0 0;font-size:14px;line-height:1.6;color:#475569;">
                Please complete and submit your task by the deadline. If you have any questions or need clarification, simply reply to this email.
              </p>
              <p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#334155;">
                Best regards,<br />
                <strong>Team BRACU Diganta</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                This is an automated recruitment email from BRACU Diganta.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    await transporter.sendMail({
      from: getFromAddress(),
      to: recipients.join(', '),
      subject,
      text,
      html,
    });
    return { sent: true, recipients };
  } catch (error) {
    console.error('Failed to send shortlist task email:', error);
    return { sent: false, error: error.message || 'SMTP send failed' };
  }
}

/**
 * Finds all candidates whose interview is within the next 24 hours (1 day before),
 * who have not yet received a reminder, have not attended, and are not rejected/selected,
 * and sends them the 1-day-before reminder email.
 */
export async function processDueInterviewReminders(ApplicationModel) {
  if (!isMailerConfigured()) {
    return { checked: 0, sent: 0, failed: 0, skipped: true, reason: 'Mailer not configured' };
  }

  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const dueApplications = await ApplicationModel.find({
    interviewScheduledAt: { $gt: now, $lte: in24Hours },
    interviewReminderSent: { $ne: true },
    interviewAttended: { $ne: true },
    status: { $nin: ['rejected', 'selected'] },
  }).select('-cvFile.data');

  let sent = 0;
  let failed = 0;

  for (const app of dueApplications) {
    const result = await sendInterviewReminderEmail(app);
    if (result.sent) {
      await ApplicationModel.findByIdAndUpdate(app._id, {
        $set: {
          interviewReminderSent: true,
          interviewReminderSentAt: new Date(),
          interviewReminderError: '',
        },
      });
      sent += 1;
    } else {
      await ApplicationModel.findByIdAndUpdate(app._id, {
        $set: {
          interviewReminderError: result.error || 'Reminder send failed',
        },
      });
      failed += 1;
    }
  }

  if (dueApplications.length > 0) {
    console.log(
      `[Recruitment Mailer] Processed ${dueApplications.length} due interview reminders: ${sent} sent, ${failed} failed.`
    );
  }

  return { checked: dueApplications.length, sent, failed, skipped: false };
}

// ============================================================================
// PORTAL ANNOUNCEMENTS & WEEKLY MEETING REMINDER EMAILS
// ============================================================================

const WEEKDAY_INDEX = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const CATEGORY_META = {
  announcement: { label: 'ANNOUNCEMENT', accent: '#38bdf8', badgeBg: '#eff6ff', badgeColor: '#1d4ed8' },
  update: { label: 'TEAM UPDATE', accent: '#34d399', badgeBg: '#ecfdf5', badgeColor: '#047857' },
  meeting: { label: 'MEETING NOTICE', accent: '#a78bfa', badgeBg: '#f5f3ff', badgeColor: '#6d28d9' },
  urgent: { label: 'URGENT NOTICE', accent: '#fb7185', badgeBg: '#fff1f2', badgeColor: '#be123c' },
};

export function getNextWeeklyMeetingOccurrence(config, now = new Date()) {
  const baseDate = now instanceof Date ? now : new Date(now);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).formatToParts(baseDate);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const currentWeekday = WEEKDAY_INDEX[map.weekday] ?? 0;

  const targetWeekday = Number.isInteger(config?.dayOfWeek) ? config.dayOfWeek : 4;
  const [rawH, rawM] = String(config?.timeHHMM || '17:00').split(':');
  const hour = Number.isFinite(Number(rawH)) ? Number(rawH) : 17;
  const minute = Number.isFinite(Number(rawM)) ? Number(rawM) : 0;

  let daysUntil = (targetWeekday - currentWeekday + 7) % 7;
  let meetingDate = new Date(
    Date.UTC(year, month - 1, day + daysUntil, hour - BD_UTC_OFFSET_HOURS, minute, 0, 0)
  );

  if (meetingDate.getTime() <= baseDate.getTime()) {
    daysUntil += 7;
    meetingDate = new Date(
      Date.UTC(year, month - 1, day + daysUntil, hour - BD_UTC_OFFSET_HOURS, minute, 0, 0)
    );
  }

  const keyParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(meetingDate);

  return {
    meetingDate,
    occurrenceKey: keyParts, // YYYY-MM-DD in Asia/Dhaka
  };
}

export async function sendAnnouncementEmail({ announcement, recipients, isUpdate = false }) {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      count: 0,
      error: 'Email service not configured (missing SMTP_USER / SMTP_PASS in .env)',
    };
  }

  const cleanRecipients = Array.from(
    new Set(
      (recipients || [])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e && e.includes('@'))
    )
  );

  if (cleanRecipients.length === 0) {
    return { sent: false, count: 0, error: 'No member email addresses found' };
  }

  const meta = CATEGORY_META[announcement.category] || CATEGORY_META.announcement;
  const prefix = isUpdate ? '[Updated] ' : '';
  const subject = `${prefix}[BRACU Diganta ${meta.label}] ${announcement.title}`;
  const authorLine = announcement.authorName || announcement.authorEmail || 'BRACU Diganta Admin';
  const contentHtml = escapeHtml(announcement.content).replace(/\r?\n/g, '<br />');

  const text = [
    `BRACU DIGANTA — ${meta.label}`,
    '',
    announcement.title,
    '='.repeat(Math.min(announcement.title.length, 60)),
    '',
    announcement.content,
    '',
    `Posted by: ${authorLine}`,
    '',
    '— BRACU Diganta Portal',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(announcement.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#0f172a;padding:26px 32px;">
              <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${meta.accent};font-weight:700;">BRACU DIGANTA • ${meta.label}</p>
              <h1 style="margin:8px 0 0;font-size:21px;line-height:1.35;color:#ffffff;font-weight:700;">${escapeHtml(announcement.title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <div style="font-size:15px;line-height:1.7;color:#1e293b;">${contentHtml}</div>
              <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b;">
                Posted by <strong style="color:#0f172a;">${escapeHtml(authorLine)}</strong> via BRACU Diganta Portal
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                You are receiving this because you are an authorized member of BRACU Diganta.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const senderEmail = (process.env.SMTP_USER || process.env.GMAIL_USER || 'bracudiganta@gmail.com').trim();

  try {
    await transporter.sendMail({
      from: `"BRACU Diganta Portal" <${senderEmail}>`,
      to: senderEmail,
      bcc: cleanRecipients,
      subject,
      text,
      html,
    });
    return { sent: true, count: cleanRecipients.length };
  } catch (error) {
    console.error('Failed to send announcement email:', error);
    return { sent: false, count: 0, error: error.message || 'SMTP send failed' };
  }
}

export async function sendWeeklyMeetingReminderEmail({ config, meetingDate, recipients }) {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      count: 0,
      error: 'Email service not configured (missing SMTP_USER / SMTP_PASS in .env)',
    };
  }

  const cleanRecipients = Array.from(
    new Set(
      (recipients || [])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e && e.includes('@'))
    )
  );

  if (cleanRecipients.length === 0) {
    return { sent: false, count: 0, error: 'No member email addresses found' };
  }

  const title = config?.title || 'BRACU Diganta Weekly Team Meeting';
  const location = config?.location || DEFAULT_INTERVIEW_LOCATION;
  const meetingLink = String(config?.meetingLink || '').trim();
  const agenda = String(config?.agenda || '').trim();
  const dateStr = formatInterviewDateBD(meetingDate);
  const timeStr = formatInterviewTimeBD(meetingDate);

  const subject = `Reminder: ${title} — ${dateStr} at ${timeStr}`;

  const text = [
    'Hello Team BRACU Diganta,',
    '',
    `This is your weekly reminder for: ${title}`,
    '',
    'Meeting Details:',
    `- Date: ${dateStr}`,
    `- Time: ${timeStr} (Bangladesh Time)`,
    `- Location: ${location}`,
    meetingLink ? `- Meeting Link: ${meetingLink}` : '',
    agenda ? `\nAgenda / Notes:\n${agenda}` : '',
    '',
    'Please be on time and come prepared with your sub-team updates.',
    '',
    'Best regards,',
    'Team BRACU Diganta',
  ]
    .filter(Boolean)
    .join('\n');

  const agendaHtml = agenda ? escapeHtml(agenda).replace(/\r?\n/g, '<br />') : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background-color:#0f172a;padding:26px 32px;">
              <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#a78bfa;font-weight:700;">BRACU DIGANTA • WEEKLY MEETING REMINDER</p>
              <h1 style="margin:8px 0 0;font-size:21px;line-height:1.35;color:#ffffff;font-weight:700;">${escapeHtml(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
                Hello Team, this is your reminder for our upcoming weekly meeting. Please join on time with your updates!
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;color:#0f172a;">
                      <tr>
                        <td style="padding:6px 0;color:#64748b;width:110px;font-weight:600;">Date</td>
                        <td style="padding:6px 0;font-weight:700;">${dateStr}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;font-weight:600;">Time</td>
                        <td style="padding:6px 0;font-weight:700;">${timeStr} (Bangladesh Time)</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;font-weight:600;">Location</td>
                        <td style="padding:6px 0;font-weight:700;">${escapeHtml(location)}</td>
                      </tr>
                      ${
                        meetingLink
                          ? `<tr>
                        <td style="padding:6px 0;color:#64748b;font-weight:600;">Link</td>
                        <td style="padding:6px 0;"><a href="${escapeHtml(meetingLink)}" style="color:#2563eb;font-weight:600;word-break:break-all;">${escapeHtml(meetingLink)}</a></td>
                      </tr>`
                          : ''
                      }
                    </table>
                  </td>
                </tr>
              </table>

              ${
                agendaHtml
                  ? `<div style="margin-top:18px;background-color:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:16px 18px;">
                <p style="margin:0 0 6px;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#6d28d9;font-weight:700;">Agenda / Notes</p>
                <p style="margin:0;font-size:14px;line-height:1.6;color:#1e293b;">${agendaHtml}</p>
              </div>`
                  : ''
              }

              <p style="margin:22px 0 0;font-size:14px;line-height:1.6;color:#334155;">
                See you there,<br />
                <strong>Team BRACU Diganta</strong>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">
                Automated weekly meeting reminder from BRACU Diganta Portal.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const senderEmail = (process.env.SMTP_USER || process.env.GMAIL_USER || 'bracudiganta@gmail.com').trim();

  try {
    await transporter.sendMail({
      from: `"BRACU Diganta Portal" <${senderEmail}>`,
      to: senderEmail,
      bcc: cleanRecipients,
      subject,
      text,
      html,
    });
    return { sent: true, count: cleanRecipients.length, meetingDate };
  } catch (error) {
    console.error('Failed to send weekly meeting reminder:', error);
    return { sent: false, count: 0, error: error.message || 'SMTP send failed' };
  }
}

export async function processDueWeeklyMeetingReminder(WeeklyMeetingConfigModel, getRecipientsByAudience) {
  if (!isMailerConfigured()) {
    return { sent: false, skipped: true, reason: 'Mailer not configured' };
  }

  const config = await WeeklyMeetingConfigModel.findOne({ key: 'weekly_meeting' });
  if (!config || !config.enabled) {
    return { sent: false, skipped: true, reason: 'Weekly meeting reminder disabled or not configured' };
  }

  const now = new Date();
  const { meetingDate, occurrenceKey } = getNextWeeklyMeetingOccurrence(config, now);

  if (config.lastReminderForOccurrence === occurrenceKey) {
    return { sent: false, skipped: true, reason: `Already sent for ${occurrenceKey}` };
  }

  const leadMs = (Number(config.reminderHoursBefore) || 24) * 60 * 60 * 1000;
  const reminderWindowStart = meetingDate.getTime() - leadMs;

  if (now.getTime() < reminderWindowStart || now.getTime() >= meetingDate.getTime()) {
    return { sent: false, skipped: true, reason: 'Outside reminder window', nextMeetingAt: meetingDate };
  }

  const recipients = await getRecipientsByAudience(config);
  const result = await sendWeeklyMeetingReminderEmail({ config, meetingDate, recipients });

  if (result.sent) {
    await WeeklyMeetingConfigModel.findByIdAndUpdate(config._id, {
      $set: {
        lastReminderForOccurrence: occurrenceKey,
        lastReminderSentAt: new Date(),
        lastReminderCount: result.count,
        lastReminderError: '',
      },
    });
    console.log(
      `[Weekly Meeting Mailer] Sent reminder for ${occurrenceKey} to ${result.count} member(s).`
    );
  } else {
    await WeeklyMeetingConfigModel.findByIdAndUpdate(config._id, {
      $set: {
        lastReminderError: result.error || 'Reminder send failed',
      },
    });
  }

  return { ...result, occurrenceKey, meetingDate };
}
