export const USER_ROLES = {
  ADMIN: 'ADMIN',
  PROCUREMENT_MANAGER: 'PROCUREMENT_MANAGER',
};

export const APPROVAL_STATUSES = {
  PENDING: 'PENDING',
  UNDER_REVIEW: 'UNDER_REVIEW',
  DOCUMENTS_REQUIRED: 'DOCUMENTS_REQUIRED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
};

export const DOCUMENT_TYPES = {
  GST_CERTIFICATE: 'GST_CERTIFICATE',
  BUSINESS_REGISTRATION: 'BUSINESS_REGISTRATION',
  BUSINESS_LICENCE: 'BUSINESS_LICENCE',
  CERTIFICATIONS: 'CERTIFICATIONS',
};

export const DOCUMENT_TYPE_METADATA = [
  {
    type: DOCUMENT_TYPES.GST_CERTIFICATE,
    label: 'GST Registration Certificate',
    isMandatory: true,
    hasExpiry: false,
    description: 'Valid Goods and Services Tax registration certificate issued by tax authority.',
  },
  {
    type: DOCUMENT_TYPES.BUSINESS_REGISTRATION,
    label: 'Business Registration Certificate',
    isMandatory: true,
    hasExpiry: false,
    description: 'Certificate of incorporation or official legal entity registration.',
  },
  {
    type: DOCUMENT_TYPES.BUSINESS_LICENCE,
    label: 'Business Licence',
    isMandatory: true,
    hasExpiry: true,
    description: 'Active municipal or trade operating licence.',
  },
  {
    type: DOCUMENT_TYPES.CERTIFICATIONS,
    label: 'Required Certifications',
    isMandatory: true,
    hasExpiry: true,
    description: 'Industry quality/safety compliance certifications (e.g., ISO 9001, ISO 14001).',
  },
];

export const DOCUMENT_SUBMISSION_STATUSES = {
  NOT_SUBMITTED: 'NOT_SUBMITTED',
  SUBMITTED: 'SUBMITTED',
};

export const DOCUMENT_VERIFICATION_STATUSES = {
  NOT_SUBMITTED: 'NOT_SUBMITTED',
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED',
};

export const RISK_LEVELS = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
};

export const SUPPLIER_CATEGORIES = [
  'Precision Components',
  'Raw Materials',
  'Electronics & Semiconductors',
  'Packaging & Logistics',
  'Industrial Machinery',
  'Chemical & Polymers',
  'IT & Cloud Services',
  'Facility & Maintenance',
];
