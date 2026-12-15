import mongoose from 'mongoose';
import { RISK_LEVELS } from '../constants/domain.js';

const categoryBreakdownSchema = new mongoose.Schema(
  {
    score: { type: Number, required: true, min: 0 },
    maxScore: { type: Number, required: true, min: 1 },
    status: { type: String, required: true },
    summary: { type: String, required: true },
  },
  { _id: false }
);

const riskAssessmentSchema = new mongoose.Schema(
  {
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    score: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    classification: {
      type: String,
      enum: Object.values(RISK_LEVELS),
      required: true,
    },
    highRiskFlag: {
      type: Boolean,
      default: false,
    },
    highRiskFlagReasons: {
      type: [String],
      default: [],
    },
    triggerEvent: {
      type: String,
      required: true,
      trim: true,
    },
    calculatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    categories: {
      documentation: { type: categoryBreakdownSchema, required: true },
      delivery: { type: categoryBreakdownSchema, required: true },
      quality: { type: categoryBreakdownSchema, required: true },
      financial: { type: categoryBreakdownSchema, required: true },
      compliance: { type: categoryBreakdownSchema, required: true },
      contextual: { type: categoryBreakdownSchema, required: true },
    },
    reasons: {
      type: [String],
      default: [],
    },
    recommendations: {
      type: [String],
      default: [],
    },
    factorBreakdown: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    assessedAt: {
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

riskAssessmentSchema.index({ supplier: 1, assessedAt: -1 });

export const RiskAssessment = mongoose.model('RiskAssessment', riskAssessmentSchema);
