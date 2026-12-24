import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs/promises';
import { existsSync, mkdirSync } from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import multer from 'multer';
import Contact from './models/Contact.js';
import Application from './models/Application.js';
import MemberRole, { PORTAL_ROLES } from './models/MemberRole.js';
import Announcement from './models/Announcement.js';
import WeeklyMeetingConfig from './models/WeeklyMeetingConfig.js';
import TeamTask from './models/TeamTask.js';
import MemberDirectory from './models/MemberDirectory.js';
import {
  DEFAULT_INTERVIEW_LOCATION,
  calculateNextInterviewDate,
  isMailerConfigured,
  sendInterviewInviteEmail,
  sendInterviewReminderEmail,
  sendShortlistTaskEmail,
  processDueInterviewReminders,
  getNextWeeklyMeetingOccurrence,
  sendAnnouncementEmail,
  sendWeeklyMeetingReminderEmail,
  processDueWeeklyMeetingReminder,
  sendTeamTaskAssignedEmail,
} from './services/recruitmentMailer.js';

const execFileAsync = promisify(execFile);

// Multer config: store file in memory (Buffer), max 2 MB for CVs
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }
});

// Multer config for blog images & .md files: up to 10 MB
const blogUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

// Get current directory for dotenv
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 5000;
const FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'bracu-diganta';
const ALLOWED_FIREBASE_PROJECTS = Array.from(
  new Set([FIREBASE_PROJECT_ID, 'bracu-diganta', 'free-time-checker-49662'])
);

// Lightweight Firebase ID token verification using Google's public JWKS
// (Replaces the heavy firebase-admin SDK to save ~100-150MB of RAM)
const GOOGLE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

const DEFAULT_SUPER_ADMINS = new Set([
  'istiak.ahmmed.bishal@g.bracu.ac.bd',
  'bracudiganta@gmail.com',
  'istiakbishal040@gmail.com',
]);

const DEFAULT_TEAM_LEADS = new Set([
  'mountashiourtasnim@gmail.com',
  'hasna.hena.jui@g.bracu.ac.bd',
  'chironjeet.joy@bracu.ac.bd',
  'md.mountashiour.rahman@g.bracu.ac.bd',
  'tanvir.ahmed.tonmoy@g.bracu.ac.bd',
  'atib.mohammad@bracu.ac.bd',
]);

// Authoritative backend allowlists: only these verified emails may hold admin privileges
const ALLOWED_SUPER_ADMIN_EMAILS = new Set(DEFAULT_SUPER_ADMINS);
const ALLOWED_ADMIN_EMAILS = new Set([
  ...DEFAULT_SUPER_ADMINS,
  ...DEFAULT_TEAM_LEADS,
]);

const LOCAL_ROLES_FILE = path.join(__dirname, 'data', 'member-roles.json');

const normalizeEmail = (email) => (email || '').trim().toLowerCase();
const normalizeTeam = (team) => String(team || '').trim().toLowerCase();
const teamsMatch = (a, b) => Boolean(normalizeTeam(a)) && normalizeTeam(a) === normalizeTeam(b);
const isAllowedSuperAdminEmail = (email) => ALLOWED_SUPER_ADMIN_EMAILS.has(normalizeEmail(email));
const isAllowedAdminEmail = (email) => ALLOWED_ADMIN_EMAILS.has(normalizeEmail(email));

const getDefaultSeedRole = (email) => {
  const clean = normalizeEmail(email);
  if (ALLOWED_SUPER_ADMIN_EMAILS.has(clean)) return 'super_admin';
  if (DEFAULT_TEAM_LEADS.has(clean)) return 'team_lead';
  return 'probational_member';
};

const isAdminRole = (role) => role === 'super_admin' || role === 'team_lead';
const isAnnouncementModeratorRole = (role) =>
  role === 'super_admin' || role === 'team_lead' || role === 'sub_team_lead';

// Enforces backend allowlist regardless of any stored DB record or client claim
const resolveAuthorizedRole = (email, storedRole) => {
  const clean = normalizeEmail(email);
  const seedRole = getDefaultSeedRole(clean);
  const candidate = PORTAL_ROLES.includes(storedRole) ? storedRole : seedRole;

  if (!isAllowedAdminEmail(clean)) {
    return isAdminRole(candidate) ? 'probational_member' : candidate;
  }
  if (candidate === 'super_admin' && !isAllowedSuperAdminEmail(clean)) {
    return 'team_lead';
  }
  return candidate;
};

// Portal login is restricted to allowlisted admins or members explicitly approved by a Super Admin
const isAuthorizedPortalMember = (email, record) => {
  const clean = normalizeEmail(email);
  if (isAllowedAdminEmail(clean)) return true;
  if (!record || !record.updatedBy || record.updatedBy === 'system') return false;
  return PORTAL_ROLES.includes(record.role);
};

