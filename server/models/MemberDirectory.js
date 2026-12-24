import mongoose from 'mongoose';
import { PORTAL_ROLES } from './MemberRole.js';

const memberDirectorySchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    studentId: { type: String, required: true, trim: true },
    gsuiteEmail: { type: String, required: true, lowercase: true, trim: true },
    gmail: { type: String, required: true, lowercase: true, trim: true },
    phoneNumber: { type: String, required: true, trim: true },
    subteam: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    assignedRole: {
      type: String,
      enum: PORTAL_ROLES,
      default: 'general_member',
    },
    reviewedBy: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('MemberDirectory', memberDirectorySchema);
