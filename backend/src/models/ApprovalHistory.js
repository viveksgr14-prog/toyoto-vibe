import mongoose from 'mongoose';

const approvalHistorySchema = new mongoose.Schema(
  {
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: [
        'REGISTERED',
        'UNDER_REVIEW',
        'APPROVED',
        'REJECTED',
        'DOCUMENTS_REQUIRED',
        'EXCEPTION_APPROVED',
      ],
      required: true,
    },
    previousStatus: {
      type: String,
      default: '',
    },
    newStatus: {
      type: String,
      required: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    additionalDocumentRequirements: {
      type: [String],
      default: [],
    },
    exceptionGranted: {
      type: Boolean,
      default: false,
    },
    riskScoreAtAction: {
      type: Number,
      default: null,
    },
    riskLevelAtAction: {
      type: String,
      default: '',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

approvalHistorySchema.index({ supplier: 1, timestamp: -1 });

export const ApprovalHistory = mongoose.model('ApprovalHistory', approvalHistorySchema);
