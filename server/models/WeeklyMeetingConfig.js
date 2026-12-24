import mongoose from 'mongoose';

const weeklyMeetingConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'weekly_meeting' },
    subteam: { type: String, default: '', trim: true },
    enabled: { type: Boolean, default: true },
    title: { type: String, default: 'BRACU Diganta Weekly Team Meeting', trim: true },
    dayOfWeek: { type: Number, min: 0, max: 6, default: 4 }, // 0=Sun .. 4=Thu .. 6=Sat
    timeHHMM: { type: String, default: '17:00', trim: true }, // 24h Asia/Dhaka time
    location: { type: String, default: '12B 16L', trim: true },
    meetingLink: { type: String, default: '', trim: true },
    agenda: { type: String, default: '', trim: true },
    reminderHoursBefore: { type: Number, min: 1, max: 168, default: 24 },
    audience: {
      type: String,
      enum: ['all', 'active', 'general_member', 'probational_member', 'leads', 'alumni', 'team'],
      default: 'all',
    },
    extraEmails: { type: [String], default: [] },
    excludedEmails: { type: [String], default: [] },
    lastReminderForOccurrence: { type: String, default: '' }, // YYYY-MM-DD in Asia/Dhaka
    lastReminderSentAt: { type: Date, default: null },
    lastReminderCount: { type: Number, default: 0 },
    lastReminderError: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('WeeklyMeetingConfig', weeklyMeetingConfigSchema);