async function readLocalRolesMap() {
  try {
    const raw = await fs.readFile(LOCAL_ROLES_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeLocalRolesMap(entries) {
  await fs.mkdir(path.dirname(LOCAL_ROLES_FILE), { recursive: true });
  await fs.writeFile(LOCAL_ROLES_FILE, JSON.stringify(entries, null, 2), 'utf-8');
}

async function getMemberRoleRecord(email) {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return null;

  if (mongoose.connection.readyState === 1) {
    return MemberRole.findOne({ email: clean }).lean();
  }
  const local = await readLocalRolesMap();
  return local.find((m) => m.email === clean) || null;
}

async function ensureAndResolveMember(payload) {
  const email = normalizeEmail(payload.email);
  const name = payload.name || '';
  const photoUrl = payload.picture || '';
  const fallbackRole = getDefaultSeedRole(email);

  if (mongoose.connection.readyState === 1) {
    const existing = await MemberRole.findOne({ email });
    if (existing) {
      if (!isAuthorizedPortalMember(email, existing)) return null;
      let dirty = false;
      if (name && !existing.name) { existing.name = name; dirty = true; }
      if (photoUrl && existing.photoUrl !== photoUrl) { existing.photoUrl = photoUrl; dirty = true; }
      if (dirty) await existing.save();
      return existing.toObject();
    }
    if (!isAllowedAdminEmail(email)) return null;
    const created = await MemberRole.create({
      email,
      name,
      photoUrl,
      role: fallbackRole,
      updatedBy: 'seed',
    });
    return created.toObject();
  }

  const local = await readLocalRolesMap();
  const idx = local.findIndex((m) => normalizeEmail(m.email) === email);
  if (idx >= 0) {
    if (!isAuthorizedPortalMember(email, local[idx])) return null;
    if (name && !local[idx].name) local[idx].name = name;
    if (photoUrl) local[idx].photoUrl = photoUrl;
    await writeLocalRolesMap(local);
    return local[idx];
  }
  if (!isAllowedAdminEmail(email)) return null;

  const entry = { email, name, photoUrl, role: fallbackRole, updatedBy: 'seed', updatedAt: new Date().toISOString() };
  local.push(entry);
  await writeLocalRolesMap(local);
  return entry;
}

async function listAllMembersWithRoles() {
  const stored = mongoose.connection.readyState === 1
    ? await MemberRole.find({}).sort({ updatedAt: -1 }).lean()
    : await readLocalRolesMap();

  const byEmail = new Map();
  for (const item of stored) {
    if (item?.email) {
      const cleanEmail = normalizeEmail(item.email);
      if (!isAuthorizedPortalMember(cleanEmail, item)) continue;
      byEmail.set(cleanEmail, {
        ...item,
        email: cleanEmail,
        role: resolveAuthorizedRole(cleanEmail, item.role),
      });
    }
  }

  for (const email of DEFAULT_SUPER_ADMINS) {
    if (!byEmail.has(email)) {
      byEmail.set(email, { email, name: '', photoUrl: '', role: 'super_admin', updatedBy: 'seed' });
    }
  }
  for (const email of DEFAULT_TEAM_LEADS) {
    if (!byEmail.has(email)) {
      byEmail.set(email, { email, name: '', photoUrl: '', role: 'team_lead', updatedBy: 'seed' });
    }
  }

  // Merge approved existing members from MemberDirectory (both G-Suite & personal Gmail)
  if (mongoose.connection.readyState === 1) {
    try {
      const approvedDir = await MemberDirectory.find({ status: 'approved' }).lean();
      for (const entry of approvedDir) {
        const role = resolveAuthorizedRole(entry.gsuiteEmail, entry.assignedRole || 'general_member');
        for (const rawEmail of [entry.gsuiteEmail, entry.gmail]) {
          const clean = normalizeEmail(rawEmail);
          if (!clean) continue;
          if (!byEmail.has(clean)) {
            byEmail.set(clean, {
              email: clean,
              name: entry.fullName || '',
              photoUrl: '',
              role: resolveAuthorizedRole(clean, role),
              studentId: entry.studentId || '',
              phoneNumber: entry.phoneNumber || '',
              subteam: entry.subteam || '',
              updatedBy: entry.reviewedBy || 'directory',
            });
          } else {
            const existing = byEmail.get(clean);
            if (!existing.name && entry.fullName) existing.name = entry.fullName;
            if (!existing.studentId && entry.studentId) existing.studentId = entry.studentId;
            if (!existing.phoneNumber && entry.phoneNumber) existing.phoneNumber = entry.phoneNumber;
          }
        }
      }
    } catch (err) {
      console.warn('Could not merge MemberDirectory into member list:', err.message);
    }
  }

  return Array.from(byEmail.values());
}

async function verifyFirebaseIdToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const err = new Error('Unauthorized: Missing token');
    err.status = 401;
    throw err;
  }
  const token = authHeader.split('Bearer ')[1];
  const { payload } = await jwtVerify(token, GOOGLE_JWKS, {
    audience: ALLOWED_FIREBASE_PROJECTS,
  });
  const validIssuer = ALLOWED_FIREBASE_PROJECTS.some(
    (projectId) => payload.iss === `https://securetoken.google.com/${projectId}`
  );
  if (!validIssuer || typeof payload.email !== 'string' || !payload.email.trim() || !payload.sub) {
    const err = new Error('Unauthorized: Invalid issuer or missing email');
    err.status = 401;
    throw err;
  }
  if (payload.email_verified !== true) {
    const err = new Error('Unauthorized: Verified email required');
    err.status = 401;
    throw err;
  }
  return payload;
}

async function resolveMemberSubteam(email, record) {
  const fromRole = String(record?.subteam || '').trim();
  if (fromRole) return fromRole;
  if (mongoose.connection.readyState === 1) {
    const clean = normalizeEmail(email);
    const dir = await MemberDirectory.findOne({
      status: 'approved',
      $or: [{ gsuiteEmail: clean }, { gmail: clean }],
    })
      .select('subteam')
      .lean();
    if (dir?.subteam) return String(dir.subteam).trim();
  }
  return '';
}

const requireAuth = async (req, res, next) => {
  try {
    const payload = await verifyFirebaseIdToken(req);
    const email = normalizeEmail(payload.email);
    const record = await getMemberRoleRecord(email);
    if (!isAuthorizedPortalMember(email, record)) {
      return res.status(403).json({
        error: `Access denied for ${email}. Only approved BRACU Diganta members can access the portal.`,
      });
    }
    const role = resolveAuthorizedRole(email, record?.role);
    if (role === 'alumni') {
      return res.status(403).json({
        error: 'Alumni accounts do not have internal portal access.',
      });
    }
    req.user = payload;
    req.userEmail = email;
    req.memberRole = role;
    req.isSuperAdmin = isAllowedSuperAdminEmail(email) && role === 'super_admin';
    req.memberSubteam = await resolveMemberSubteam(email, record);
    next();
  } catch (error) {
    console.error('Token verification failed:', error.message);
    return res.status(error.status || 401).json({ error: error.message || 'Unauthorized: Invalid token' });
  }
};

const requireAdmin = async (req, res, next) => {
  await requireAuth(req, res, () => {
    if (!isAllowedAdminEmail(req.userEmail) || !isAdminRole(req.memberRole)) {
      return res.status(403).json({ error: 'Forbidden: Authorized admins only' });
    }
    next();
  });
};

const requireSuperAdmin = async (req, res, next) => {
  await requireAuth(req, res, () => {
    if (!isAllowedSuperAdminEmail(req.userEmail) || req.memberRole !== 'super_admin') {
      return res.status(403).json({ error: 'Forbidden: Super Admin only' });
    }
    next();
  });
};

const requireAnnouncementModerator = async (req, res, next) => {
  await requireAuth(req, res, () => {
    if (!isAnnouncementModeratorRole(req.memberRole)) {
      return res.status(403).json({ error: 'Forbidden: Admins and Moderators only' });
    }
    next();
  });
};

const VALID_AUDIENCES = ['all', 'active', 'general_member', 'probational_member', 'leads', 'alumni', 'team'];

async function getMemberEmailsByAudience(audience = 'all', subteam = '') {
  const members = await listAllMembersWithRoles();
  const filtered = members.filter((m) => {
    if (!m?.email) return false;
    if (audience === 'team' || subteam) {
      if (m.role === 'alumni') return false;
      return subteam ? teamsMatch(m.subteam, subteam) : false;
    }
    if (audience === 'active') return m.role !== 'alumni';
    if (audience === 'leads') return isAnnouncementModeratorRole(m.role);
    if (audience === 'general_member') return m.role === 'general_member';
    if (audience === 'probational_member') return m.role === 'probational_member';
    if (audience === 'alumni') return m.role === 'alumni';
    return true;
  });
  return Array.from(new Set(filtered.map((m) => normalizeEmail(m.email)).filter(Boolean)));
}

function sanitizeEmailList(list) {
  if (!Array.isArray(list)) return [];
  return Array.from(
    new Set(
      list
        .map((e) => normalizeEmail(e))
        .filter((e) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    )
  );
}

async function getWeeklyMeetingRecipients(config) {
  const baseEmails = await getMemberEmailsByAudience(config?.audience || 'all', config?.subteam || '');
  const excluded = new Set(sanitizeEmailList(config?.excludedEmails || []));
  const extra = sanitizeEmailList(config?.extraEmails || []);
  const finalSet = new Set(baseEmails.filter((e) => !excluded.has(e)));
  for (const email of extra) {
    if (!excluded.has(email)) finalSet.add(email);
  }
  return Array.from(finalSet);
}

async function getOrCreateWeeklyMeetingConfig(subteam = '') {
  if (mongoose.connection.readyState !== 1) return null;
  const cleanTeam = String(subteam || '').trim();
  const key = cleanTeam ? `team:${normalizeTeam(cleanTeam)}` : 'weekly_meeting';
  let config = await WeeklyMeetingConfig.findOne({ key });
  if (!config) {
    config = await WeeklyMeetingConfig.create({
      key,
      subteam: cleanTeam,
      enabled: true,
      title: cleanTeam ? `${cleanTeam} Weekly Meeting` : 'BRACU Diganta Weekly Team Meeting',
      dayOfWeek: 4,
      timeHHMM: '17:00',
      location: DEFAULT_INTERVIEW_LOCATION,
      reminderHoursBefore: 24,
      audience: cleanTeam ? 'team' : 'all',
      extraEmails: [],
      excludedEmails: [],
    });
  }
  return config;
}

function applicationMatchesTeam(app, subteam) {
  if (!subteam) return false;
  return teamsMatch(app.firstPreference, subteam) || teamsMatch(app.secondPreference, subteam);
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use('/uploads/cvs', requireAdmin, express.static(path.join(__dirname, 'uploads/cvs')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/blogs', express.static(path.join(__dirname, '../public/blogs')));

// Health check endpoint for Cron-job to prevent Render sleep
app.get('/', (req, res) => res.status(200).send('API is running. Render server is awake!'));

// MongoDB Connection
const connectDB = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      console.warn('MONGODB_URI not set; running in static/Markdown-only mode.');
      return;
    }
    // Disable Mongoose internal buffering to reduce memory footprint
    mongoose.set('bufferCommands', false);
    await mongoose.connect(process.env.MONGODB_URI, {
      maxPoolSize: 5,          // Limit connection pool
      serverSelectionTimeoutMS: 5000,
    });
    console.log('MongoDB Connected Successfully');
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
  }
};

// API Routes
app.post('/api/contact', async (req, res) => {
  try {
    const { organization, email, type, message } = req.body;

    // Validate inputs
    if (!organization || !email || !type || !message) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Create new contact submission
    const newContact = new Contact({
      organization,
      email,
      type,
      message
    });

    await newContact.save();
    
    console.log('New Contact Submission Saved!');
    res.status(201).json({ success: true, message: 'Partnership request submitted successfully!' });
  } catch (error) {
    console.error('Error saving contact:', error);
    res.status(500).json({ error: 'Failed to process request' });
  }
});

app.post('/api/careers', upload.single('cvFile'), async (req, res) => {
  try {
    const data = { ...req.body };

    // Parse JSON string fields (arrays sent via FormData)
    const jsonFields = ['softwareTools', 'comfortableTasks', 'technicalSkills', 'technicalSkillsOtherMap'];
    for (const field of jsonFields) {
      if (typeof data[field] === 'string') {
        try { data[field] = JSON.parse(data[field]); } catch { /* keep as string */ }
      }
    }

    const requiredFields = [
      'universityEmail', 'fullName', 'studentId', 'personalEmail', 'department', 'currentSemester',
      'teamType', 'firstPreference', 'secondPreference', 'whyDiganta', 'aspectsOfInterest',
      'skillsOrStrengths', 'relevantExperiences', 'hopeToLearn'
    ];

    for (const field of requiredFields) {
      if (!data[field]) {
        return res.status(400).json({ error: `Field ${field} is required` });
      }
    }

    const scheduledAt = calculateNextInterviewDate(new Date());
    const applicationData = {
      ...data,
      softwareTools: data.softwareTools || [],
      comfortableTasks: data.comfortableTasks || [],
      completedCredits: data.completedCredits,
      technicalSkills: data.technicalSkills || [],
      cvFileUrl: data.cvFileUrl || '',
      cvFilename: data.cvFilename || (req.file ? req.file.originalname : ''),
      interviewScheduledAt: scheduledAt,
      interviewLocation: DEFAULT_INTERVIEW_LOCATION,
    };

    // Store CV file directly in MongoDB if uploaded via multer
    if (req.file) {
      applicationData.cvFile = {
        data: req.file.buffer,
        contentType: req.file.mimetype,
        filename: req.file.originalname
      };
    }

    const newApplication = new Application(applicationData);
    await newApplication.save();

    // Send automatic interview invitation email (graceful if SMTP is not yet configured)
    const mailResult = await sendInterviewInviteEmail(newApplication);
    await Application.findByIdAndUpdate(newApplication._id, {
      $set: {
        interviewInviteSent: Boolean(mailResult.sent),
        interviewInviteSentAt: mailResult.sent ? new Date() : null,
        interviewInviteError: mailResult.sent ? '' : (mailResult.error || ''),
      },
    });
    
    console.log(
      `New Recruitment Application Saved! Scheduled interview: ${scheduledAt.toISOString()} | Invite sent: ${mailResult.sent}`
    );
    res.status(201).json({
      success: true,
      message: 'Application submitted successfully!',
      interviewScheduledAt: scheduledAt,
      interviewLocation: DEFAULT_INTERVIEW_LOCATION,
      interviewInviteSent: Boolean(mailResult.sent),
    });
  } catch (error) {
    console.error('Error saving application:', error);
    res.status(500).json({ error: 'Failed to process application' });
  }
});

// Route to view CV directly from MongoDB (For backward compatibility with old applications)
app.get('/api/careers/cv/:id', requireAdmin, async (req, res) => {
  try {
    const application = await Application.findById(req.params.id);
    if (!application || !application.cvFile || !application.cvFile.data) {
      return res.status(404).json({ error: 'CV not found' });
    }
    if (!req.isSuperAdmin && !applicationMatchesTeam(application, req.memberSubteam)) {
      return res.status(403).json({ error: 'Forbidden: Application is outside your assigned sub-team' });
    }
    
    // Set headers so the browser displays the PDF natively instead of downloading it
    res.set('Content-Type', application.cvFile.contentType);
    res.set('Content-Disposition', `inline; filename="${application.cvFile.filename}"`);
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.send(application.cvFile.data);
  } catch (error) {
    console.error('Error fetching CV:', error);
    res.status(500).json({ error: 'Failed to retrieve CV' });
  }
});

// Route to fetch all applications (for Admin panel)
app.get('/api/careers/applications', requireAdmin, async (req, res) => {
  try {
    // Select all fields except cvFile.data to avoid downloading massive binary data
    const allApps = await Application.find({}).select('-cvFile.data').sort({ createdAt: -1 });
    const applications = req.isSuperAdmin
      ? allApps
      : allApps.filter((app) => applicationMatchesTeam(app, req.memberSubteam));
    res.status(200).json({
      success: true,
      applications,
      mailerConfigured: isMailerConfigured(),
      teamScoped: !req.isSuperAdmin,
      memberSubteam: req.memberSubteam || '',
    });
  } catch (error) {
    console.error('Error fetching applications:', error);
    res.status(500).json({ error: 'Failed to retrieve applications' });
  }
});

// Route to update a single application's recruitment status
app.patch('/api/careers/applications/:id/status', requireAdmin, async (req, res) => {
  try {
    const { status, taskDetails, taskDeadline } = req.body;
    const validStatuses = ['applied', 'shortlisted', 'interview', 'selected', 'rejected'];
    
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    const existing = await Application.findById(req.params.id).select('-cvFile.data');
    if (!existing) {
      return res.status(404).json({ error: 'Application not found' });
    }
    if (!req.isSuperAdmin && !applicationMatchesTeam(existing, req.memberSubteam)) {
      return res.status(403).json({ error: 'Forbidden: Application is outside your assigned sub-team' });
    }

    const previousStatus = existing.status || 'applied';
    const updateFields = { status };

    if (status === 'shortlisted') {
      if (typeof taskDetails === 'string' && taskDetails.trim()) {
        updateFields.taskDetails = taskDetails.trim();
        updateFields.taskAssigned = true;
        updateFields.taskAssignedAt = existing.taskAssignedAt || new Date();
      }
      if (typeof taskDeadline === 'string') {
        updateFields.taskDeadline = taskDeadline.trim();
      }
    }

    let application = await Application.findByIdAndUpdate(
      req.params.id,
      { $set: updateFields },
      { new: true, select: '-cvFile.data' }
    );

    let shortlistEmailResult = null;
    if (previousStatus !== 'shortlisted' && status === 'shortlisted') {
      shortlistEmailResult = await sendShortlistTaskEmail(application);
      application = await Application.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            shortlistEmailSent: Boolean(shortlistEmailResult.sent),
            shortlistEmailSentAt: shortlistEmailResult.sent ? new Date() : application.shortlistEmailSentAt,
            shortlistEmailError: shortlistEmailResult.sent ? '' : (shortlistEmailResult.error || 'Failed to send'),
          },
        },
        { new: true, select: '-cvFile.data' }
      );
    }

    console.log(
      `Application ${req.params.id} status updated: ${previousStatus} -> ${status}` +
        (shortlistEmailResult ? ` | Shortlist task email sent: ${shortlistEmailResult.sent}` : '')
    );
    res.status(200).json({
      success: true,
      application,
      shortlistEmailSent: shortlistEmailResult ? Boolean(shortlistEmailResult.sent) : undefined,
      shortlistEmailError: shortlistEmailResult && !shortlistEmailResult.sent ? shortlistEmailResult.error : undefined,
    });
  } catch (error) {
    console.error('Error updating application status:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// Route to bulk-update multiple applications' recruitment status
app.patch('/api/careers/applications/bulk-status', requireAdmin, async (req, res) => {
  try {
    const { ids, status, taskDetails, taskDeadline } = req.body;
    const validStatuses = ['applied', 'shortlisted', 'interview', 'selected', 'rejected'];

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    const existingApps = await Application.find({ _id: { $in: ids } }).select('-cvFile.data');
    if (!req.isSuperAdmin) {
      const hasOutsideTeam = existingApps.some((a) => !applicationMatchesTeam(a, req.memberSubteam));
      if (hasOutsideTeam) {
        return res.status(403).json({ error: 'Forbidden: One or more applications are outside your assigned sub-team' });
      }
    }
    const newlyShortlistedIds = new Set(
      existingApps
        .filter((a) => (a.status || 'applied') !== 'shortlisted' && status === 'shortlisted')
        .map((a) => String(a._id))
    );

    const updateFields = { status };
    if (status === 'shortlisted') {
      if (typeof taskDetails === 'string' && taskDetails.trim()) {
        updateFields.taskDetails = taskDetails.trim();
        updateFields.taskAssigned = true;
        updateFields.taskAssignedAt = new Date();
      }
      if (typeof taskDeadline === 'string') {
        updateFields.taskDeadline = taskDeadline.trim();
      }
    }

    const result = await Application.updateMany(
      { _id: { $in: ids } },
      { $set: updateFields }
    );

    let emailsSent = 0;
    let emailsFailed = 0;

    if (status === 'shortlisted' && newlyShortlistedIds.size > 0) {
      const updatedTargets = await Application.find({
        _id: { $in: Array.from(newlyShortlistedIds) },
      }).select('-cvFile.data');

      for (const app of updatedTargets) {
        const mailRes = await sendShortlistTaskEmail(app);
        await Application.findByIdAndUpdate(app._id, {
          $set: {
            shortlistEmailSent: Boolean(mailRes.sent),
            shortlistEmailSentAt: mailRes.sent ? new Date() : app.shortlistEmailSentAt,
            shortlistEmailError: mailRes.sent ? '' : (mailRes.error || 'Failed to send'),
          },
        });
        if (mailRes.sent) emailsSent += 1;
        else emailsFailed += 1;
      }
    }

    const updatedApplications = await Application.find({ _id: { $in: ids } }).select('-cvFile.data');

    console.log(
      `Bulk status update: ${result.modifiedCount} applications updated to ${status}` +
        (status === 'shortlisted' ? ` | Shortlist task emails: ${emailsSent} sent, ${emailsFailed} failed` : '')
    );
    res.status(200).json({
      success: true,
      modifiedCount: result.modifiedCount,
      emailsSent,
      emailsFailed,
      applications: updatedApplications,
    });
  } catch (error) {
    console.error('Error in bulk status update:', error);
    res.status(500).json({ error: 'Failed to bulk update status' });
  }
});

// Route to update a single application's interview attendance & task tracking
app.patch('/api/careers/applications/:id/tracking', requireAdmin, async (req, res) => {
  try {
    const {
      interviewScheduledAt,
      interviewLocation,
      interviewAttended,
      interviewAttendedAt,
      taskAssigned,
      taskCompleted,
      taskDetails,
      taskDeadline,
    } = req.body;

    const existing = await Application.findById(req.params.id).select('-cvFile.data');
    if (!existing) {
      return res.status(404).json({ error: 'Application not found' });
    }
    if (!req.isSuperAdmin && !applicationMatchesTeam(existing, req.memberSubteam)) {
      return res.status(403).json({ error: 'Forbidden: Application is outside your assigned sub-team' });
    }

    const update = {};

    if (interviewScheduledAt !== undefined) {
      if (interviewScheduledAt === null || interviewScheduledAt === '') {
        update.interviewScheduledAt = null;
      } else {
        const parsed = new Date(interviewScheduledAt);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ error: 'Invalid interviewScheduledAt date' });
        }
        update.interviewScheduledAt = parsed;
      }
    }

    if (typeof interviewLocation === 'string') {
      update.interviewLocation = interviewLocation.trim() || DEFAULT_INTERVIEW_LOCATION;
    }

    if (typeof interviewAttended === 'boolean') {
      update.interviewAttended = interviewAttended;
      if (interviewAttended) {
        if (interviewAttendedAt === undefined) {
          update.interviewAttendedAt = existing.interviewAttendedAt || new Date();
        }
      } else {
        update.interviewAttendedAt = null;
      }
    }

    if (interviewAttendedAt !== undefined) {
      if (interviewAttendedAt === null || interviewAttendedAt === '') {
        update.interviewAttendedAt = null;
      } else {
        const parsed = new Date(interviewAttendedAt);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ error: 'Invalid interviewAttendedAt date' });
        }
        update.interviewAttendedAt = parsed;
      }
    }

    if (typeof taskAssigned === 'boolean') {
      update.taskAssigned = taskAssigned;
      if (taskAssigned) {
        update.taskAssignedAt = existing.taskAssignedAt || new Date();
      } else {
        update.taskAssignedAt = null;
        update.taskCompleted = false;
        update.taskCompletedAt = null;
      }
    }

    if (typeof taskCompleted === 'boolean') {
      const willBeAssigned =
        typeof update.taskAssigned === 'boolean' ? update.taskAssigned : Boolean(existing.taskAssigned);
      if (taskCompleted && !willBeAssigned) {
        update.taskAssigned = true;
        update.taskAssignedAt = existing.taskAssignedAt || new Date();
      }
      update.taskCompleted = taskCompleted;
      update.taskCompletedAt = taskCompleted ? (existing.taskCompletedAt || new Date()) : null;
    }

    if (typeof taskDetails === 'string') {
      update.taskDetails = taskDetails.trim();
    }

    if (typeof taskDeadline === 'string') {
      update.taskDeadline = taskDeadline.trim();
    }

    const application = await Application.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, select: '-cvFile.data' }
    );

    res.status(200).json({ success: true, application });
  } catch (error) {
    console.error('Error updating application tracking:', error);
    res.status(500).json({ error: 'Failed to update interview/task tracking' });
  }
});

