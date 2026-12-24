import mongoose from 'mongoose';

export const PORTAL_ROLES = [
  'super_admin',
  'alumni',
  'team_lead',
  'sub_team_lead',
  'general_member',
  'probational_member',
];

const memberRoleSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, default: '', trim: true },
  photoUrl: { type: String, default: '' },
  role: { type: String, required: true, enum: PORTAL_ROLES, default: 'probational_member' },
  subteam: { type: String, default: '', trim: true },
  updatedBy: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.model('MemberRole', memberRoleSchema);
