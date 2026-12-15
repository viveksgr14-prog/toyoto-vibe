export function isValidEmail(email) {
  return typeof email === 'string' && /^\S+@\S+\.\S+$/.test(email.trim());
}

export function isValidPhone(phone) {
  return typeof phone === 'string' && /^[+\d\s()-]{7,25}$/.test(phone.trim());
}

export function validateSupplierPayload(body, isPartial = false) {
  const errors = [];
  const requiredFields = [
    ['name', 'Supplier name'],
    ['contactPerson', 'Contact person'],
    ['email', 'Email address'],
    ['phone', 'Phone number'],
    ['registrationNumber', 'Business registration number'],
    ['category', 'Business category'],
    ['location', 'Business location'],
    ['address', 'Business address'],
  ];

  for (const [key, label] of requiredFields) {
    if (!isPartial || body[key] !== undefined) {
      const val = body[key];
      if (!val || typeof val !== 'string' || !val.trim()) {
        errors.push(`${label} is required.`);
      }
    }
  }

  if (body.email !== undefined && body.email && !isValidEmail(body.email)) {
    errors.push('Please enter a valid supplier email address.');
  }

  if (body.phone !== undefined && body.phone && !isValidPhone(body.phone)) {
    errors.push('Please enter a valid phone number (7-25 digits/characters).');
  }

  if (
    body.registrationNumber !== undefined &&
    body.registrationNumber &&
    body.registrationNumber.trim().length < 3
  ) {
    errors.push('Business registration number must be at least 3 characters.');
  }

  return errors;
}

export function validateAssessmentPayload(body) {
  const errors = [];

  if (body.delivery) {
    const total = Number(body.delivery.totalDeliveries ?? 0);
    const onTime = Number(body.delivery.onTimeDeliveries ?? 0);
    const rating = Number(body.delivery.rating ?? 3);

    if (!Number.isFinite(total) || total < 0 || !Number.isInteger(total)) {
      errors.push('Total deliveries must be a non-negative integer.');
    }
    if (!Number.isFinite(onTime) || onTime < 0 || !Number.isInteger(onTime)) {
      errors.push('On-time deliveries must be a non-negative integer.');
    }
    if (onTime > total) {
      errors.push('On-time deliveries cannot exceed total deliveries.');
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      errors.push('Delivery performance rating must be between 1 and 5.');
    }
  }

  if (body.quality) {
    const rating = Number(body.quality.rating ?? 3);
    const totalComplaints = Number(body.quality.totalComplaints ?? 0);
    const repeatedComplaints = Number(body.quality.repeatedComplaints ?? 0);

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      errors.push('Quality rating must be between 1 and 5.');
    }
    if (!Number.isFinite(totalComplaints) || totalComplaints < 0 || !Number.isInteger(totalComplaints)) {
      errors.push('Total quality complaints must be a non-negative integer.');
    }
    if (
      !Number.isFinite(repeatedComplaints) ||
      repeatedComplaints < 0 ||
      !Number.isInteger(repeatedComplaints)
    ) {
      errors.push('Repeated quality complaints must be a non-negative integer.');
    }
    if (repeatedComplaints > totalComplaints) {
      errors.push('Repeated quality complaints cannot exceed total quality complaints.');
    }
  }

  if (body.financial) {
    const rating = Number(body.financial.rating ?? 3);
    const allowedStatuses = ['NOT_ASSESSED', 'STRONG', 'STABLE', 'WATCH', 'UNSTABLE', 'CRITICAL'];
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      errors.push('Financial rating must be between 1 and 5.');
    }
    if (body.financial.status && !allowedStatuses.includes(body.financial.status)) {
      errors.push('Invalid financial stability status.');
    }
  }

  if (body.compliance) {
    const rating = Number(body.compliance.rating ?? 3);
    const violationCount = Number(body.compliance.violationCount ?? 0);
    const allowedStatuses = ['PENDING', 'VERIFIED', 'PARTIAL', 'NON_COMPLIANT'];
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      errors.push('Compliance rating must be between 1 and 5.');
    }
    if (!Number.isFinite(violationCount) || violationCount < 0 || !Number.isInteger(violationCount)) {
      errors.push('Compliance violation count must be a non-negative integer.');
    }
    if (
      body.compliance.verificationStatus &&
      !allowedStatuses.includes(body.compliance.verificationStatus)
    ) {
      errors.push('Invalid compliance verification status.');
    }
  }

  return errors;
}