// Route to bulk-update interview attendance / task tracking
app.patch('/api/careers/applications/bulk-tracking', requireAdmin, async (req, res) => {
  try {
    const { ids, action } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }
    if (!req.isSuperAdmin) {
      const targets = await Application.find({ _id: { $in: ids } }).select('firstPreference secondPreference').lean();
      if (targets.some((a) => !applicationMatchesTeam(a, req.memberSubteam))) {
        return res.status(403).json({ error: 'Forbidden: One or more applications are outside your assigned sub-team' });
      }
    }

    const now = new Date();
    let update = null;

    switch (action) {
      case 'mark_interview_attended':
        update = { interviewAttended: true, interviewAttendedAt: now };
        break;
      case 'mark_interview_not_attended':
        update = { interviewAttended: false, interviewAttendedAt: null };
        break;
      case 'assign_task':
        update = { interviewAttended: true, taskAssigned: true, taskAssignedAt: now };
        break;
      case 'unassign_task':
        update = { taskAssigned: false, taskAssignedAt: null, taskCompleted: false, taskCompletedAt: null };
        break;
      case 'complete_task':
        update = { interviewAttended: true, taskAssigned: true, taskCompleted: true, taskCompletedAt: now };
        break;
      case 'incomplete_task':
        update = { taskCompleted: false, taskCompletedAt: null };
        break;
      default:
        return res.status(400).json({ error: 'Invalid bulk tracking action' });
    }

    const result = await Application.updateMany({ _id: { $in: ids } }, { $set: update });
    const updatedApplications = await Application.find({ _id: { $in: ids } }).select('-cvFile.data');

    res.status(200).json({
      success: true,
      modifiedCount: result.modifiedCount,
      applications: updatedApplications,
    });
  } catch (error) {
    console.error('Error in bulk tracking update:', error);
    res.status(500).json({ error: 'Failed to bulk update tracking' });
  }
});

