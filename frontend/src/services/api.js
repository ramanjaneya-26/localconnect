/**
 * LocalConnect - 100% Frontend-Only Local Storage & Demo Service Layer
 * Zero /api calls, zero fetch() calls.
 */

const DEMO_USERS_KEY = 'localconnect_demo_users';
const LOCAL_JOBS_KEY = 'localconnect_local_jobs';
const LOCAL_MESSAGES_KEY = 'localconnect_local_messages';
const LOCAL_ADMIN_CONFIG_KEY = 'localconnect_admin_config';

const DEFAULT_DEMO_USERS = [
  {
    id: 'usr_manjunath',
    fullName: 'Manjunath Gowda',
    mobileNumber: '9845011111',
    gender: 'Male',
    preferredLanguage: 'en',
    roles: ['WORKER'],
    activeRole: 'WORKER',
    workerType: 'gig',
    currentLocation: { address: 'Koramangala 4th Block, Bengaluru', latitude: 12.9352, longitude: 77.6245 },
    profilePhoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&fit=crop&q=80'
  },
  {
    id: 'usr_rajesh_builder',
    fullName: 'Rajesh Kumar',
    mobileNumber: '9845022222',
    gender: 'Male',
    preferredLanguage: 'en',
    roles: ['EMPLOYER'],
    activeRole: 'EMPLOYER',
    currentLocation: { address: 'Indiranagar 100ft Road, Bengaluru', latitude: 12.9784, longitude: 77.6408 },
    profilePhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&fit=crop&q=80'
  },
  {
    id: 'usr_anitha_home',
    fullName: 'Anitha Rao',
    mobileNumber: '9845033333',
    gender: 'Female',
    preferredLanguage: 'en',
    roles: ['CUSTOMER'],
    activeRole: 'CUSTOMER',
    currentLocation: { address: 'HSR Layout Sector 2, Bengaluru', latitude: 12.9121, longitude: 77.6446 },
    profilePhoto: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&fit=crop&q=80'
  },
  {
    id: 'usr_suresh_electric',
    fullName: 'Suresh Babu',
    mobileNumber: '9845044444',
    gender: 'Male',
    preferredLanguage: 'en',
    roles: ['SERVICE_PROVIDER'],
    activeRole: 'SERVICE_PROVIDER',
    workerType: 'service_provider',
    currentLocation: { address: 'Jayanagar 4th Block, Bengaluru', latitude: 12.9308, longitude: 77.5838 },
    profilePhoto: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&fit=crop&q=80'
  }
];

