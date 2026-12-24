import mongoose from 'mongoose';

const applicationSchema = new mongoose.Schema({
  // Section A: Basic Info
  universityEmail: { type: String, required: true, trim: true, lowercase: true },
  fullName: { type: String, required: true, trim: true },
  studentId: { type: String, required: true, trim: true },
  personalEmail: { type: String, required: true, trim: true, lowercase: true },
  department: { type: String, required: true, trim: true },
  currentSemester: { type: String, required: true, trim: true },
  completedCredits: { type: String, default: '' },

  // Section B: Application Preference
  teamType: { type: String, required: true, enum: ['Technical', 'Non-Technical'] },
  firstPreference: { type: String, required: true },
  firstPreferenceSubsection: { type: String, default: '' },
  secondPreference: { type: String, required: true },
  secondPreferenceSubsection: { type: String, default: '' },

  // Section C: General Questions
  whyDiganta: { type: String, required: true },
  aspectsOfInterest: { type: String, required: true },
  clubInvolvement: { type: String, default: '' },

  // Section D: Non-Technical Specific
  softwareTools: { type: [String], default: [] },
  comfortableTasks: { type: [String], default: [] },
  portfolioLinks: { type: String, default: '' },

  // Section: Technical Specific
  technicalSkills: { type: [String], default: [] },

  // Section E / Shared Questions
  skillsOrStrengths: { type: String, required: true },
  relevantExperiences: { type: String, required: true },
  hopeToLearn: { type: String, required: true },
  cvFileUrl: { type: String, required: false },
  cvFilename: { type: String, required: false },
  cvFile: {
    data: Buffer,
    contentType: String,
    filename: String
  },

  // Recruitment Pipeline Status
  status: {
    type: String,
    enum: ['applied', 'shortlisted', 'interview', 'selected', 'rejected'],
    default: 'applied'
  },

  // Interview Scheduling & Automated Emails
  interviewScheduledAt: { type: Date, default: null },
  interviewLocation: { type: String, default: '12B 16L' },
  interviewInviteSent: { type: Boolean, default: false },
  interviewInviteSentAt: { type: Date, default: null },
  interviewInviteError: { type: String, default: '' },
  interviewReminderSent: { type: Boolean, default: false },
  interviewReminderSentAt: { type: Date, default: null },
  interviewReminderError: { type: String, default: '' },
  shortlistEmailSent: { type: Boolean, default: false },
  shortlistEmailSentAt: { type: Date, default: null },
  shortlistEmailError: { type: String, default: '' },

  // Interview & Task Tracking
  interviewAttended: { type: Boolean, default: false },
  interviewAttendedAt: { type: Date, default: null },
  taskAssigned: { type: Boolean, default: false },
  taskAssignedAt: { type: Date, default: null },
  taskCompleted: { type: Boolean, default: false },
  taskCompletedAt: { type: Date, default: null },
  taskDetails: { type: String, default: '' },
  taskDeadline: { type: String, default: '' },

  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('Application', applicationSchema);