// Route to manually send / resend interview invitation, 1-day reminder, or shortlist task email
app.post('/api/careers/applications/:id/send-email', requireAdmin, async (req, res) => {
  try {
    const { type } = req.body || {};
    if (type !== 'invite' && type !== 'reminder' && type !== 'shortlist') {
      return res.status(400).json({ error: 'type must be "invite", "reminder", or "shortlist"' });
    }

    const application = await Application.findById(req.params.id).select('-cvFile.data');
    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }
    if (!req.isSuperAdmin && !applicationMatchesTeam(application, req.memberSubteam)) {
      return res.status(403).json({ error: 'Forbidden: Application is outside your assigned sub-team' });
    }

    // Ensure a scheduled interview date exists for older applications
    if (!application.interviewScheduledAt) {
      application.interviewScheduledAt = calculateNextInterviewDate(application.createdAt || new Date());
    }
    if (!application.interviewLocation) {
      application.interviewLocation = DEFAULT_INTERVIEW_LOCATION;
    }

    const result =
      type === 'invite'
        ? await sendInterviewInviteEmail(application)
        : type === 'reminder'
          ? await sendInterviewReminderEmail(application)
          : await sendShortlistTaskEmail(application);

    const updateFields = {
      interviewScheduledAt: application.interviewScheduledAt,
      interviewLocation: application.interviewLocation,
    };

    if (type === 'invite') {
      updateFields.interviewInviteSent = Boolean(result.sent);
      updateFields.interviewInviteSentAt = result.sent ? new Date() : application.interviewInviteSentAt;
      updateFields.interviewInviteError = result.sent ? '' : (result.error || 'Failed to send invite');
    } else if (type === 'reminder') {
      updateFields.interviewReminderSent = Boolean(result.sent);
      updateFields.interviewReminderSentAt = result.sent ? new Date() : application.interviewReminderSentAt;
      updateFields.interviewReminderError = result.sent ? '' : (result.error || 'Failed to send reminder');
    } else {
      updateFields.shortlistEmailSent = Boolean(result.sent);
      updateFields.shortlistEmailSentAt = result.sent ? new Date() : application.shortlistEmailSentAt;
      updateFields.shortlistEmailError = result.sent ? '' : (result.error || 'Failed to send shortlist task email');
    }

    const updated = await Application.findByIdAndUpdate(
      req.params.id,
      { $set: updateFields },
      { new: true, select: '-cvFile.data' }
    );

    if (!result.sent) {
      return res.status(502).json({
        success: false,
        error: result.error || 'Failed to send email',
        application: updated,
      });
    }

    res.status(200).json({
      success: true,
      recipients: result.recipients,
      application: updated,
    });
  } catch (error) {
    console.error('Error sending recruitment email:', error);
    res.status(500).json({ error: 'Failed to send recruitment email' });
  }
});

// Route to trigger due 1-day-before interview reminders (Admin or CRON_SECRET)
app.post('/api/careers/reminders/run', async (req, res) => {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  const providedSecret = String(req.headers['x-cron-secret'] || req.query.secret || '').trim();
  const isCronAuthorized = Boolean(cronSecret && providedSecret && cronSecret === providedSecret);

  const runHandler = async () => {
    try {
      if (mongoose.connection.readyState !== 1) {
        return res.status(503).json({ error: 'Database not connected' });
      }
      const summary = await processDueInterviewReminders(Application);
      const weeklySummary = await processDueWeeklyMeetingReminder(
        WeeklyMeetingConfig,
        getWeeklyMeetingRecipients
      );
      res.status(200).json({ success: true, ...summary, weeklyMeetingReminder: weeklySummary });
    } catch (error) {
      console.error('Error running interview reminders:', error);
      res.status(500).json({ error: 'Failed to process interview reminders' });
    }
  };

  if (isCronAuthorized) {
    return void runHandler();
  }
  return void requireAdmin(req, res, () => void runHandler());
});

// ============================================================================
// MARKDOWN (.md) BLOG & GITHUB AUTO-COMMIT ROUTES (Zero-MongoDB Architecture)
// ============================================================================

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SRC_BLOGS_DIR = path.join(PROJECT_ROOT, 'src/content/blogs');
const PUBLIC_BLOGS_DIR = path.join(PROJECT_ROOT, 'public/blogs/posts');
const PUBLIC_IMAGES_DIR = path.join(PROJECT_ROOT, 'public/blogs/images');

// Ensure blog directories exist on startup
for (const dir of [SRC_BLOGS_DIR, PUBLIC_BLOGS_DIR, PUBLIC_IMAGES_DIR]) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

