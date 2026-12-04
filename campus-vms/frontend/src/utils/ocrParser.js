/**
 * Extracts structured visitor ID details from raw Tesseract OCR text.
 * Supports Aadhaar, Driving License, Passport, and College/Employee IDs.
 */
export function parseIdCardText(rawText) {
  const text = String(rawText || '').replace(/\r/g, '\n');
  const lines = text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const upper = text.toUpperCase();
  const result = {
    name: '',
    phone: '',
    idProofType: '',
    idProofNumber: '',
  };

  // 1. Detect Aadhaar 12-digit number on a single line (e.g. "1234 5678 9012")
  const aadhaarMatch = text.match(/\b(\d{4}[ -]?\d{4}[ -]?\d{4})\b/);
  if (aadhaarMatch) {
    result.idProofType = 'AADHAAR';
    result.idProofNumber = aadhaarMatch[1].replace(/[ -]+/g, '');
  }

  // 2. Detect Driving License (e.g. "KA01 20200012345" or "DL-1420110012345")
  if (!result.idProofNumber) {
    const dlMatch = upper.match(/\b([A-Z]{2}[ -]?\d{2}[ -]?(?:19|20)\d{2}\d{5,8})\b/);
    if (dlMatch || upper.includes('DRIVING') || upper.includes('LICENCE') || upper.includes('LICENSE')) {
      result.idProofType = 'DRIVING_LICENSE';
      if (dlMatch) {
        result.idProofNumber = dlMatch[1].replace(/[ -]+/g, '');
      }
    }
  }

  // 3. Detect Passport number
  if (!result.idProofNumber && upper.includes('PASSPORT')) {
    result.idProofType = 'PASSPORT';
    const passportMatch = upper.match(/\b([A-Z]\d{7})\b/);
    if (passportMatch) {
      result.idProofNumber = passportMatch[1];
    }
  }

  // 4. Detect College / Student / Employee ID
  if (!result.idProofNumber && /(COLLEGE|STUDENT|UNIVERSITY|INSTITUTE|ROLL|USN|ID\s*NO)/i.test(text)) {
    result.idProofType = 'COLLEGE_ID';
    const idLineMatch = upper.match(/(?:ID\s*(?:NO|NUMBER)?|ROLL\s*NO|USN|REG(?:ISTRATION)?\s*NO)[:.\s-]*([A-Z0-9/-]{4,18})/);
    if (idLineMatch) {
      result.idProofNumber = idLineMatch[1];
    }
  }

  // Fallback generic ID number token if type found or explicit "ID:" line exists
  if (!result.idProofNumber) {
    const genericIdMatch = upper.match(/\b(?:ID|NO)[:.\s-]+([A-Z0-9-]{5,18})\b/);
    if (genericIdMatch) {
      result.idProofNumber = genericIdMatch[1];
      if (!result.idProofType) result.idProofType = 'OTHER';
    }
  }

  // 5. Extract 10-digit phone number
  const phoneMatch = text.match(/(?:\+?91[\s-]?)?([6-9]\d{9})\b/) || text.match(/\b(\d{10})\b/);
  if (phoneMatch) {
    result.phone = phoneMatch[1];
  }

  // 6. Extract Name
  const explicitNameLine = lines.find((line) => /^name\s*[:.-]/i.test(line));
  if (explicitNameLine) {
    const extracted = explicitNameLine.replace(/^name\s*[:.-]\s*/i, '').trim();
    if (extracted.length >= 2) {
      result.name = extracted;
    }
  }

  if (!result.name) {
    const ignoredKeywords =
      /(GOVERNMENT|INDIA|AADHAAR|UNIQUE|IDENTIFICATION|AUTHORITY|DRIVING|LICENCE|LICENSE|PASSPORT|REPUBLIC|COLLEGE|UNIVERSITY|INSTITUTE|ADDRESS|FATHER|MOTHER|DOB|BIRTH|YEAR|MALE|FEMALE|ISSUE|VALID|SIGNATURE|CAMPUS|CARD)/i;
    const candidate = lines.find(
      (line) =>
        !ignoredKeywords.test(line) &&
        /^[A-Za-z][A-Za-z .'-]{2,42}$/.test(line) &&
        line.split(' ').length >= 2
    );
    if (candidate) {
      result.name = candidate;
    }
  }

  return result;
}
