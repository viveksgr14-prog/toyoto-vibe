import mongoose from 'mongoose';
import {
  DOCUMENT_SUBMISSION_STATUSES,
  DOCUMENT_TYPES,
  DOCUMENT_VERIFICATION_STATUSES,
} from '../constants/domain.js';

const supplierDocumentSchema = new mongoose.Schema(
  {
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: Object.values(DOCUMENT_TYPES),
      required: true,
    },
    label: {
      type: String,
      required: true,
    },
    isMandatory: {
      type: Boolean,
      default: true,
    },
    submissionStatus: {
      type: String,
      enum: Object.values(DOCUMENT_SUBMISSION_STATUSES),
      default: DOCUMENT_SUBMISSION_STATUSES.NOT_SUBMITTED,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(DOCUMENT_VERIFICATION_STATUSES),
      default: DOCUMENT_VERIFICATION_STATUSES.NOT_SUBMITTED,
      index: true,
    },
    documentNumber: {
      type: String,
      trim: true,
      default: '',
    },
    fileName: {
      type: String,
      default: '',
    },
    originalName: {
      type: String,
      default: '',
    },
    mimeType: {
      type: String,
      default: '',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    filePath: {
      type: String,
      default: '',
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    uploadedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verificationDate: {
      type: Date,
      default: null,
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.filePath;
        delete ret.__v;
        return ret;
      },
    },
  }
);

supplierDocumentSchema.index({ supplier: 1, documentType: 1 }, { unique: true });

export const SupplierDocument = mongoose.model('SupplierDocument', supplierDocumentSchema);