function sanitizeSlug(slug) {
  return String(slug || '')
    .toLowerCase()
    .trim()
    .replace(/\.md$/i, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function runGitCommand(args) {
  const enhancedPath = `/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${process.env.PATH || ''}`;
  const { stdout, stderr } = await execFileAsync('git', args, {
    cwd: PROJECT_ROOT,
    env: { ...process.env, PATH: enhancedPath }
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

async function rebuildBlogManifest() {
  try {
    const files = await fs.readdir(SRC_BLOGS_DIR);
    const mdFiles = files.filter(f => f.endsWith('.md')).sort();
    const posts = await Promise.all(
      mdFiles.map(async (filename) => {
        const filePath = path.join(SRC_BLOGS_DIR, filename);
        const rawMarkdown = await fs.readFile(filePath, 'utf-8');
        return {
          filename,
          slug: filename.replace(/\.md$/i, ''),
          rawMarkdown
        };
      })
    );
    const manifestPath = path.join(PROJECT_ROOT, 'public/blogs/manifest.json');
    await fs.writeFile(
      manifestPath,
      JSON.stringify({ updatedAt: new Date().toISOString(), posts }, null, 2),
      'utf-8'
    );
  } catch (err) {
    console.warn('Failed to rebuild blog manifest:', err.message);
  }
}

async function commitAndOptionallyPush({ commitMessage, autoPush = false, remote = 'origin', branch }) {
  const gitResult = {
    committed: false,
    pushed: false,
    branch: '',
    commitHash: '',
    message: '',
    error: null
  };

  try {
    const branchRes = await runGitCommand(['rev-parse', '--abbrev-ref', 'HEAD']);
    gitResult.branch = branch || branchRes.stdout || 'main';

    // Stage blog markdown files and blog images
    await runGitCommand(['add', 'src/content/blogs', 'public/blogs']);

    const statusRes = await runGitCommand(['status', '--porcelain', 'src/content/blogs', 'public/blogs']);
    if (!statusRes.stdout) {
      gitResult.message = 'No file changes to commit (working tree clean).';
      return gitResult;
    }

    const msg = commitMessage || `chore(blog): update blog posts via Admin Panel`;
    await runGitCommand(['commit', '-m', msg]);
    gitResult.committed = true;

    const hashRes = await runGitCommand(['rev-parse', '--short', 'HEAD']);
    gitResult.commitHash = hashRes.stdout;
    gitResult.message = `Committed (${gitResult.commitHash}) on branch ${gitResult.branch}`;

    if (autoPush) {
      try {
        await runGitCommand(['push', '-u', remote, gitResult.branch]);
        gitResult.pushed = true;
        gitResult.message = `Committed (${gitResult.commitHash}) & pushed to ${remote}/${gitResult.branch}`;
      } catch (pushErr) {
        gitResult.error = `Committed locally (${gitResult.commitHash}), push note: ${pushErr.message}`;
      }
    }
  } catch (err) {
    gitResult.error = err.message;
  }

  return gitResult;
}

// 1. GET all .md blog files directly from filesystem
app.get('/api/blogs', async (req, res) => {
  try {
    const files = await fs.readdir(SRC_BLOGS_DIR);
    const mdFiles = files.filter(f => f.endsWith('.md'));
    const posts = await Promise.all(
      mdFiles.map(async (filename) => {
        const filePath = path.join(SRC_BLOGS_DIR, filename);
        const rawMarkdown = await fs.readFile(filePath, 'utf-8');
        const stats = await fs.stat(filePath);
        return {
          filename,
          slug: filename.replace(/\.md$/i, ''),
          rawMarkdown,
          updatedAt: stats.mtime.toISOString()
        };
      })
    );
    res.status(200).json({ success: true, posts });
  } catch (error) {
    console.error('Error reading .md blogs:', error);
    res.status(500).json({ error: 'Failed to read markdown blog files' });
  }
});

// 2. CREATE / UPLOAD / UPDATE a .md blog file and optionally commit & push to GitHub
app.post('/api/blogs', requireAdmin, async (req, res) => {
  try {
    const {
      slug,
      oldSlug,
      rawMarkdown,
      autoCommit = true,
      autoPush = false,
      commitMessage,
      remote = 'origin'
    } = req.body;

    const cleanSlug = sanitizeSlug(slug);
    if (!cleanSlug || !rawMarkdown) {
      return res.status(400).json({ error: 'Valid slug and rawMarkdown content are required' });
    }

    // If renaming slug during edit, remove old .md file first
    if (oldSlug && sanitizeSlug(oldSlug) && sanitizeSlug(oldSlug) !== cleanSlug) {
      const cleanOld = sanitizeSlug(oldSlug);
      const oldSrcPath = path.join(SRC_BLOGS_DIR, `${cleanOld}.md`);
      const oldPubPath = path.join(PUBLIC_BLOGS_DIR, `${cleanOld}.md`);
      await fs.rm(oldSrcPath, { force: true });
      await fs.rm(oldPubPath, { force: true });
    }

    // Write .md file to both src/content/blogs and public/blogs/posts
    const srcFilePath = path.join(SRC_BLOGS_DIR, `${cleanSlug}.md`);
    const pubFilePath = path.join(PUBLIC_BLOGS_DIR, `${cleanSlug}.md`);
    await fs.writeFile(srcFilePath, rawMarkdown, 'utf-8');
    await fs.writeFile(pubFilePath, rawMarkdown, 'utf-8');
    await rebuildBlogManifest();

    let gitStatus = null;
    if (autoCommit) {
      gitStatus = await commitAndOptionallyPush({
        commitMessage: commitMessage || `feat(blog): save ${cleanSlug}.md via Admin Panel`,
        autoPush,
        remote
      });
    }

    res.status(200).json({
      success: true,
      slug: cleanSlug,
      filename: `${cleanSlug}.md`,
      git: gitStatus
    });
  } catch (error) {
    console.error('Error saving .md blog:', error);
    res.status(500).json({ error: 'Failed to save markdown blog file' });
  }
});

// 3. DELETE a .md blog file and optionally commit & push to GitHub
app.delete('/api/blogs/:slug', requireAdmin, async (req, res) => {
  try {
    const cleanSlug = sanitizeSlug(req.params.slug);
    if (!cleanSlug) {
      return res.status(400).json({ error: 'Invalid blog slug' });
    }

    const { autoCommit = true, autoPush = false, commitMessage, remote = 'origin' } = req.body || {};

    const srcFilePath = path.join(SRC_BLOGS_DIR, `${cleanSlug}.md`);
    const pubFilePath = path.join(PUBLIC_BLOGS_DIR, `${cleanSlug}.md`);
    await fs.rm(srcFilePath, { force: true });
    await fs.rm(pubFilePath, { force: true });
    await rebuildBlogManifest();

    let gitStatus = null;
    if (autoCommit) {
      gitStatus = await commitAndOptionallyPush({
        commitMessage: commitMessage || `chore(blog): delete ${cleanSlug}.md via Admin Panel`,
        autoPush,
        remote
      });
    }

    res.status(200).json({
      success: true,
      slug: cleanSlug,
      git: gitStatus
    });
  } catch (error) {
    console.error('Error deleting .md blog:', error);
    res.status(500).json({ error: 'Failed to delete markdown blog file' });
  }
});

// 4. LIST stored blog images in public/blogs/images/
app.get('/api/blogs/images', async (req, res) => {
  try {
    const files = await fs.readdir(PUBLIC_IMAGES_DIR);
    const imageFiles = files.filter(f => /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(f));
    const images = imageFiles.map(filename => ({
      filename,
      url: `/blogs/images/${filename}`
    }));
    res.status(200).json({ success: true, images });
  } catch (error) {
    res.status(500).json({ error: 'Failed to list blog images' });
  }
});

// 5. UPLOAD IMAGE for blog post (saved to public/blogs/images/)
app.post('/api/blogs/upload-image', requireAdmin, blogUpload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const ext = path.extname(req.file.originalname || '.jpg').toLowerCase() || '.jpg';
    const baseName = path
      .basename(req.file.originalname || 'image', ext)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'blog-img';

    const filename = `${Date.now()}-${baseName}${ext}`;
    const targetPath = path.join(PUBLIC_IMAGES_DIR, filename);

    await fs.writeFile(targetPath, req.file.buffer);

    const autoCommit = req.body?.autoCommit === 'true' || req.body?.autoCommit === true;
    const autoPush = req.body?.autoPush === 'true' || req.body?.autoPush === true;
    let gitStatus = null;

    if (autoCommit) {
      gitStatus = await commitAndOptionallyPush({
        commitMessage: `feat(blog): upload image ${filename}`,
        autoPush
      });
    }

    res.status(200).json({
      success: true,
      filename,
      url: `/blogs/images/${filename}`,
      git: gitStatus
    });
  } catch (error) {
    console.error('Error uploading blog image:', error);
    res.status(500).json({ error: 'Failed to upload blog image' });
  }
});

// 5. GET Git status (branch, latest commit, pending blog changes, remotes)
app.get('/api/blogs/git-status', requireAdmin, async (req, res) => {
  try {
    const branchRes = await runGitCommand(['rev-parse', '--abbrev-ref', 'HEAD']);
    const logRes = await runGitCommand(['log', '-1', '--pretty=format:%h|%s|%cr|%an']);
    const statusRes = await runGitCommand(['status', '--porcelain', 'src/content/blogs', 'public/blogs']);
    const remoteRes = await runGitCommand(['remote', '-v']);

    const [hash, subject, relativeDate, author] = (logRes.stdout || '').split('|');
    const pendingFiles = statusRes.stdout
      ? statusRes.stdout.split('\n').map(l => l.trim()).filter(Boolean)
      : [];

    res.status(200).json({
      success: true,
      branch: branchRes.stdout,
      lastCommit: { hash, subject, relativeDate, author },
      pendingFiles,
      isClean: pendingFiles.length === 0,
      remotes: remoteRes.stdout.split('\n').filter(Boolean)
    });
  } catch (error) {
    res.status(200).json({
      success: false,
      error: error.message
    });
  }
});

// 6. POST Git Commit & Push directly from Admin Panel without terminal
app.post('/api/blogs/git-sync', requireAdmin, async (req, res) => {
  try {
    const { commitMessage, push = true, remote = 'origin', branch } = req.body || {};
    const gitResult = await commitAndOptionallyPush({
      commitMessage: commitMessage || 'chore(blog): sync blog markdown files & assets from Admin Panel',
      autoPush: push,
      remote,
      branch
    });

    // If there were no new changes to commit, but user explicitly requested push, push existing commits
    if (!gitResult.committed && push) {
      try {
        const targetBranch = branch || gitResult.branch || 'main';
        await runGitCommand(['push', '-u', remote, targetBranch]);
        gitResult.pushed = true;
        gitResult.message = `Pushed branch ${targetBranch} to ${remote}/${targetBranch}`;
      } catch (pushErr) {
        gitResult.error = `Push note: ${pushErr.message}`;
      }
    }

    res.status(200).json({ success: true, git: gitResult });
  } catch (error) {
    console.error('Error syncing with Git:', error);
    res.status(500).json({ error: error.message || 'Failed to sync with Git' });
  }
});

// ==========================================
// PORTAL MEMBER ROLES & PERMISSIONS API
// ==========================================

// Get current authenticated user's effective role and permissions
app.get('/api/portal/me', requireAuth, async (req, res) => {
  try {
    const member = await ensureAndResolveMember(req.user);
    if (!member) {
      return res.status(403).json({
        error: `Access denied for ${req.userEmail}. Only approved BRACU Diganta members can access the portal.`,
      });
    }
    const email = normalizeEmail(member.email || req.userEmail);
    const role = resolveAuthorizedRole(email, member.role);
    if (role === 'alumni') {
      return res.status(403).json({
        error: 'Alumni accounts do not have internal portal access.',
      });
    }
    const canAdmin = isAllowedAdminEmail(email) && isAdminRole(role);
    const canSuperAdmin = isAllowedSuperAdminEmail(email) && role === 'super_admin';
    const subteam = await resolveMemberSubteam(email, member);

    // Provide team member emails for Routine & Free Time "Own + view Team" scoping
    let teamMemberEmails = [email];
    if (canSuperAdmin) {
      teamMemberEmails = []; // empty means Full access (no filter)
    } else if ((role === 'team_lead' || role === 'sub_team_lead') && subteam) {
      const teamEmails = await getMemberEmailsByAudience('team', subteam);
      teamMemberEmails = Array.from(new Set([email, ...teamEmails]));
    }

    res.status(200).json({
      success: true,
      email,
      name: member.name || req.user.name || '',
      photoUrl: member.photoUrl || req.user.picture || '',
      role,
      subteam,
      isAdmin: canAdmin,
      isSuperAdmin: canSuperAdmin,
      teamMemberEmails,
    });
  } catch (error) {
    console.error('Error resolving portal member:', error);
    res.status(500).json({ error: 'Failed to resolve portal role' });
  }
});

// List all member role assignments (Super Admin only)
app.get('/api/portal/members', requireSuperAdmin, async (req, res) => {
  try {
    const members = await listAllMembersWithRoles();
    res.status(200).json({ success: true, members });
  } catch (error) {
    console.error('Error listing member roles:', error);
    res.status(500).json({ error: 'Failed to load member roles' });
  }
});

// Assign or update a member's role (Super Admin only)
app.put('/api/portal/members/role', requireSuperAdmin, async (req, res) => {
  try {
    const rawEmail = req.body?.email;
    const role = req.body?.role;
    const name = req.body?.name;
    const subteam = req.body?.subteam;
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'A valid member email is required' });
    }
    if (!PORTAL_ROLES.includes(role)) {
      return res.status(400).json({ error: `Invalid role. Must be one of: ${PORTAL_ROLES.join(', ')}` });
    }
    if (role === 'super_admin' && !isAllowedSuperAdminEmail(email)) {
      return res.status(403).json({ error: 'Only allowlisted Super Admin emails can be assigned Super Admin access' });
    }
    if (role === 'team_lead' && !isAllowedAdminEmail(email)) {
      return res.status(403).json({ error: 'Only allowlisted admin emails can be assigned Team Lead access' });
    }

    const actorEmail = (req.user.email || '').trim().toLowerCase();
    if (email === actorEmail && role !== 'super_admin') {
      return res.status(400).json({ error: 'You cannot demote your own Super Admin access' });
    }

    // Rule: There must always be at least one Super Admin
    const allCurrent = await listAllMembersWithRoles();
    const currentSuperAdmins = allCurrent.filter((m) => m.role === 'super_admin');
    const targetIsSuperAdmin = currentSuperAdmins.some((m) => normalizeEmail(m.email) === email);
    if (targetIsSuperAdmin && role !== 'super_admin' && currentSuperAdmins.length <= 1) {
      return res.status(400).json({ error: 'There must always be at least one Super Admin.' });
    }

    let updated;
    if (mongoose.connection.readyState === 1) {
      const updateDoc = {
        role,
        updatedBy: actorEmail,
        updatedAt: new Date(),
      };
      if (typeof name === 'string' && name.trim()) {
        updateDoc.name = name.trim();
      }
      if (typeof subteam === 'string') {
        updateDoc.subteam = subteam.trim();
      }
      updated = await MemberRole.findOneAndUpdate(
        { email },
        { $set: updateDoc, $setOnInsert: { email } },
        { upsert: true, new: true }
      ).lean();
    } else {
      const local = await readLocalRolesMap();
      const idx = local.findIndex((m) => m.email === email);
      const nextEntry = {
        email,
        name: typeof name === 'string' && name.trim() ? name.trim() : (local[idx]?.name || ''),
        subteam: typeof subteam === 'string' ? subteam.trim() : (local[idx]?.subteam || ''),
        photoUrl: local[idx]?.photoUrl || '',
        role,
        updatedBy: actorEmail,
        updatedAt: new Date().toISOString(),
      };
      if (idx >= 0) local[idx] = nextEntry;
      else local.push(nextEntry);
      await writeLocalRolesMap(local);
      updated = nextEntry;
    }

    res.status(200).json({ success: true, member: updated });
  } catch (error) {
    console.error('Error updating member role:', error);
    res.status(500).json({ error: 'Failed to update member role' });
  }
});

