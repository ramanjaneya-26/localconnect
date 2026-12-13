/**
 * LocalConnect - OTP-Based Physical Meeting Verification Service
 * 
 * CRITICAL BUSINESS RULES:
 * 1. Physical Meeting Verification happens BEFORE work/service starts (NOT at completion).
 * 2. Worker / Service Provider holds the secret OTP.
 * 3. Employer / Customer receives the OTP verbally at the site and enters it to verify.
 * 4. Single-use, 30-minute expiration, max 3 failed attempts, prevents duplicate verifications.
 * 5. Changes status strictly to:
 *    - "VERIFIED - WORK STARTED" (for Worker & Employer)
 *    - "VERIFIED - SERVICE STARTED" (for Customer & Provider)
 * 6. Work completion is a completely SEPARATE process executed after work finishes.
 */

const crypto = require('crypto');

// In-memory / persistent OTP cache
// key: contextId (e.g. jobId_workerId or serviceId_providerId)
const otpStore = new Map();

const OTP_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes
const MAX_ATTEMPTS = 3;

/**
 * Generate or retrieve the existing active physical meeting OTP
 * Only the confirmed Worker or Service Provider is granted access to view this OTP!
 */
function generateMeetingOtp(contextType, contextId, holderUserId, verifierUserId) {
  const storeKey = `${contextType}_${contextId}_${holderUserId}`;

  const existing = otpStore.get(storeKey);
  const now = Date.now();

  // If already verified, do not regenerate
  if (existing && existing.isVerified) {
    return {
      success: false,
      message: 'Physical meeting is already verified for this assignment.',
      isVerified: true,
      verifiedAt: existing.verifiedAt
    };
  }

  // If existing is still valid, return it
  if (existing && existing.expiresAt > now && existing.attempts < MAX_ATTEMPTS) {
    return {
      success: true,
      otp: existing.otp,
      expiresAt: existing.expiresAt,
      remainingMinutes: Math.ceil((existing.expiresAt - now) / 60000),
      isNew: false
    };
  }

  // Generate 4-digit numeric OTP (simple for digital literacy, secure with attempt limits)
  const otp = Math.floor(1000 + Math.random() * 9000).toString();

  const record = {
    contextType, // 'JOB' or 'SERVICE'
    contextId,
    holderUserId,    // Worker or Provider who received the OTP
    verifierUserId,  // Employer or Customer who must enter it
    otp,
    attempts: 0,
    maxAttempts: MAX_ATTEMPTS,
    expiresAt: now + OTP_EXPIRY_MS,
    createdAt: new Date().toISOString(),
    isVerified: false,
    verifiedAt: null
  };

  otpStore.set(storeKey, record);

  return {
    success: true,
    otp,
    expiresAt: record.expiresAt,
    remainingMinutes: 30,
    isNew: true
  };
}

/**
 * Verify the OTP entered by the Employer or Customer at the physical meeting location
 */
function verifyMeetingOtp(contextType, contextId, holderUserId, enteredOtp, inputVerifierUserId) {
  const storeKey = `${contextType}_${contextId}_${holderUserId}`;
  const record = otpStore.get(storeKey);

  if (!record) {
    return {
      success: false,
      error: 'NO_OTP_FOUND',
      message: 'No physical meeting OTP has been requested for this assignment. Ask the worker/provider to show their verification code.'
    };
  }

  if (record.isVerified) {
    return {
      success: false,
      error: 'ALREADY_VERIFIED',
      message: 'This physical meeting has already been verified and work is marked as started.',
      verifiedAt: record.verifiedAt
    };
  }

  // Authorization check
  if (inputVerifierUserId && record.verifierUserId && inputVerifierUserId !== record.verifierUserId) {
    return {
      success: false,
      error: 'UNAUTHORIZED_VERIFIER',
      message: 'Only the confirmed employer/customer can verify this physical meeting code.'
    };
  }

  // Expiration check
  if (Date.now() > record.expiresAt) {
    return {
      success: false,
      error: 'EXPIRED_OTP',
      message: 'This meeting verification code has expired (valid for 30 minutes). Please request a fresh OTP from the worker/provider.'
    };
  }

  // Max attempts check
  if (record.attempts >= MAX_ATTEMPTS) {
    return {
      success: false,
      error: 'MAX_ATTEMPTS_EXCEEDED',
      message: 'Too many incorrect attempts (maximum 3). A new OTP must be generated for security.'
    };
  }

  // OTP match validation
  if (record.otp !== enteredOtp.toString().trim()) {
    record.attempts += 1;
    const remaining = MAX_ATTEMPTS - record.attempts;
    return {
      success: false,
      error: 'INVALID_OTP',
      message: `Incorrect OTP entered. Please verify with the worker/provider. (${remaining} attempts remaining before code reset).`,
      attemptsRemaining: remaining
    };
  }

  // OTP Matches! Mark verified (single-use)
  record.isVerified = true;
  record.verifiedAt = new Date().toISOString();

  const newStatus = contextType === 'JOB' 
    ? 'VERIFIED - WORK STARTED' 
    : 'VERIFIED - SERVICE STARTED';

  return {
    success: true,
    message: `Physical meeting verified successfully! Status updated to: ${newStatus}`,
    status: newStatus,
    verifiedAt: record.verifiedAt,
    contextId,
    holderUserId,
    verifierUserId: record.verifierUserId
  };
}

/**
 * Resend / Refresh OTP if expired or locked out
 */
function resendMeetingOtp(contextType, contextId, holderUserId, verifierUserId) {
  const storeKey = `${contextType}_${contextId}_${holderUserId}`;
  otpStore.delete(storeKey);
  return generateMeetingOtp(contextType, contextId, holderUserId, verifierUserId);
}

module.exports = {
  generateMeetingOtp,
  verifyMeetingOtp,
  resendMeetingOtp,
  otpStore
};

