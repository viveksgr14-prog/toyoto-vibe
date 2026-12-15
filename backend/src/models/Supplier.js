import mongoose from 'mongoose';
import { APPROVAL_STATUSES, RISK_LEVELS } from '../constants/domain.js';

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Supplier name is required'],
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    contactPerson: {
      type: String,
      required: [true, 'Contact person is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid supplier email'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      minlength: 7,
      maxlength: 25,
    },
    registrationNumber: {
      type: String,
      required: [true, 'Business registration number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 60,
    },
    category: {
      type: String,
      required: [true, 'Business category is required'],
      trim: true,
      maxlength: 100,
    },
    location: {
      type: String,
      required: [true, 'Business location is required'],
      trim: true,
      maxlength: 120,
    },
    address: {
      type: String,
      required: [true, 'Business address is required'],
      trim: true,
      maxlength: 400,
    },
    approvalStatus: {
      type: String,
      enum: Object.values(APPROVAL_STATUSES),
      default: APPROVAL_STATUSES.PENDING,
      index: true,
    },
    currentRiskScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 65,
    },
    currentRiskLevel: {
      type: String,
      enum: Object.values(RISK_LEVELS),
      default: RISK_LEVELS.HIGH,
      index: true,
    },
    highRiskFlag: {
      type: Boolean,
      default: true,
    },
    highRiskFlagReasons: {
      type: [String],
      default: [],
    },
    mandatoryDocsCompleted: {
      type: Boolean,
      default: false,
    },
    lastRiskAssessedAt: {
      type: Date,
      default: null,
    },
    existingRiskFactors: {
      singleSourceDependency: { type: Boolean, default: false },
      geopoliticalRisk: { type: Boolean, default: false },
      sanctionsWatchlist: { type: Boolean, default: false },
      notes: { type: String, default: '', maxlength: 300 },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastReviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastReviewedAt: {
      type: Date,
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
    },
    requestedDocumentsNote: {
      type: String,
      default: '',
      trim: true,
    },
    exceptionApproved: {
      type: Boolean,
      default: false,
    },
    exceptionReason: {
      type: String,
      default: '',
      trim: true,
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

supplierSchema.index({ name: 'text', registrationNumber: 'text', category: 'text', location: 'text' });

export const Supplier = mongoose.model('Supplier', supplierSchema);
