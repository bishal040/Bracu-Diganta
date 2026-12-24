import mongoose from 'mongoose';

const teamTaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    assignedTo: {
      type: [
        {
          email: { type: String, required: true, lowercase: true, trim: true },
          name: { type: String, default: '', trim: true },
        },
      ],
      default: [],
    },
    assignedByName: { type: String, default: '' },
    assignedByEmail: { type: String, required: true, lowercase: true, trim: true },
    assignedByRole: { type: String, default: '' },
    subteam: { type: String, default: '', trim: true },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'completed'],
      default: 'todo',
    },
    deadline: { type: String, default: '', trim: true },
    completedAt: { type: Date, default: null },
    emailSent: { type: Boolean, default: false },
    emailSentAt: { type: Date, default: null },
    emailError: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('TeamTask', teamTaskSchema);
