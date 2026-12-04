export const ID_PROOF_OPTIONS = [
  { value: 'AADHAAR', label: 'Aadhaar Card' },
  { value: 'DRIVING_LICENSE', label: 'Driving License' },
  { value: 'COLLEGE_ID', label: 'College / Student ID' },
  { value: 'PASSPORT', label: 'Passport' },
  { value: 'OTHER', label: 'Other Government ID' },
];

export const VISITOR_TYPE_OPTIONS = [
  { value: 'GUEST', label: 'Guest / General Visitor' },
  { value: 'PARENT', label: 'Parent / Guardian' },
  { value: 'VENDOR', label: 'Vendor / Delivery' },
  { value: 'ALUMNI', label: 'Alumni' },
  { value: 'INTERVIEW', label: 'Interview / Placement' },
  { value: 'OTHER', label: 'Other' },
];

export const DURATION_OPTIONS = [
  { value: 1, label: '1 hour' },
  { value: 2, label: '2 hours' },
  { value: 4, label: '4 hours' },
  { value: 8, label: 'Full day (8h)' },
];

export function validateVisitorField(name, value) {
  const trimmed = typeof value === 'string' ? value.trim() : value;

  switch (name) {
    case 'name':
      if (!trimmed || trimmed.length < 2) {
        return 'Enter visitor full name (at least 2 characters).';
      }
      return '';
    case 'phone': {
      const digits = String(trimmed || '').replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        return 'Enter a valid 10 to 15 digit phone number.';
      }
      return '';
    }
    case 'email':
      if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return 'Enter an email address in the format name@example.com.';
      }
      return '';
    case 'idProofNumber':
      if (!trimmed || trimmed.length < 4) {
        return 'Enter an ID proof number (at least 4 characters).';
      }
      return '';
    case 'hostId':
      if (!trimmed) {
        return 'Select the staff or faculty member being visited.';
      }
      return '';
    case 'purpose':
      if (!trimmed || trimmed.length < 4) {
        return 'Describe the purpose of visit (at least 4 characters).';
      }
      return '';
    default:
      return '';
  }
}