function readJson(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function getLocalDemoUsers() {
  const stored = readJson(DEMO_USERS_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  writeJson(DEMO_USERS_KEY, DEFAULT_DEMO_USERS);
  return DEFAULT_DEMO_USERS;
}

export function upsertLocalDemoUser(user) {
  const users = getLocalDemoUsers();
  const idx = users.findIndex((u) => u.id === user.id || (user.mobileNumber && u.mobileNumber === user.mobileNumber));
  const updated = idx >= 0 ? { ...users[idx], ...user } : { ...user, id: user.id || `usr_${Date.now()}` };
  if (idx >= 0) users[idx] = updated;
  else users.push(updated);
  writeJson(DEMO_USERS_KEY, users);
  return updated;
}

export const api = {
  // Auth & Roles (localStorage-only)
  sendMobileOtp: async () => ({ success: true, otp: '123456' }),
  verifyMobileOtp: async (_mobileNumber, otp) => ({ verified: otp === '123456' || otp === '000000' }),
  registerCommon: async (data) => {
    const user = upsertLocalDemoUser({
      id: data.firebaseUid || data.id || `usr_${data.mobileNumber || Date.now()}`,
      ...data,
      roles: data.roles || [],
      activeRole: data.activeRole || null
    });
    return { user };
  },
  registerRole: async ({ userId, role, roleDetails }) => {
    const users = getLocalDemoUsers();
    const existing = users.find((u) => u.id === userId) || { id: userId, roles: [] };
    const nextRoles = Array.isArray(existing.roles) && existing.roles.includes(role) ? existing.roles : [...(existing.roles || []), role];
    const user = upsertLocalDemoUser({
      ...existing,
      roles: nextRoles,
      activeRole: role,
      workerType: roleDetails?.workerType || existing.workerType || null
    });
    return { user };
  },
  switchRole: async (userId, targetRole) => {
    const users = getLocalDemoUsers();
    const existing = users.find((u) => u.id === userId) || { id: userId, roles: [] };
    const nextRoles = Array.isArray(existing.roles) && existing.roles.includes(targetRole) ? existing.roles : [...(existing.roles || []), targetRole];
    const user = upsertLocalDemoUser({ ...existing, roles: nextRoles, activeRole: targetRole });
    return { user };
  },
  getCurrentUser: async (userId) => {
    const users = getLocalDemoUsers();
    const user = users.find((u) => u.id === userId) || users[0] || null;
    return { user };
  },
  getDemoUsers: async () => ({ users: getLocalDemoUsers() }),

  // Workers
  getNearbyJobs: async () => ({ jobs: readJson(LOCAL_JOBS_KEY, []) }),
  getAllJobsFeed: async () => ({ jobs: readJson(LOCAL_JOBS_KEY, []) }),
  applyForJob: async () => ({ success: true }),
  getWorkerMyJobs: async () => ({ confirmed: [], inProgress: [], completed: [], totalEarnings: 0 }),
  toggleWorkerAvailability: async (_workerId, status) => ({ status }),

  // Employers
  postJob: async (data) => {
    const jobs = readJson(LOCAL_JOBS_KEY, []);
    const newJob = { id: `job_${Date.now()}`, status: 'OPEN', applicants: [], ...data };
    writeJson(LOCAL_JOBS_KEY, [newJob, ...jobs]);
    return { job: newJob };
  },
  getEmployerMyJobs: async (employerId) => {
    const jobs = readJson(LOCAL_JOBS_KEY, []).filter((j) => !employerId || j.employerId === employerId);
    return { jobs };
  },
  deleteJob: async (jobId, employerId) => {
    const jobs = readJson(LOCAL_JOBS_KEY, []);
    const target = jobs.find((j) => String(j.id) === String(jobId) || String(j.postId) === String(jobId));
    if (target && employerId && target.employerId && String(target.employerId) !== String(employerId)) {
      throw new Error('You can only delete your own jobs.');
    }
    const remaining = jobs.filter((j) => String(j.id) !== String(jobId) && String(j.postId) !== String(jobId));
    writeJson(LOCAL_JOBS_KEY, remaining);
    return { deleted: true };
  },
  closeJob: async (jobId, employerId) => {
    const jobs = readJson(LOCAL_JOBS_KEY, []);
    const updated = jobs.map((j) => {
      if (String(j.id) === String(jobId) || String(j.postId) === String(jobId)) {
        if (employerId && j.employerId && String(j.employerId) !== String(employerId)) {
          throw new Error('You can only close your own jobs.');
        }
        return { ...j, status: 'CLOSED' };
      }
      return j;
    });
    writeJson(LOCAL_JOBS_KEY, updated);
    return { closed: true };
  },
  getJobApplicants: async () => ({ applicants: [] }),
  confirmWorkerForJob: async () => ({ success: true }),

  // Customers & Service Providers
  getNearbyProviders: async () => ({ providers: [] }),
  requestService: async (data) => ({ request: { id: `srv_${Date.now()}`, ...data } }),
  getCustomerMyRequests: async () => ({ requests: [] }),
  confirmQuotation: async () => ({ success: true }),
  getProviderRequests: async () => ({ requests: [] }),
  submitQuotation: async () => ({ success: true }),
  getProviderMyServices: async () => ({ confirmed: [], active: [], completed: [] }),

  // Physical Meeting OTP
  getMeetingOtpView: async () => ({ otp: '4829', expiresInMinutes: 30 }),
  verifyMeetingOtp: async () => ({ success: true, status: 'VERIFIED_WORK_STARTED', message: 'Meeting verified!' }),
  resendMeetingOtp: async () => ({ otp: '4829' }),

  // Completion
  completeJob: async () => ({ success: true }),
  completeService: async () => ({ success: true }),

  // Payments
  getPaymentConfig: async () => ({ commissionPercent: 5 }),
  createPaymentOrder: async ({ amount }) => {
    const commissionPercent = readJson(LOCAL_ADMIN_CONFIG_KEY, { platformCommissionPercent: 5 }).platformCommissionPercent || 5;
    const platformFee = Math.round((Number(amount || 0) * commissionPercent) / 100);
    return {
      order: { id: `order_${Date.now()}`, amount },
      breakdown: {
        totalAmount: Number(amount || 0),
        commissionPercent,
        platformFee,
        netPayeeAmount: Number(amount || 0) - platformFee
      }
    };
  },
  verifyPayment: async ({ amount }) => ({
    payment: {
      id: `pay_${Date.now()}`,
      amount,
      breakdown: { platformFee: Math.round(Number(amount || 0) * 0.05), netPayeeAmount: Math.round(Number(amount || 0) * 0.95) }
    }
  }),
  getPaymentHistory: async () => ({ payments: [] }),
  processRefund: async () => ({ success: true }),

  // Chat
  getMessages: async (contextId) => ({
    messages: readJson(`${LOCAL_MESSAGES_KEY}_${contextId || 'default'}`, [])
  }),
  sendMessage: async (data) => {
    const key = `${LOCAL_MESSAGES_KEY}_${data.contextId || 'default'}`;
    const list = readJson(key, []);
    const msg = { id: `msg_${Date.now()}`, timestamp: new Date().toISOString(), ...data };
    writeJson(key, [...list, msg]);
    return { message: msg };
  },

  // Reviews & Notifications
  submitReview: async () => ({ success: true }),
  getUserReviews: async () => ({ reviews: [] }),
  getNotifications: async () => ({ notifications: [] }),
  markNotificationRead: async () => ({ success: true }),

  // Admin
  getAdminStats: async () => {
    const users = getLocalDemoUsers();
    return {
      finance: { totalPayments: 0, totalPlatformFees: 0 },
      users: {
        workers: users.filter((u) => u.roles?.includes('WORKER')).length,
        employers: users.filter((u) => u.roles?.includes('EMPLOYER')).length,
        customers: users.filter((u) => u.roles?.includes('CUSTOMER')).length,
        providers: users.filter((u) => u.roles?.includes('SERVICE_PROVIDER')).length
      },
      jobs: { active: 0, completed: 0 },
      services: { active: 0, completed: 0 }
    };
  },
  getAdminUsers: async () => ({ users: getLocalDemoUsers() }),
  toggleSuspendUser: async (userId) => {
    const users = getLocalDemoUsers().map((u) => (u.id === userId ? { ...u, isSuspended: !u.isSuspended } : u));
    writeJson(DEMO_USERS_KEY, users);
    return { success: true };
  },
  getAdminConfig: async () => ({
    config: readJson(LOCAL_ADMIN_CONFIG_KEY, { platformCommissionPercent: 5, jobPostingFee: 49, monthlyWorkerSubscription: 199 })
  }),
  updateAdminConfig: async (data) => {
    writeJson(LOCAL_ADMIN_CONFIG_KEY, data);
    return { config: data };
  },
  getCategories: async () => ({ categories: [] }),
  getHealth: async () => ({ status: 'ok', mode: 'frontend-only' })
};