// Remove a member role record (Super Admin only)
app.delete('/api/portal/members/:email', requireSuperAdmin, async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email || '').trim().toLowerCase();
    const actorEmail = (req.user.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Member email is required' });
    if (email === actorEmail) {
      return res.status(400).json({ error: 'You cannot remove yourself' });
    }

    // Rule: There must always be at least one Super Admin
    const allCurrent = await listAllMembersWithRoles();
    const currentSuperAdmins = allCurrent.filter((m) => m.role === 'super_admin');
    if (
      currentSuperAdmins.some((m) => normalizeEmail(m.email) === email) &&
      currentSuperAdmins.length <= 1
    ) {
      return res.status(400).json({ error: 'There must always be at least one Super Admin.' });
    }

    if (mongoose.connection.readyState === 1) {
      await MemberRole.deleteOne({ email });
    } else {
      const local = await readLocalRolesMap();
      await writeLocalRolesMap(local.filter((m) => m.email !== email));
    }
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error removing member role:', error);
    res.status(500).json({ error: 'Failed to remove member role' });
  }
});

// ==========================================
// PORTAL ANNOUNCEMENTS & WEEKLY MEETING API
// ==========================================

app.get('/api/portal/announcements', requireAuth, async (req, res) => {
  try {
    const canModerate = isAnnouncementModeratorRole(req.memberRole);
    const canEditMeetingSchedule = req.isSuperAdmin || req.memberRole === 'team_lead';
    const canSendMeetingReminder = canModerate;
    const allMembers = await listAllMembersWithRoles();

    const scopedMembers = req.isSuperAdmin
      ? allMembers
      : allMembers.filter(
          (m) => m.role !== 'alumni' && req.memberSubteam && teamsMatch(m.subteam, req.memberSubteam)
        );

    const memberDirectory = canModerate
      ? scopedMembers.map((m) => ({
          email: normalizeEmail(m.email),
          name: m.name || '',
          role: m.role,
          subteam: m.subteam || '',
        }))
      : [];

    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({
        success: true,
        announcements: [],
        weeklyMeeting: null,
        nextMeetingAt: null,
        memberCount: scopedMembers.length,
        members: memberDirectory,
        canModerate,
        canEditMeetingSchedule,
        canSendMeetingReminder,
        isSuperAdmin: req.isSuperAdmin,
        memberSubteam: req.memberSubteam || '',
        mailerConfigured: isMailerConfigured(),
      });
    }

    const meetingSubteam = req.isSuperAdmin ? '' : req.memberSubteam || '';
    const [rawAnnouncements, weeklyMeeting] = await Promise.all([
      Announcement.find({}).sort({ pinned: -1, createdAt: -1 }).lean(),
      meetingSubteam
        ? getOrCreateWeeklyMeetingConfig(meetingSubteam)
        : getOrCreateWeeklyMeetingConfig(''),
    ]);

    const announcements = req.isSuperAdmin
      ? rawAnnouncements
      : rawAnnouncements.filter((a) => {
          if (a.audience === 'alumni') return false;
          if (!a.subteam) return true;
          return req.memberSubteam && teamsMatch(a.subteam, req.memberSubteam);
        });

    const nextOccurrence = weeklyMeeting ? getNextWeeklyMeetingOccurrence(weeklyMeeting) : null;

    res.status(200).json({
      success: true,
      announcements,
      weeklyMeeting: weeklyMeeting ? weeklyMeeting.toObject() : null,
      nextMeetingAt: nextOccurrence ? nextOccurrence.meetingDate.toISOString() : null,
      memberCount: scopedMembers.length,
      members: memberDirectory,
      canModerate,
      canEditMeetingSchedule,
      canSendMeetingReminder,
      isSuperAdmin: req.isSuperAdmin,
      memberSubteam: req.memberSubteam || '',
      mailerConfigured: isMailerConfigured(),
    });
  } catch (error) {
    console.error('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to load announcements' });
  }
});

app.post('/api/portal/announcements', requireAnnouncementModerator, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }

    if (!req.isSuperAdmin && !req.memberSubteam) {
      return res.status(403).json({
        error: 'Your account must be assigned a sub-team by a Super Admin before posting team announcements.',
      });
    }

    const {
      title,
      content,
      category = 'announcement',
      pinned = false,
      audience = 'all',
      subteam = '',
      sendEmail = true,
      recipients: customRecipients,
    } = req.body || {};

    if (!title || !String(title).trim() || !content || !String(content).trim()) {
      return res.status(400).json({ error: 'Title and content are required' });
    }

    const validCategories = ['announcement', 'update', 'meeting', 'urgent'];
    const cleanCategory = validCategories.includes(category) ? category : 'announcement';
    const cleanSubteam = req.isSuperAdmin ? String(subteam || '').trim() : req.memberSubteam;
    const cleanAudience = req.isSuperAdmin
      ? VALID_AUDIENCES.includes(audience)
        ? audience
        : 'all'
      : 'team';

    let announcement = await Announcement.create({
      title: String(title).trim(),
      content: String(content).trim(),
      category: cleanCategory,
      pinned: Boolean(pinned),
      audience: cleanAudience,
      subteam: cleanSubteam,
      authorName: req.user?.name || req.userEmail,
      authorEmail: req.userEmail,
      authorRole: req.memberRole,
    });

    let mailResult = null;
    if (sendEmail !== false) {
      const allowedTeamEmails = req.isSuperAdmin
        ? null
        : new Set(await getMemberEmailsByAudience('team', req.memberSubteam));
      let recipients = Array.isArray(customRecipients)
        ? sanitizeEmailList(customRecipients)
        : await getMemberEmailsByAudience(cleanAudience, cleanSubteam);
      if (allowedTeamEmails) {
        recipients = recipients.filter((e) => allowedTeamEmails.has(e));
      }
      mailResult = await sendAnnouncementEmail({ announcement, recipients, isUpdate: false });
      announcement = await Announcement.findByIdAndUpdate(
        announcement._id,
        {
          $set: {
            emailSent: Boolean(mailResult.sent),
            emailSentCount: mailResult.count || 0,
            emailRecipients: mailResult.sent ? recipients : [],
            emailSentAt: mailResult.sent ? new Date() : null,
            emailError: mailResult.sent ? '' : (mailResult.error || ''),
          },
        },
        { new: true }
      );
    }

    res.status(201).json({
      success: true,
      announcement,
      emailSent: mailResult ? Boolean(mailResult.sent) : false,
      emailSentCount: mailResult ? mailResult.count : 0,
      emailError: mailResult && !mailResult.sent ? mailResult.error : undefined,
    });
  } catch (error) {
    console.error('Error creating announcement:', error);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

app.patch('/api/portal/announcements/:id', requireAnnouncementModerator, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }

    const existing = await Announcement.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    if (!req.isSuperAdmin && !teamsMatch(existing.subteam, req.memberSubteam)) {
      return res.status(403).json({ error: 'Forbidden: You can only edit announcements for your own team' });
    }

    const {
      title,
      content,
      category,
      pinned,
      audience,
      sendEmail = false,
      recipients: customRecipients,
    } = req.body || {};
    const validCategories = ['announcement', 'update', 'meeting', 'urgent'];

    const updateFields = {};
    if (typeof title === 'string' && title.trim()) updateFields.title = title.trim();
    if (typeof content === 'string' && content.trim()) updateFields.content = content.trim();
    if (validCategories.includes(category)) updateFields.category = category;
    if (typeof pinned === 'boolean') updateFields.pinned = pinned;
    if (req.isSuperAdmin && VALID_AUDIENCES.includes(audience)) updateFields.audience = audience;

    let announcement = await Announcement.findByIdAndUpdate(
      req.params.id,
      { $set: updateFields },
      { new: true }
    );

    let mailResult = null;
    if (sendEmail) {
      const allowedTeamEmails = req.isSuperAdmin
        ? null
        : new Set(await getMemberEmailsByAudience('team', req.memberSubteam));
      let recipients = Array.isArray(customRecipients)
        ? sanitizeEmailList(customRecipients)
        : await getMemberEmailsByAudience(announcement.audience || 'all', announcement.subteam || '');
      if (allowedTeamEmails) {
        recipients = recipients.filter((e) => allowedTeamEmails.has(e));
      }
      mailResult = await sendAnnouncementEmail({ announcement, recipients, isUpdate: true });
      announcement = await Announcement.findByIdAndUpdate(
        announcement._id,
        {
          $set: {
            emailSent: Boolean(mailResult.sent) || announcement.emailSent,
            emailSentCount: mailResult.sent ? mailResult.count : announcement.emailSentCount,
            emailRecipients: mailResult.sent ? recipients : announcement.emailRecipients,
            emailSentAt: mailResult.sent ? new Date() : announcement.emailSentAt,
            emailError: mailResult.sent ? '' : (mailResult.error || ''),
          },
        },
        { new: true }
      );
    }

    res.status(200).json({
      success: true,
      announcement,
      emailSent: mailResult ? Boolean(mailResult.sent) : undefined,
      emailSentCount: mailResult ? mailResult.count : undefined,
      emailError: mailResult && !mailResult.sent ? mailResult.error : undefined,
    });
  } catch (error) {
    console.error('Error updating announcement:', error);
    res.status(500).json({ error: 'Failed to update announcement' });
  }
});

app.delete('/api/portal/announcements/:id', requireAnnouncementModerator, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    const existing = await Announcement.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Announcement not found' });
    }
    if (!req.isSuperAdmin && !teamsMatch(existing.subteam, req.memberSubteam)) {
      return res.status(403).json({ error: 'Forbidden: You can only delete announcements for your own team' });
    }
    await Announcement.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error deleting announcement:', error);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
});

