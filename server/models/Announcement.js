import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['announcement', 'update', 'meeting', 'urgent'],
      default: 'announcement',
    },
    pinned: { type: Boolean, default: false },
    audience: {
      type: String,
      enum: ['all', 'active', 'general_member', 'probational_member', 'leads', 'alumni', 'team'],
      default: 'all',
    },
    subteam: { type: String, default: '', trim: true },
    authorName: { type: String, default: '' },
    authorEmail: { type: String, required: true, lowercase: true, trim: true },
    authorRole: { type: String, default: '' },
    emailSent: { type: Boolean, default: false },
    emailSentCount: { type: Number, default: 0 },
    emailRecipients: { type: [String], default: [] },
    emailSentAt: { type: Date, default: null },
    emailError: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('Announcement', announcementSchema);
