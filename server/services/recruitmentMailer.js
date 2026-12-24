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
  const daysToAdd = DAYS_TO_TARGET_THURSDAY[map.weekday] ?? 7;

  return new Date(
    Date.UTC(
      Number(map.year),
      Number(map.month) - 1,
      Number(map.day) + daysToAdd,
      DEFAULT_INTERVIEW_HOUR_BD - BD_UTC_OFFSET_HOURS,
      DEFAULT_INTERVIEW_MINUTE_BD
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

function cleanEmails(list) {
  return Array.from(
    new Set(
      (list || [])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e.includes('@'))
    )
  );
}

export function getRecipientEmails(application) {
  return cleanEmails([application?.universityEmail, application?.personalEmail]);
}

// ============================================================================
// TRANSPORT
// ============================================================================

const NOT_CONFIGURED = 'Email service not configured (missing SMTP_USER / SMTP_PASS in .env)';

let cachedTransporter = null;
let cachedConfigKey = '';

function getCredentials() {
  return {
    user: (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim(),
    pass: (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim(),
  };
}

export function isMailerConfigured() {
  const { user, pass } = getCredentials();
  return Boolean(user && pass);
}

function getTransporter() {
  const { user, pass } = getCredentials();
  if (!user || !pass) return null;

  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  const configKey = `${host}|${port}|${secure}|${user}`;
  if (cachedTransporter && cachedConfigKey === configKey) return cachedTransporter;

  cachedTransporter = nodemailer.createTransport(
    host ? { host, port, secure, auth: { user, pass } } : { service: 'gmail', auth: { user, pass } }
  );
  cachedConfigKey = configKey;
  return cachedTransporter;
}

function getSenderEmail() {
  return getCredentials().user || 'bracudiganta@gmail.com';
}

function getFromAddress(defaultName = 'BRACU Diganta Recruitment') {
  const name = (process.env.SMTP_FROM_NAME || defaultName).trim();
  return `"${name}" <${getSenderEmail()}>`;
}

// ============================================================================
// SHARED EMAIL DESIGN
// ============================================================================

const DEFAULT_EMAIL_ASSETS_BASE_URL = 'https://www.bracudiganta.com/email-assets';

function getEmailAssetUrl(filename) {
  const base = (process.env.EMAIL_ASSETS_BASE_URL || DEFAULT_EMAIL_ASSETS_BASE_URL)
    .trim()
    .replace(/\/+$/, '');
  return `${base}/${encodeURIComponent(filename)}`;
}

// Colours taken from the Diganta mission patch
const NAVY = '#14213d';
const CRIMSON = '#8c1c47';
const BLUE = '#2b62ad';
const INK = '#1f2937';
const MUTED = '#667085';
const LINE = '#e4e7ec';
const FONT = "font-family:'Segoe UI',Helvetica,Arial,sans-serif;";

const CATEGORY_META = {
  announcement: { label: 'Announcement', accent: BLUE },
  update: { label: 'Team update', accent: '#0f766e' },
  meeting: { label: 'Meeting notice', accent: '#5b3f99' },
  urgent: { label: 'Urgent notice', accent: '#b42318' },
};

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const multiline = (value) => escapeHtml(value).replace(/\r?\n/g, '<br />');

const paragraph = (html, style = '') =>
  `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${INK};${style}">${html}</p>`;

/** rows: [label, plainTextValue] or [label, value, linkUrl] */
function detailsTable(rows) {
  const cell = `border:1px solid ${LINE};padding:11px 14px;`;
  const body = rows
    .filter(([, value]) => value)
    .map(([label, value, href]) => {
      const safe = escapeHtml(value);
      const content = href
        ? `<a href="${escapeHtml(href)}" style="color:${BLUE};word-break:break-all;">${safe}</a>`
        : safe;
      return `<tr>
<td valign="top" width="128" bgcolor="#f3f5f8" style="${cell}font-size:13px;color:${MUTED};">${label}</td>
<td valign="top" style="${cell}font-size:14px;font-weight:600;color:${INK};">${content}</td>
</tr>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:4px 0 22px;border-collapse:collapse;">${body}</table>`;
}

function textPanel(heading, html) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;border-collapse:collapse;">
<tr><td bgcolor="${NAVY}" style="padding:10px 14px;font-size:13px;font-weight:600;color:#ffffff;">${heading}</td></tr>
<tr><td style="border:1px solid ${LINE};padding:16px 14px;font-size:14px;line-height:1.7;color:${INK};word-break:break-word;">${html}</td></tr></table>`;
}

/** title and preheader are plain text; body is trusted HTML built with the helpers above. */
function renderEmail({ title, preheader, kicker, body, signoff = 'Best regards,', footer }) {
  const now = new Date();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#eef1f5;${FONT}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef1f5;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};${FONT}">
  <tr><td height="6" bgcolor="${NAVY}" style="font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td style="padding:24px 36px 0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-bottom:2px solid ${NAVY};"><tr>
      <td width="84" valign="middle" style="padding-bottom:16px;"><img src="${getEmailAssetUrl('diganta-logo.png')}" width="84" alt="BRACU Diganta" style="display:block;border:0;" /></td>
      <td valign="middle" style="padding:0 12px 16px 14px;font-size:21px;font-weight:700;color:${NAVY};">BRACU Diganta</td>
      <td valign="middle" align="right" style="padding-bottom:16px;font-size:12px;color:${MUTED};white-space:nowrap;">${formatInterviewDateBD(now)}</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:26px 36px 10px;">
    ${kicker ? `<p style="margin:0 0 6px;font-size:15px;font-weight:700;letter-spacing:0.2px;color:${kicker.color};">${kicker.text}</p>` : ''}
    <h1 style="margin:0 0 22px;font-size:22px;line-height:1.35;color:${NAVY};">${escapeHtml(title)}</h1>
    ${body}
    ${paragraph(`${signoff}<br /><br /><strong>Team BRACU Diganta</strong>`, 'margin-top:8px;')}
  </td></tr>
  <tr><td style="padding:0 36px 24px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid ${LINE};"><tr>
      <td width="80" valign="middle" style="padding-top:18px;"><img src="${getEmailAssetUrl('lasset-logo.png')}" width="80" alt="LASSET" style="display:block;border:0;" /></td>
      <td valign="middle" style="padding:18px 14px 0;font-size:12px;line-height:1.7;color:${MUTED};">${footer}<br />
        <a href="mailto:${escapeHtml(getSenderEmail())}" style="color:${BLUE};">${escapeHtml(getSenderEmail())}</a>
      </td>
      <td width="76" align="right" valign="middle" style="padding-top:18px;"><img src="${getEmailAssetUrl('diganta-qr.png')}" width="76" alt="Diganta QR code" style="display:block;border:0;" /></td>
    </tr></table>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// Removes null/false entries but keeps intentional blank lines
const toText = (lines) =>
  lines
    .filter((l) => typeof l === 'string')
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');

async function deliver(label, message) {
  const transporter = getTransporter();
  if (!transporter) return { sent: false, error: NOT_CONFIGURED };
  try {
    await transporter.sendMail(message);
    return { sent: true };
  } catch (error) {
    console.error(`Failed to send ${label}:`, error);
    return { sent: false, error: error.message || 'SMTP send failed' };
  }
}

// ============================================================================
// RECRUITMENT EMAILS
// ============================================================================

const preferenceOf = (a) =>
  [a.firstPreference, a.firstPreferenceSubsection].filter(Boolean).join(' / ');

async function sendInterviewEmail(application, isReminder) {
  if (!getTransporter()) return { sent: false, error: NOT_CONFIGURED };

  const recipients = getRecipientEmails(application);
  if (recipients.length === 0) return { sent: false, error: 'No valid recipient email address found' };

  const scheduledAt = application.interviewScheduledAt
    ? new Date(application.interviewScheduledAt)
    : calculateNextInterviewDate(application.createdAt || new Date());
  const location = application.interviewLocation || DEFAULT_INTERVIEW_LOCATION;
  const dateStr = formatInterviewDateBD(scheduledAt);
  const timeStr = formatInterviewTimeBD(scheduledAt);
  const preference = preferenceOf(application);

  // A reminder can go out on the interview day itself, so don't always say "tomorrow"
  const day =
    formatInterviewDateBD(new Date()) === dateStr ? 'today' : 'tomorrow';

  const title = isReminder ? `Your interview is ${day}` : 'Interview invitation';
  const intro = isReminder
    ? `This is a reminder that your BRACU Diganta interview is scheduled for ${day}.`
    : 'Thank you for applying to BRACU Diganta. We have received your application and scheduled your interview.';
  const closing = isReminder
    ? 'Please arrive at least 10 minutes early and bring your Student ID. We look forward to meeting you.'
    : 'Please arrive at least 10 minutes early and bring your Student ID, along with any portfolio or project work you would like to share. We will send you a reminder before the interview.';

  const result = await deliver(isReminder ? 'interview reminder email' : 'interview invite email', {
    from: getFromAddress(),
    to: recipients.join(', '),
    subject: isReminder
      ? `Reminder: Your BRACU Diganta interview is ${day}, ${dateStr} at ${timeStr}`
      : `BRACU Diganta interview invitation: ${dateStr} at ${timeStr}`,
    text: toText([
      `Dear ${application.fullName},`,
      '',
      intro,
      '',
      `Date: ${dateStr}`,
      `Time: ${timeStr} (Bangladesh Time)`,
      `Venue: ${location}`,
      preference ? `Applied for: ${preference}` : null,
      '',
      closing,
      '',
      'Best regards,',
      'Team BRACU Diganta',
    ]),
    html: renderEmail({
      title,
      preheader: `${dateStr} at ${timeStr}, ${location}`,
      body:
        paragraph(`Dear <strong>${escapeHtml(application.fullName)}</strong>,`) +
        paragraph(intro) +
        detailsTable(
          [
            ['Date', dateStr],
            ['Time', `${timeStr} (Bangladesh Time)`],
            ['Venue', location],
            ['Applied for', preference],
          ]
        ) +
        paragraph(closing),
      footer: 'Recruitment team. Reply to this email with any questions.',
    }),
  });

  return result.sent ? { sent: true, recipients, scheduledAt } : result;
}

export async function sendInterviewInviteEmail(application) {
  return sendInterviewEmail(application, false);
}

export async function sendInterviewReminderEmail(application) {
  return sendInterviewEmail(application, true);
}

export async function sendShortlistTaskEmail(application) {
  if (!getTransporter()) return { sent: false, error: NOT_CONFIGURED };

  const recipients = getRecipientEmails(application);
  if (recipients.length === 0) return { sent: false, error: 'No valid recipient email address found' };

  const preference = preferenceOf(application);
  const taskDetails = String(application.taskDetails || '').trim();
  const deadline = String(application.taskDeadline || '').trim();
  const task =
    taskDetails ||
    'Your team lead will share the task materials with you shortly. Please reply to this email if you need clarification.';
  const closing = `Please submit your task ${deadline ? 'by the deadline' : 'on time'}. If you have any questions, reply directly to this email.`;

  const result = await deliver('shortlist task email', {
    from: getFromAddress(),
    to: recipients.join(', '),
    subject: "You've been shortlisted: your BRACU Diganta task",
    text: toText([
      `Dear ${application.fullName},`,
      '',
      'Congratulations! You have been shortlisted for the next stage of BRACU Diganta recruitment.',
      preference ? `Team: ${preference}` : null,
      '',
      'Your task:',
      task,
      deadline ? `\nSubmission deadline: ${deadline}` : null,
      '',
      closing,
      '',
      'Best regards,',
      'Team BRACU Diganta',
    ]),
    html: renderEmail({
      title: "You've been shortlisted",
      kicker: { text: 'Congratulations', color: CRIMSON },
      preheader: 'Your assigned task for the next stage is inside.',
      body:
        paragraph(`Dear <strong>${escapeHtml(application.fullName)}</strong>,`) +
        paragraph(
          'We are pleased to let you know that you have been shortlisted for the next stage of BRACU Diganta recruitment.'
        ) +
        detailsTable(
          [
            ['Team', preference],
            ['Deadline', deadline],
          ]
        ) +
        textPanel('Your task', multiline(task)) +
        paragraph(closing),
      footer: 'Recruitment team. Reply to this email with any questions.',
    }),
  });

  return result.sent ? { sent: true, recipients } : result;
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
        $set: { interviewReminderError: result.error || 'Reminder send failed' },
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

const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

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

  const at = (days) =>
    new Date(Date.UTC(year, month - 1, day + days, hour - BD_UTC_OFFSET_HOURS, minute));

  const daysUntil = (targetWeekday - currentWeekday + 7) % 7;
  let meetingDate = at(daysUntil);
  if (meetingDate.getTime() <= baseDate.getTime()) meetingDate = at(daysUntil + 7);

  const occurrenceKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: BD_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(meetingDate);

  return { meetingDate, occurrenceKey }; // YYYY-MM-DD in Asia/Dhaka
}

export async function sendAnnouncementEmail({ announcement, recipients, isUpdate = false }) {
  if (!getTransporter()) return { sent: false, count: 0, error: NOT_CONFIGURED };

  const bcc = cleanEmails(recipients);
  if (bcc.length === 0) return { sent: false, count: 0, error: 'No member email addresses found' };

  const meta = CATEGORY_META[announcement.category] || CATEGORY_META.announcement;
  const label = isUpdate ? `${meta.label} (updated)` : meta.label;
  const author = announcement.authorName || announcement.authorEmail || 'BRACU Diganta Admin';

  const result = await deliver('announcement email', {
    from: `"BRACU Diganta Portal" <${getSenderEmail()}>`,
    to: getSenderEmail(),
    bcc,
    subject: `${isUpdate ? '[Updated] ' : ''}[BRACU Diganta ${meta.label}] ${announcement.title}`,
    text: toText([
      `BRACU Diganta: ${label}`,
      '',
      announcement.title,
      '',
      announcement.content,
      '',
      `Posted by: ${author}`,
    ]),
    html: renderEmail({
      title: announcement.title,
      kicker: { text: label, color: meta.accent },
      preheader: String(announcement.content || '').slice(0, 120),
      body:
        `<div style="margin-bottom:20px;font-size:15px;line-height:1.7;color:${INK};word-break:break-word;">${multiline(announcement.content)}</div>` +
        detailsTable([['Posted by', author]]),
      signoff: 'Regards,',
      footer: 'You are receiving this as an authorized member of BRACU Diganta.',
    }),
  });

  return result.sent ? { sent: true, count: bcc.length } : { ...result, count: 0 };
}

export async function sendWeeklyMeetingReminderEmail({ config, meetingDate, recipients }) {
  if (!getTransporter()) return { sent: false, count: 0, error: NOT_CONFIGURED };

  const bcc = cleanEmails(recipients);
  if (bcc.length === 0) return { sent: false, count: 0, error: 'No member email addresses found' };

  const title = config?.title || 'BRACU Diganta Weekly Team Meeting';
  const location = config?.location || DEFAULT_INTERVIEW_LOCATION;
  const link = String(config?.meetingLink || '').trim();
  const href = /^https?:\/\//i.test(link) ? link : undefined;
  const agenda = String(config?.agenda || '').trim();
  const dateStr = formatInterviewDateBD(meetingDate);
  const timeStr = formatInterviewTimeBD(meetingDate);
  const closing = 'Please be on time and come prepared with your sub-team updates.';

  const result = await deliver('weekly meeting reminder', {
    from: `"BRACU Diganta Portal" <${getSenderEmail()}>`,
    to: getSenderEmail(),
    bcc,
    subject: `Reminder: ${title}, ${dateStr} at ${timeStr}`,
    text: toText([
      'Dear team,',
      '',
      `This is your weekly reminder for: ${title}`,
      '',
      `Date: ${dateStr}`,
      `Time: ${timeStr} (Bangladesh Time)`,
      `Venue: ${location}`,
      link ? `Meeting link: ${link}` : null,
      agenda ? `\nAgenda:\n${agenda}` : null,
      '',
      closing,
      '',
      'Best regards,',
      'Team BRACU Diganta',
    ]),
    html: renderEmail({
      title,
      kicker: { text: 'Weekly meeting reminder', color: CATEGORY_META.meeting.accent },
      preheader: `${dateStr} at ${timeStr}, ${location}`,
      body:
        paragraph('Dear team,') +
        paragraph('Here are the details for our upcoming weekly meeting.') +
        detailsTable(
          [
            ['Date', dateStr],
            ['Time', `${timeStr} (Bangladesh Time)`],
            ['Venue', location],
            ['Meeting link', link, href],
          ]
        ) +
        (agenda ? textPanel('Agenda', multiline(agenda)) : '') +
        paragraph(closing),
      footer: 'Automated reminder from the BRACU Diganta Portal.',
    }),
  });

  return result.sent ? { sent: true, count: bcc.length, meetingDate } : { ...result, count: 0 };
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
  const windowStart = meetingDate.getTime() - leadMs;

  if (now.getTime() < windowStart || now.getTime() >= meetingDate.getTime()) {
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
    console.log(`[Weekly Meeting Mailer] Sent reminder for ${occurrenceKey} to ${result.count} member(s).`);
  } else {
    await WeeklyMeetingConfigModel.findByIdAndUpdate(config._id, {
      $set: { lastReminderError: result.error || 'Reminder send failed' },
    });
  }

  return { ...result, occurrenceKey, meetingDate };
}

// ============================================================================
// PORTAL TEAM TASK ASSIGNMENT EMAIL
// ============================================================================

const PRIORITY_COLORS = {
  low: '#475569',
  medium: BLUE,
  high: '#b45309',
  urgent: '#b42318',
};

export async function sendTeamTaskAssignedEmail({ task, recipients }) {
  if (!getTransporter()) return { sent: false, count: 0, error: NOT_CONFIGURED };

  const toList = cleanEmails(recipients);
  if (toList.length === 0) return { sent: false, count: 0, error: 'No assignee email addresses found' };

  const priority = String(task.priority || 'medium').toLowerCase();
  const priorityLabel = priority.charAt(0).toUpperCase() + priority.slice(1);
  const priorityColor = PRIORITY_COLORS[priority] || BLUE;
  const assigner = task.assignedByName || task.assignedByEmail || 'BRACU Diganta Lead';
  const deadline = String(task.deadline || '').trim();
  const subteam = String(task.subteam || '').trim();
  const description = String(task.description || '').trim();

  const result = await deliver('team task email', {
    from: `"BRACU Diganta Portal" <${getSenderEmail()}>`,
    to: toList.join(', '),
    subject: `[BRACU Diganta Task] ${task.title}`,
    text: toText([
      'Hello,',
      '',
      `You have been assigned a new task on the BRACU Diganta Portal: ${task.title}`,
      '',
      `Priority: ${priorityLabel}`,
      subteam ? `Sub-team: ${subteam}` : null,
      deadline ? `Deadline: ${deadline}` : null,
      `Assigned by: ${assigner}`,
      description ? `\nTask details:\n${description}` : null,
      '',
      'Please update your progress in the BRACU Diganta Portal (Tasks tab).',
      '',
      'Best regards,',
      'Team BRACU Diganta',
    ]),
    html: renderEmail({
      title: task.title,
      kicker: { text: `New task assigned · ${priorityLabel} priority`, color: priorityColor },
      preheader: description ? description.slice(0, 120) : `Assigned by ${assigner}`,
      body:
        paragraph('You have been assigned a new task on the BRACU Diganta Portal.') +
        detailsTable([
          ['Priority', priorityLabel],
          ['Sub-team', subteam],
          ['Deadline', deadline],
          ['Assigned by', assigner],
        ]) +
        (description ? textPanel('Task details', multiline(description)) : '') +
        paragraph('Please log in to the BRACU Diganta Portal to track and mark your task as completed.'),
      footer: 'Task notification from the BRACU Diganta Portal.',
    }),
  });

  return result.sent ? { sent: true, count: toList.length } : { ...result, count: 0 };
}