// Meeting reminder settings: Team Lead (Edit Team) and Super Admin (Full); Sub Team Lead cannot edit
app.put('/api/portal/weekly-meeting', requireAdmin, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    if (!req.isSuperAdmin && !req.memberSubteam) {
      return res.status(403).json({
        error: 'Your account must be assigned a sub-team before editing team meeting settings.',
      });
    }

    const {
      enabled,
      title,
      dayOfWeek,
      timeHHMM,
      location,
      meetingLink,
      agenda,
      reminderHoursBefore,
      audience,
      extraEmails,
      excludedEmails,
    } = req.body || {};

    const targetSubteam = req.isSuperAdmin ? '' : req.memberSubteam;
    const targetKey = targetSubteam ? `team:${normalizeTeam(targetSubteam)}` : 'weekly_meeting';

    const update = { updatedBy: req.userEmail, subteam: targetSubteam };
    if (typeof enabled === 'boolean') update.enabled = enabled;
    if (typeof title === 'string' && title.trim()) update.title = title.trim();
    if (Number.isInteger(Number(dayOfWeek)) && Number(dayOfWeek) >= 0 && Number(dayOfWeek) <= 6) {
      update.dayOfWeek = Number(dayOfWeek);
    }
    if (typeof timeHHMM === 'string' && /^\d{2}:\d{2}$/.test(timeHHMM.trim())) {
      update.timeHHMM = timeHHMM.trim();
    }
    if (typeof location === 'string') update.location = location.trim() || DEFAULT_INTERVIEW_LOCATION;
    if (typeof meetingLink === 'string') update.meetingLink = meetingLink.trim();
    if (typeof agenda === 'string') update.agenda = agenda.trim();
    if (Number.isFinite(Number(reminderHoursBefore))) {
      const hrs = Math.max(1, Math.min(168, Math.round(Number(reminderHoursBefore))));
      update.reminderHoursBefore = hrs;
    }
    if (req.isSuperAdmin && VALID_AUDIENCES.includes(audience)) {
      update.audience = audience;
    } else if (!req.isSuperAdmin) {
      update.audience = 'team';
    }
    if (Array.isArray(extraEmails)) {
      update.extraEmails = req.isSuperAdmin ? sanitizeEmailList(extraEmails) : [];
    }
    if (Array.isArray(excludedEmails)) update.excludedEmails = sanitizeEmailList(excludedEmails);

    const config = await WeeklyMeetingConfig.findOneAndUpdate(
      { key: targetKey },
      { $set: update, $setOnInsert: { key: targetKey } },
      { upsert: true, new: true }
    );

    const nextOccurrence = getNextWeeklyMeetingOccurrence(config);
    res.status(200).json({
      success: true,
      weeklyMeeting: config.toObject(),
      nextMeetingAt: nextOccurrence.meetingDate.toISOString(),
    });
  } catch (error) {
    console.error('Error saving weekly meeting config:', error);
    res.status(500).json({ error: 'Failed to save weekly meeting settings' });
  }
});

// Send meeting reminder now: Sub Team Lead (Send to Team), Team Lead (Team), Super Admin (Full)
app.post('/api/portal/weekly-meeting/send-now', requireAnnouncementModerator, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    if (!req.isSuperAdmin && !req.memberSubteam) {
      return res.status(403).json({
        error: 'Your account must be assigned a sub-team before sending team meeting reminders.',
      });
    }
    const targetSubteam = req.isSuperAdmin ? '' : req.memberSubteam;
    const config = await getOrCreateWeeklyMeetingConfig(targetSubteam);
    const { meetingDate, occurrenceKey } = getNextWeeklyMeetingOccurrence(config);
    const recipients = await getWeeklyMeetingRecipients(config);
    const result = await sendWeeklyMeetingReminderEmail({ config, meetingDate, recipients });

    const updated = await WeeklyMeetingConfig.findByIdAndUpdate(
      config._id,
      {
        $set: {
          lastReminderForOccurrence: result.sent ? occurrenceKey : config.lastReminderForOccurrence,
          lastReminderSentAt: result.sent ? new Date() : config.lastReminderSentAt,
          lastReminderCount: result.sent ? result.count : config.lastReminderCount,
          lastReminderError: result.sent ? '' : (result.error || 'Failed to send reminder'),
        },
      },
      { new: true }
    );

    if (!result.sent) {
      return res.status(502).json({
        success: false,
        error: result.error || 'Failed to send weekly meeting reminder',
        weeklyMeeting: updated.toObject(),
      });
    }

    res.status(200).json({
      success: true,
      sentCount: result.count,
      weeklyMeeting: updated.toObject(),
      nextMeetingAt: meetingDate.toISOString(),
    });
  } catch (error) {
    console.error('Error sending weekly meeting reminder now:', error);
    res.status(500).json({ error: 'Failed to send weekly meeting reminder' });
  }
});

// ==========================================
// PORTAL TEAM TASKS API
// ==========================================

app.get('/api/portal/tasks', requireAuth, async (req, res) => {
  try {
    const canManage = isAnnouncementModeratorRole(req.memberRole);
    const allMembers = await listAllMembersWithRoles();
    const scopedMembers = req.isSuperAdmin
      ? allMembers
      : allMembers.filter(
          (m) => m.role !== 'alumni' && req.memberSubteam && teamsMatch(m.subteam, req.memberSubteam)
        );
    const memberDirectory = canManage
      ? scopedMembers.map((m) => ({
          email: normalizeEmail(m.email),
          name: m.name || '',
          role: m.role,
          subteam: m.subteam || '',
        }))
      : [];

    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({
        success: true,
        tasks: [],
        members: memberDirectory,
        canManage,
        isSuperAdmin: req.isSuperAdmin,
        memberSubteam: req.memberSubteam || '',
        currentUserEmail: req.userEmail,
        mailerConfigured: isMailerConfigured(),
      });
    }

    const allTasks = await TeamTask.find({}).sort({ createdAt: -1 }).lean();
    const tasks = req.isSuperAdmin
      ? allTasks
      : canManage
        ? allTasks.filter((t) => {
            const assignedToMe = (t.assignedTo || []).some(
              (a) => normalizeEmail(a.email) === req.userEmail
            );
            const inMyTeam = req.memberSubteam && teamsMatch(t.subteam, req.memberSubteam);
            return assignedToMe || inMyTeam;
          })
        : allTasks.filter((t) =>
            (t.assignedTo || []).some((a) => normalizeEmail(a.email) === req.userEmail)
          );

    res.status(200).json({
      success: true,
      tasks,
      members: memberDirectory,
      canManage,
      isSuperAdmin: req.isSuperAdmin,
      memberSubteam: req.memberSubteam || '',
      currentUserEmail: req.userEmail,
      mailerConfigured: isMailerConfigured(),
    });
  } catch (error) {
    console.error('Error fetching portal tasks:', error);
    res.status(500).json({ error: 'Failed to load tasks' });
  }
});

app.post('/api/portal/tasks', requireAnnouncementModerator, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }

    if (!req.isSuperAdmin && !req.memberSubteam) {
      return res.status(403).json({
        error: 'Your account must be assigned a sub-team before creating team tasks.',
      });
    }

    const {
      title,
      description = '',
      assignedTo = [],
      subteam = '',
      priority = 'medium',
      deadline = '',
      sendEmail = true,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Task title is required' });
    }

    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const cleanPriority = validPriorities.includes(priority) ? priority : 'medium';
    const cleanSubteam = req.isSuperAdmin ? String(subteam || '').trim() : req.memberSubteam;

    const allMembers = await listAllMembersWithRoles();
    const nameByEmail = new Map(allMembers.map((m) => [normalizeEmail(m.email), m.name || '']));
    const allowedTeamEmails = req.isSuperAdmin
      ? null
      : new Set(await getMemberEmailsByAudience('team', req.memberSubteam));

    let assigneeEmails = sanitizeEmailList(
      Array.isArray(assignedTo)
        ? assignedTo.map((item) => (typeof item === 'string' ? item : item?.email))
        : []
    );
    if (allowedTeamEmails) {
      const outside = assigneeEmails.filter((e) => !allowedTeamEmails.has(e));
      if (outside.length > 0) {
        return res.status(403).json({
          error: 'Forbidden: You can only assign tasks to members of your own sub-team.',
        });
      }
    }

    const assignees = assigneeEmails.map((email) => ({
      email,
      name: nameByEmail.get(email) || '',
    }));

    let task = await TeamTask.create({
      title: String(title).trim(),
      description: String(description || '').trim(),
      assignedTo: assignees,
      assignedByName: req.user?.name || req.userEmail,
      assignedByEmail: req.userEmail,
      assignedByRole: req.memberRole,
      subteam: cleanSubteam,
      priority: cleanPriority,
      status: 'todo',
      deadline: String(deadline || '').trim(),
    });

    let mailResult = null;
    if (sendEmail && assigneeEmails.length > 0) {
      mailResult = await sendTeamTaskAssignedEmail({ task, recipients: assigneeEmails });
      task = await TeamTask.findByIdAndUpdate(
        task._id,
        {
          $set: {
            emailSent: Boolean(mailResult.sent),
            emailSentAt: mailResult.sent ? new Date() : null,
            emailError: mailResult.sent ? '' : (mailResult.error || ''),
          },
        },
        { new: true }
      );
    }

    res.status(201).json({
      success: true,
      task,
      emailSent: mailResult ? Boolean(mailResult.sent) : false,
      emailError: mailResult && !mailResult.sent ? mailResult.error : undefined,
    });
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

