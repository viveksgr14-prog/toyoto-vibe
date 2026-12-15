import mongoose from 'mongoose';

const supplierAssessmentSchema = new mongoose.Schema(
  {
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      unique: true,
      index: true,
    },
    assessedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assessedAt: {
      type: Date,
      default: Date.now,
    },
    delivery: {
      totalDeliveries: { type: Number, min: 0, default: 0 },
      onTimeDeliveries: { type: Number, min: 0, default: 0 },
      delayedDeliveries: { type: Number, min: 0, default: 0 },
      onTimePercentage: { type: Number, min: 0, max: 100, default: 0 },
      rating: { type: Number, min: 1, max: 5, default: 3 },
      status: {
        type: String,
        enum: ['NOT_ASSESSED', 'EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'CRITICAL'],
        default: 'NOT_ASSESSED',
      },
    },
    quality: {
      rating: { type: Number, min: 1, max: 5, default: 3 },
      totalComplaints: { type: Number, min: 0, default: 0 },
      repeatedComplaints: { type: Number, min: 0, default: 0 },
      status: {
        type: String,
        enum: ['NOT_ASSESSED', 'EXCELLENT', 'GOOD', 'FAIR', 'POOR', 'CRITICAL'],
        default: 'NOT_ASSESSED',
      },
    },
    financial: {
      rating: { type: Number, min: 1, max: 5, default: 3 },
      status: {
        type: String,
        enum: ['NOT_ASSESSED', 'STRONG', 'STABLE', 'WATCH', 'UNSTABLE', 'CRITICAL'],
        default: 'NOT_ASSESSED',
      },
      notes: { type: String, trim: true, default: '', maxlength: 500 },
    },
    compliance: {
      rating: { type: Number, min: 1, max: 5, default: 3 },
      verificationStatus: {
        type: String,
        enum: ['PENDING', 'VERIFIED', 'PARTIAL', 'NON_COMPLIANT'],
        default: 'PENDING',
      },
      mandatoryDocsCompleted: { type: Boolean, default: false },
      violationCount: { type: Number, min: 0, default: 0 },
      notes: { type: String, trim: true, default: '', maxlength: 500 },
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

export const SupplierAssessment = mongoose.model('SupplierAssessment', supplierAssessmentSchema);