app.patch('/api/portal/tasks/:id', requireAuth, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }

    const existing = await TeamTask.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const canManage = isAnnouncementModeratorRole(req.memberRole);
    const canManageThisTask =
      req.isSuperAdmin || (canManage && req.memberSubteam && teamsMatch(existing.subteam, req.memberSubteam));
    const isAssignedToMe = (existing.assignedTo || []).some(
      (a) => normalizeEmail(a.email) === req.userEmail
    );

    if (!canManageThisTask && !isAssignedToMe) {
      return res.status(403).json({ error: 'Forbidden: Only leads for this team or assigned members can update this task' });
    }

    const { title, description, assignedTo, subteam, priority, status, deadline } = req.body || {};
    const validStatuses = ['todo', 'in_progress', 'completed'];
    const validPriorities = ['low', 'medium', 'high', 'urgent'];

    const update = {};
    if (validStatuses.includes(status)) {
      update.status = status;
      update.completedAt = status === 'completed' ? (existing.completedAt || new Date()) : null;
    }

    if (canManageThisTask) {
      if (typeof title === 'string' && title.trim()) update.title = title.trim();
      if (typeof description === 'string') update.description = description.trim();
      if (req.isSuperAdmin && typeof subteam === 'string') update.subteam = subteam.trim();
      if (validPriorities.includes(priority)) update.priority = priority;
      if (typeof deadline === 'string') update.deadline = deadline.trim();
      if (Array.isArray(assignedTo)) {
        const allMembers = await listAllMembersWithRoles();
        const nameByEmail = new Map(allMembers.map((m) => [normalizeEmail(m.email), m.name || '']));
        const emails = sanitizeEmailList(
          assignedTo.map((item) => (typeof item === 'string' ? item : item?.email))
        );
        if (!req.isSuperAdmin) {
          const allowedTeamEmails = new Set(await getMemberEmailsByAudience('team', req.memberSubteam));
          if (emails.some((e) => !allowedTeamEmails.has(e))) {
            return res.status(403).json({ error: 'Forbidden: Assignees must belong to your sub-team.' });
          }
        }
        update.assignedTo = emails.map((email) => ({
          email,
          name: nameByEmail.get(email) || '',
        }));
      }
    }

    const task = await TeamTask.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    res.status(200).json({ success: true, task });
  } catch (error) {
    console.error('Error updating task:', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

app.delete('/api/portal/tasks/:id', requireAnnouncementModerator, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    const existing = await TeamTask.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found' });
    }
    if (!req.isSuperAdmin && !teamsMatch(existing.subteam, req.memberSubteam)) {
      return res.status(403).json({ error: 'Forbidden: You can only delete tasks in your own sub-team' });
    }
    await TeamTask.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error deleting task:', error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// ==========================================
// EXISTING MEMBER DIRECTORY REGISTRATION API
// ==========================================

// Public endpoint: existing members submit Name, Student ID, G-Suite, Gmail, Phone
const MEMBER_REGISTER_DEADLINE_MS = new Date(
  process.env.MEMBER_REGISTER_DEADLINE || '2026-12-27T00:05:00+06:00'
).getTime();

app.post('/api/members/register', async (req, res) => {
  try {
    if (Number.isFinite(MEMBER_REGISTER_DEADLINE_MS) && Date.now() >= MEMBER_REGISTER_DEADLINE_MS) {
      return res.status(403).json({
        error: 'Member registration has closed. Please contact a BRACU Diganta admin.',
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected. Please try again later.' });
    }

    const {
      fullName,
      studentId,
      gsuiteEmail,
      gmail,
      phoneNumber,
      subteam = '',
    } = req.body || {};

    const cleanName = String(fullName || '').trim();
    const cleanStudentId = String(studentId || '').trim();
    const cleanGsuite = normalizeEmail(gsuiteEmail);
    const cleanGmail = normalizeEmail(gmail);
    const cleanPhone = String(phoneNumber || '').trim();
    const cleanSubteam = String(subteam || '').trim();

    if (!cleanName || !cleanStudentId || !cleanGsuite || !cleanGmail || !cleanPhone) {
      return res.status(400).json({
        error: 'Name, Student ID, BRACU G-Suite, Gmail, and Phone Number are all required.',
      });
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(cleanGsuite) || !emailPattern.test(cleanGmail)) {
      return res.status(400).json({ error: 'Please provide valid email addresses.' });
    }

    // Upsert by gsuiteEmail or studentId so duplicate submissions update cleanly
    const existing = await MemberDirectory.findOne({
      $or: [{ gsuiteEmail: cleanGsuite }, { studentId: cleanStudentId }],
    });

    if (existing) {
      existing.fullName = cleanName;
      existing.studentId = cleanStudentId;
      existing.gsuiteEmail = cleanGsuite;
      existing.gmail = cleanGmail;
      existing.phoneNumber = cleanPhone;
      existing.subteam = cleanSubteam;
      if (existing.status === 'rejected') {
        existing.status = 'pending';
      }
      await existing.save();
      return res.status(200).json({
        success: true,
        updated: true,
        message: 'Your member details have been updated successfully!',
      });
    }

    await MemberDirectory.create({
      fullName: cleanName,
      studentId: cleanStudentId,
      gsuiteEmail: cleanGsuite,
      gmail: cleanGmail,
      phoneNumber: cleanPhone,
      subteam: cleanSubteam,
      status: 'pending',
      assignedRole: 'general_member',
    });

    res.status(201).json({
      success: true,
      updated: false,
      message: 'Your details have been submitted! An admin will verify and add you to the portal shortly.',
    });
  } catch (error) {
    console.error('Error registering existing member:', error);
    res.status(500).json({ error: 'Failed to submit member details' });
  }
});

// Member directory: Sub Team Lead (View Team), Team Lead (Edit Team), Super Admin (Full)
app.get('/api/portal/member-directory', requireAnnouncementModerator, async (req, res) => {
  try {
    const canEdit = req.isSuperAdmin || req.memberRole === 'team_lead';
    const canChangeRoles = req.isSuperAdmin;
    const canDelete = req.isSuperAdmin;

    if (mongoose.connection.readyState !== 1) {
      return res.status(200).json({
        success: true,
        entries: [],
        canEdit,
        canChangeRoles,
        canDelete,
        memberSubteam: req.memberSubteam || '',
      });
    }
    const allEntries = await MemberDirectory.find({}).sort({ createdAt: -1 }).lean();
    const entries = req.isSuperAdmin
      ? allEntries
      : allEntries.filter((e) => req.memberSubteam && teamsMatch(e.subteam, req.memberSubteam));

    res.status(200).json({
      success: true,
      entries,
      canEdit,
      canChangeRoles,
      canDelete,
      memberSubteam: req.memberSubteam || '',
    });
  } catch (error) {
    console.error('Error fetching member directory:', error);
    res.status(500).json({ error: 'Failed to load member directory' });
  }
});

// Approve or reject member directory submission: Team Lead (Team, no role changes/Super Admins) & Super Admin (Full)
app.patch('/api/portal/member-directory/:id/review', requireAdmin, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }

    const { status, assignedRole = 'general_member' } = req.body || {};
    if (status !== 'approved' && status !== 'rejected' && status !== 'pending') {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const entry = await MemberDirectory.findById(req.params.id);
    if (!entry) {
      return res.status(404).json({ error: 'Member entry not found' });
    }

    // Rule: Team Leads can't edit Super Admin accounts or members outside their team, and can't change roles
    if (!req.isSuperAdmin) {
      if (isAllowedSuperAdminEmail(entry.gsuiteEmail) || isAllowedSuperAdminEmail(entry.gmail)) {
        return res.status(403).json({ error: 'Forbidden: Team Leads cannot edit Super Admin accounts.' });
      }
      if (!req.memberSubteam || !teamsMatch(entry.subteam, req.memberSubteam)) {
        return res.status(403).json({ error: 'Forbidden: Member is outside your assigned sub-team.' });
      }
      if (entry.status === 'approved' && assignedRole && assignedRole !== entry.assignedRole) {
        return res.status(403).json({ error: 'Forbidden: Team Leads cannot change member roles.' });
      }
    }

    const validRole = PORTAL_ROLES.includes(assignedRole) ? assignedRole : 'general_member';
    const effectiveRole = req.isSuperAdmin
      ? validRole
      : entry.status === 'approved'
        ? entry.assignedRole || 'general_member'
        : validRole === 'probational_member'
          ? 'probational_member'
          : 'general_member';

    entry.status = status;
    entry.assignedRole = effectiveRole;
    entry.reviewedBy = req.userEmail;
    entry.reviewedAt = new Date();
    await entry.save();

    // When approved, grant Portal login access (with subteam!) to both G-Suite & Gmail in MemberRole
    if (status === 'approved') {
      for (const rawEmail of [entry.gsuiteEmail, entry.gmail]) {
        const cleanEmail = normalizeEmail(rawEmail);
        if (!cleanEmail) continue;
        if (!req.isSuperAdmin && isAllowedSuperAdminEmail(cleanEmail)) continue;
        const safeRole = resolveAuthorizedRole(cleanEmail, effectiveRole);
        await MemberRole.findOneAndUpdate(
          { email: cleanEmail },
          {
            $set: {
              name: entry.fullName,
              role: safeRole,
              subteam: entry.subteam || '',
              updatedBy: req.userEmail,
              updatedAt: new Date(),
            },
            $setOnInsert: { email: cleanEmail },
          },
          { upsert: true }
        );
      }
    }

    res.status(200).json({ success: true, entry: entry.toObject() });
  } catch (error) {
    console.error('Error reviewing member directory entry:', error);
    res.status(500).json({ error: 'Failed to review member entry' });
  }
});

// Delete a member directory entry (Super Admin only)
app.delete('/api/portal/member-directory/:id', requireSuperAdmin, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'Database not connected' });
    }
    const deleted = await MemberDirectory.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Member entry not found' });
    }
    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error deleting member directory entry:', error);
    res.status(500).json({ error: 'Failed to delete member entry' });
  }
});

// Automatic 1-day-before interview reminder scheduler (runs every 15 minutes)
const REMINDER_POLL_INTERVAL_MS = 15 * 60 * 1000;
let reminderTimerStarted = false;

function startInterviewReminderScheduler() {
  if (reminderTimerStarted) return;
  reminderTimerStarted = true;

  const runCheck = async () => {
    if (mongoose.connection.readyState !== 1) return;
    try {
      await processDueInterviewReminders(Application);
      await processDueWeeklyMeetingReminder(WeeklyMeetingConfig, getWeeklyMeetingRecipients);
    } catch (err) {
      console.error('[Recruitment Mailer] Reminder check error:', err.message);
    }
  };

  // Run once shortly after startup, then every 15 minutes
  setTimeout(() => void runCheck(), 10 * 1000);
  setInterval(() => void runCheck(), REMINDER_POLL_INTERVAL_MS);
  console.log(
    `[Recruitment Mailer] Reminder scheduler active (every 15 min) | SMTP configured: ${isMailerConfigured()}`
  );
}

// Start Server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend Server running on port ${PORT}`);
});
connectDB()
  .then(() => {
    startInterviewReminderScheduler();
  })
  .catch((err) => {
    console.warn('MongoDB connection warning (Markdown blogs still active):', err.message);
  });
