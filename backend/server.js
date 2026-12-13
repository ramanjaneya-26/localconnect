/**
 * LocalConnect - Master Backend Server
 * Complete REST API & Real-Time Business Logic Engine
 * Target: Bengaluru, Karnataka, India
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const { getDb, saveDatabase } = require('./db');
const geoService = require('./services/geoService');
const workerCountService = require('./services/workerCountService');
const otpService = require('./services/otpService');
const paymentService = require('./services/paymentService');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Helper to find user
function findUser(userId) {
  const db = getDb();
  return db.users.find(u => u.id === userId);
}

/* ==========================================================================
   1. AUTHENTICATION & MULTI-ROLE MANAGEMENT
   ========================================================================== */

// Simulated Mobile OTP Send
app.post('/api/auth/send-otp', (req, res) => {
  const { mobileNumber } = req.body;
  if (!mobileNumber || mobileNumber.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number' });
  }

  // In test/demo environment, we use 123456 (or 1234)
  const otp = '123456';
  return res.json({
    success: true,
    message: `OTP sent to +91 ${mobileNumber}. (For demo, use OTP: 123456)`,
    demoOtp: otp
  });
});

// Verify Mobile OTP
app.post('/api/auth/verify-otp', (req, res) => {
  const { mobileNumber, otp } = req.body;
  if (otp === '123456' || otp === '1234' || (typeof otp === 'string' && (otp.length === 6 || otp.length === 4))) {
    return res.json({
      success: true,
      verified: true,
      mobileNumber
    });
  }
  return res.status(400).json({ error: 'Invalid OTP. Please check and re-enter.' });
});

// Step 1: Common Registration for Everyone
app.post('/api/auth/register-common', (req, res) => {
  const {
    fullName,
    mobileNumber,
    gender = 'Male',
    profilePhoto,
    currentLocation,
    preferredLanguage = 'kn'
  } = req.body;

  if (!fullName || !mobileNumber) {
    return res.status(400).json({ error: 'Full name and mobile number are required.' });
  }

  const db = getDb();
  let user = db.users.find(u => u.mobileNumber === mobileNumber);

  const defaultLoc = {
    address: 'Koramangala, Bengaluru',
    latitude: 12.9352,
    longitude: 77.6245
  };

  if (user) {
    // Update existing user without losing data
    user.fullName = fullName;
    user.gender = gender || user.gender || 'Male';
    user.profilePhoto = profilePhoto || user.profilePhoto;
    user.preferredLanguage = preferredLanguage || user.preferredLanguage;
    user.currentLocation = currentLocation || user.currentLocation || defaultLoc;
    user.isMobileVerified = true;
  } else {
    // Create new user
    user = {
      id: `usr_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      fullName,
      mobileNumber,
      gender: gender || 'Male',
      profilePhoto: profilePhoto || '',
      preferredLanguage,
      isMobileVerified: true,
      currentLocation: currentLocation || defaultLoc,
      roles: [],
      activeRole: null,
      isSuspended: false,
      createdAt: new Date().toISOString()
    };
    db.users.push(user);
  }

  saveDatabase();
  return res.json({ success: true, user });
});

// Step 2: Role-Specific Registration (Worker, Employer, Customer, Service Provider)
// Adds role to existing user account without duplicate account!
app.post('/api/auth/register-role', (req, res) => {
  const { userId, role, roleDetails } = req.body;
  const db = getDb();
  const user = findUser(userId);

  if (!user) {
    return res.status(404).json({ error: 'User account not found.' });
  }

  const validRoles = ['WORKER', 'EMPLOYER', 'CUSTOMER', 'SERVICE_PROVIDER'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ error: 'Invalid user role selected.' });
  }

  if (!user.roles.includes(role)) {
    user.roles.push(role);
  }
  user.activeRole = role;
  if (roleDetails?.workerType) {
    user.workerType = roleDetails.workerType;
  }

  // Save role-specific details
  if (role === 'WORKER') {
    let p = db.workerProfiles.find(wp => wp.userId === userId);
    if (!p) {
      p = {
        userId,
        workerType: roleDetails.workerType || 'gig',
        workCategories: roleDetails.workCategories || ['General work'],
        skills: roleDetails.skills || [],
        experienceYears: parseInt(roleDetails.experienceYears, 10) || 1,
        expectedMinDailyWage: parseInt(roleDetails.expectedMinDailyWage, 10) || 800,
        availableWorkingHours: roleDetails.availableWorkingHours || '8:00 AM - 6:00 PM',
        availabilityStatus: 'AVAILABLE',
        workPhotos: roleDetails.workPhotos || [],
        statistics: {
          totalJobsShown: 0,
          totalJobsAccepted: 0,
          totalJobsCompleted: 0,
          totalCancellations: 0,
          lastMinuteCancellations: 0,
          reliabilityScore: 5.0
        }
      };
      db.workerProfiles.push(p);
    } else {
      Object.assign(p, roleDetails);
    }
  } else if (role === 'EMPLOYER') {
    let p = db.employerProfiles.find(ep => ep.userId === userId);
    if (!p) {
      p = {
        userId,
        businessName: roleDetails.businessName || user.fullName,
        businessType: roleDetails.businessType || 'Individual Employer',
        businessLocation: roleDetails.businessLocation || user.currentLocation?.address || 'Bengaluru',
        businessDescription: roleDetails.businessDescription || '',
        contactPerson: roleDetails.contactPerson || user.fullName,
        verifiedBusiness: true
      };
      db.employerProfiles.push(p);
    } else {
      Object.assign(p, roleDetails);
    }
  } else if (role === 'CUSTOMER') {
    let p = db.customerProfiles.find(cp => cp.userId === userId);
    if (!p) {
      p = {
        userId,
        serviceInterests: roleDetails.serviceInterests || [],
        preferredServiceLocation: roleDetails.preferredServiceLocation || user.currentLocation?.address || 'Bengaluru',
        specialInstructions: roleDetails.specialInstructions || ''
      };
      db.customerProfiles.push(p);
    } else {
      Object.assign(p, roleDetails);
    }
  } else if (role === 'SERVICE_PROVIDER') {
    let p = db.serviceProviderProfiles.find(sp => sp.userId === userId);
    if (!p) {
      p = {
        userId,
        workerType: roleDetails.workerType || 'service_provider',
        servicesOffered: roleDetails.servicesOffered || [],
        skills: roleDetails.skills || [],
        experienceYears: parseInt(roleDetails.experienceYears, 10) || 1,
        minVisitingCharge: parseInt(roleDetails.minVisitingCharge, 10) || 200,
        serviceCoverageRadiusKm: 20,
        availabilityStatus: 'AVAILABLE',
        workPhotos: roleDetails.workPhotos || [],
        rating: 5.0,
        totalServicesCompleted: 0
      };
      db.serviceProviderProfiles.push(p);
    } else {
      Object.assign(p, roleDetails);
    }
  }

  saveDatabase();
  return res.json({ success: true, user, role });
});

// Switch Active Role
app.post('/api/auth/switch-role', (req, res) => {
  const { userId, targetRole } = req.body;
  const user = findUser(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (targetRole === 'ADMIN' && user.roles.includes('ADMIN')) {
    user.activeRole = 'ADMIN';
  } else if (user.roles.includes(targetRole)) {
    user.activeRole = targetRole;
  } else {
    return res.status(400).json({ error: 'Role not registered for this account. Please complete registration for this role.' });
  }

  saveDatabase();
  return res.json({ success: true, user });
});

// Get Current User with all role profiles
app.get(['/api/auth/current-user', '/api/profile', '/profile'], (req, res) => {
  const userId = req.query.userId;
  const db = getDb();
  let user = null;

  if (userId) {
    user = findUser(userId);
  }
  if (!user && db.users.length > 0) {
    user = db.users[0]; // fallback default
  }

  if (!user) {
    return res.status(404).json({ error: 'No user registered yet.' });
  }

  const workerProfile = db.workerProfiles.find(p => p.userId === user.id) || null;
  const employerProfile = db.employerProfiles.find(p => p.userId === user.id) || null;
  const customerProfile = db.customerProfiles.find(p => p.userId === user.id) || null;
  const providerProfile = db.serviceProviderProfiles.find(p => p.userId === user.id) || null;
  const completedCount = getUserCompletedCount(user.id);

  return res.json({
    user: { ...user, completedCount, isNewUser: completedCount < 15 },
    completedCount,
    isNewUser: completedCount < 15,
    profile: {
      fullName: user.fullName,
      mobileNumber: user.mobileNumber,
      gender: user.gender,
      profilePhoto: user.profilePhoto || '',
      currentLocation: user.currentLocation || null,
      preferredLanguage: user.preferredLanguage || 'en',
      completedCount,
      isNewUser: completedCount < 15
    },
    workerProfile,
    employerProfile,
    customerProfile,
    providerProfile
  });
});

// Smart Role Switch: Add missing role profile without overwriting common fields
app.post(['/api/user/add-role', '/user/add-role'], (req, res) => {
  const { userId, newRole, employerProfile, workerProfile, serviceProviderProfile } = req.body;
  const db = getDb();
  const user = findUser(userId);

  if (!user) {
    return res.status(404).json({ error: 'User account not found.' });
  }

  const validRoles = ['WORKER', 'EMPLOYER', 'CUSTOMER', 'SERVICE_PROVIDER'];
  if (!validRoles.includes(newRole)) {
    return res.status(400).json({ error: 'Invalid role selected.' });
  }

  if (!Array.isArray(user.roles)) user.roles = [];
  if (!user.roles.includes(newRole)) {
    user.roles.push(newRole);
  }
  user.activeRole = newRole;

  if (newRole === 'EMPLOYER' && employerProfile) {
    let ep = db.employerProfiles.find(p => p.userId === user.id);
    if (!ep) {
      ep = { userId: user.id };
      db.employerProfiles.push(ep);
    }
    Object.assign(ep, {
      organisationName: employerProfile.companyName || employerProfile.organisationName || user.fullName,
      companyName: employerProfile.companyName || employerProfile.organisationName || user.fullName,
      hiringWorkTypes: Array.isArray(employerProfile.hiringWorkTypes) ? employerProfile.hiringWorkTypes : [],
      typicalWorkersNeeded: Number(employerProfile.typicalWorkersNeeded || 1),
      hiringLocation: employerProfile.hiringLocation || employerProfile.location || user.currentLocation?.address || '',
      businessAddress: employerProfile.businessAddress || '',
      gstProof: employerProfile.gstProof || ''
    });
  } else if (newRole === 'WORKER' && workerProfile) {
    let wp = db.workerProfiles.find(p => p.userId === user.id);
    if (!wp) {
      wp = { userId: user.id };
      db.workerProfiles.push(wp);
    }
    Object.assign(wp, {
      education: workerProfile.education || '',
      experience: workerProfile.experience || '',
      skills: Array.isArray(workerProfile.skills) ? workerProfile.skills : [],
      preferredJobType: workerProfile.preferredJobType || 'gig',
      expectedSalary: workerProfile.expectedSalary || '',
      availability: workerProfile.availability || 'Immediate'
    });
  } else if (newRole === 'SERVICE_PROVIDER' && serviceProviderProfile) {
    let sp = db.serviceProviderProfiles.find(p => p.userId === user.id);
    if (!sp) {
      sp = { userId: user.id };
      db.serviceProviderProfiles.push(sp);
    }
    Object.assign(sp, serviceProviderProfile);
  }

  saveDatabase();
  return res.json({
    success: true,
    user,
    workerProfile: db.workerProfiles.find(p => p.userId === user.id) || null,
    employerProfile: db.employerProfiles.find(p => p.userId === user.id) || null
  });
});

// Fast Demo User Selector
app.get('/api/auth/demo-users', (req, res) => {
  const db = getDb();
  return res.json({ users: db.users });
});

/* ==========================================================================
   2. WORKER WORKFLOW (Nearby Jobs, Apply, Status)
   ========================================================================== */

// View Nearby Jobs (GPS matching <= 20 km in Bengaluru)
app.get('/api/workers/nearby-jobs', (req, res) => {
  const { workerId, category } = req.query;
  const db = getDb();
  const worker = findUser(workerId) || db.users.find(u => u.roles.includes('WORKER'));

  const userLat = worker?.currentLocation?.latitude || 12.9352;
  const userLon = worker?.currentLocation?.longitude || 77.6245;

  let activeJobs = db.jobPostings.filter(j => !isJobFilled(j));

  if (category && category !== 'All') {
    activeJobs = activeJobs.filter(j => j.workCategory === category);
  }

  // Filter within 20km and compute distance
  const nearbyJobs = geoService.filterWithinRadius(activeJobs, userLat, userLon, 20);

  // Check if current worker has already applied & attach Employer photo/name/distance
  const decorated = nearbyJobs.map(job => {
    const hasApplied = job.applicants?.some(a => a.workerId === worker?.id);
    const isConfirmed = job.confirmedWorkerIds?.includes(worker?.id);
    return enrichJobWithEmployerAndDistance(job, userLat, userLon, { hasApplied, isConfirmed });
  });

  return res.json({
    userLocation: { latitude: userLat, longitude: userLon, address: worker?.currentLocation?.address },
    radiusKm: 20,
    totalFound: decorated.length,
    jobs: decorated
  });
});

// Unified Jobs & Service Requests feed for role-filtered Jobs List page (excludes FILLED)
app.get('/api/jobs/all', (req, res) => {
  const { userId } = req.query;
  const db = getDb();
  const viewer = userId ? findUser(userId) : null;
  const userLat = viewer?.currentLocation?.latitude || 12.9352;
  const userLon = viewer?.currentLocation?.longitude || 77.6245;
  const activeJobs = db.jobPostings
    .filter((job) => !isJobFilled(job))
    .map((job) =>
      enrichJobWithEmployerAndDistance(job, userLat, userLon, {
        ...normalizeJobCounts(job),
        hasApplied: userId ? job.applicants?.some((a) => a.workerId === userId) : false,
        isConfirmed: userId ? job.confirmedWorkerIds?.includes(userId) : false
      })
    );
  const serviceRequests = db.serviceRequests || [];
  return res.json({ jobs: activeJobs, serviceRequests });
});

app.get(['/api/jobs', '/api/jobs/open'], (req, res) => {
  const { userId } = req.query;
  const db = getDb();
  const viewer = userId ? findUser(userId) : null;
  const userLat = viewer?.currentLocation?.latitude || 12.9352;
  const userLon = viewer?.currentLocation?.longitude || 77.6245;
  const openJobs = db.jobPostings
    .filter((job) => !isJobFilled(job))
    .map((job) => enrichJobWithEmployerAndDistance(job, userLat, userLon, normalizeJobCounts(job)));
  return res.json({ jobs: openJobs });
});

function getUserCompletedCount(userId) {
  const db = getDb();
  const user = findUser(userId);
  if (!user) return 0;
  const wp = db.workerProfiles.find(p => p.userId === user.id);
  const sp = db.serviceProviderProfiles.find(p => p.userId === user.id);
  const completedFromJobs = db.jobPostings.filter(
    j =>
      String(j.status || '').toUpperCase() === 'COMPLETED' &&
      (j.confirmedWorkerIds?.includes(user.id) ||
        j.applicants?.some(a => a.workerId === user.id && (a.workerMarkedComplete || a.status === 'COMPLETED')))
  ).length;
  const employerHiresCompleted = db.jobPostings.filter(
    j => j.employerId === user.id && String(j.status || '').toUpperCase() === 'COMPLETED'
  ).length;
  return Math.max(
    0,
    Number(user.completedCount ?? 0),
    Number(wp?.statistics?.totalCompleted ?? 0),
    Number(sp?.totalServicesCompleted ?? 0),
    completedFromJobs,
    user.roles?.includes('EMPLOYER') ? employerHiresCompleted : 0
  );
}

function enrichJobWithEmployerAndDistance(job, workerLat, workerLon, extra = {}) {
  const emp = findUser(job.employerId);
  const empCompleted = emp ? getUserCompletedCount(emp.id) : Number(job.employerCompletedCount || 0);
  const empPhone = String(job.employerPhone || emp?.mobileNumber || '');
  const maskedPhone = empPhone.length >= 4 ? `******${empPhone.slice(-4)}` : empPhone;
  const empName =
    job.organisationName ||
    job.employerName ||
    emp?.fullName ||
    (maskedPhone ? `Employer (${maskedPhone})` : 'Employer');
  const jobLat = job.latitude ?? emp?.currentLocation?.latitude ?? null;
  const jobLon = job.longitude ?? emp?.currentLocation?.longitude ?? null;
  const distanceKm =
    jobLat && jobLon && workerLat && workerLon
      ? geoService.calculateDistanceKm(workerLat, workerLon, jobLat, jobLon)
      : job.distanceKm ?? null;
  return {
    ...job,
    ...extra,
    employerName: empName,
    employerPhoto: job.employerPhoto || emp?.profilePhoto || '',
    employerCompletedCount: empCompleted,
    isNewUser: empCompleted < 15,
    latitude: jobLat,
    longitude: jobLon,
    distanceKm
  };
}

function recalculateAllUsersCompletedCount() {
  const db = getDb();
  let updated = 0;
  for (const user of db.users || []) {
    const count = getUserCompletedCount(user.id);
    if (user.completedCount !== count || user.isNewUser !== (count < 15)) {
      user.completedCount = count;
      user.isNewUser = count < 15;
      updated++;
    }
  }
  if (updated > 0) saveDatabase();
}

function normalizeJobCounts(job) {
  const requiredWorkers = Math.max(
    1,
    Number(
      job?.requiredWorkers ??
        job?.workersRequired ??
        job?.required ??
        job?.workersNeeded ??
        job?.totalWorkers ??
        1
    )
  );
  const acceptedCount = Math.max(
    0,
    Number(
      job?.acceptedCount ??
        job?.confirmedWorkers ??
        job?.workersAccepted ??
        job?.accepted ??
        0
    )
  );
  return { requiredWorkers, acceptedCount };
}

function isJobFilled(job) {
  const { requiredWorkers, acceptedCount } = normalizeJobCounts(job);
  const statusUpper = String(job?.status || '').toUpperCase();
  return (
    acceptedCount >= requiredWorkers ||
    statusUpper === 'FILLED' ||
    statusUpper === 'CLOSED' ||
    statusUpper === 'COMPLETED'
  );
}

function migrateFilledJobs() {
  const db = getDb();
  let migrated = 0;
  (db.jobPostings || []).forEach((job) => {
    const { requiredWorkers, acceptedCount } = normalizeJobCounts(job);
    job.requiredWorkers = requiredWorkers;
    job.acceptedCount = acceptedCount;
    job.confirmedWorkers = acceptedCount;
    job.remainingWorkers = Math.max(0, requiredWorkers - acceptedCount);
    if (acceptedCount >= requiredWorkers && String(job.status || '').toUpperCase() !== 'COMPLETED') {
      if (job.status !== 'FILLED') {
        job.status = 'FILLED';
        migrated++;
      }
    }
  });
  if (migrated > 0) {
    saveDatabase();
  }
  console.log(`[Migration] Checked ${(db.jobPostings || []).length} jobs; marked ${migrated} filled jobs as FILLED.`);
}

// Worker Applies for a Job
app.post('/api/workers/apply', (req, res) => {
  const { workerId, jobId } = req.body;
  const db = getDb();
  const job = db.jobPostings.find(j => j.id === jobId);

  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (isJobFilled(job)) {
    return res.status(400).json({ error: 'Job already filled' });
  }

  job.applicants = job.applicants || [];
  if (job.applicants.some(a => a.workerId === workerId)) {
    return res.status(400).json({ error: 'You have already applied for this job.' });
  }

  job.applicants.push({
    workerId,
    status: 'APPLIED',
    appliedAt: new Date().toISOString()
  });

  if (job.status === 'POSTED') {
    job.status = 'APPLICATIONS_RECEIVED';
  }

  // Notify employer
  const worker = findUser(workerId);
  db.notifications.push({
    id: `notif_${Date.now()}`,
    userId: job.employerId,
    title: 'ಹೊಸ ಅರ್ಜಿ (New Job Applicant)',
    message: `${worker?.fullName || 'A worker'} applied for "${job.title}".`,
    type: 'JOB_APPLICATION',
    isRead: false,
    createdAt: new Date().toISOString()
  });

  saveDatabase();
  return res.json({ success: true, message: 'Application submitted successfully!', job });
});

// Worker My Jobs (Confirmed, Current, Completed, Cancelled + Earnings)
app.get('/api/workers/my-jobs', (req, res) => {
  const { workerId } = req.query;
  const db = getDb();

  const myConfirmed = db.jobPostings.filter(j => j.confirmedWorkerIds?.includes(workerId));
  const myApplied = db.jobPostings.filter(j => 
    j.applicants?.some(a => a.workerId === workerId && a.status === 'APPLIED')
  );

  // Group by status
  const confirmed = myConfirmed.filter(j => 
    ['CONFIRMED', 'AWAITING_MEETING_VERIFICATION'].includes(j.status)
  );
  const inProgress = myConfirmed.filter(j => 
    ['VERIFIED_WORK_STARTED', 'IN_PROGRESS', 'COMPLETION_PENDING'].includes(j.status)
  );
  const completed = myConfirmed.filter(j => j.status === 'COMPLETED');
  const cancelled = myConfirmed.filter(j => j.status === 'CANCELLED');

  // Calculate earnings from completed jobs & payments
  const workerPayments = db.payments.filter(p => p.payeeUserId === workerId && p.status === 'PAID');
  const totalEarnings = workerPayments.reduce((acc, p) => acc + (p.breakdown?.netPayeeAmount || p.amount), 0);

  return res.json({
    applied: myApplied,
    confirmed,
    inProgress,
    completed,
    cancelled,
    totalEarnings,
    payments: workerPayments
  });
});

// Worker Availability Toggle
app.post('/api/workers/toggle-availability', (req, res) => {
  const { workerId, status } = req.body;
  const db = getDb();
  const profile = db.workerProfiles.find(p => p.userId === workerId);
  if (!profile) return res.status(404).json({ error: 'Worker profile not found' });

  profile.availabilityStatus = status; // 'AVAILABLE' or 'BUSY'
  saveDatabase();
  return res.json({ success: true, availabilityStatus: profile.availabilityStatus });
});

/* ==========================================================================
   3. EMPLOYER WORKFLOW (Post Job, Requirement Management, Confirm)
   ========================================================================== */

// Post a New Job
app.post('/api/employers/jobs', (req, res) => {
  const {
    employerId,
    workCategory,
    title,
    description,
    workplaceAddress,
    latitude,
    longitude,
    photos = [],
    requiredWorkers = 1,
    wagePerWorker,
    workDate,
    startTime,
    endTime,
    paymentType,
    salaryType,
    employmentType,
    educationReq,
    experienceReq,
    contact,
    collection,
    jobType
  } = req.body;

  if (!title || !wagePerWorker || !requiredWorkers) {
    return res.status(400).json({ error: 'Title, wage per worker, and required worker count are required.' });
  }

  const db = getDb();
  const employer = findUser(employerId);
  const employerProf = db.employerProfiles.find(p => p.userId === employerId);

  const initialReq = workerCountService.initializeWorkerRequirement(requiredWorkers);

  const resolvedJobType =
    jobType ||
    (collection === 'gigs' || paymentType ? 'gig' :
      (collection === 'jobs' || employmentType || salaryType ? 'part_full_time' : 'gig'));

  const newJob = {
    id: `job_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    employerId,
    employerName: employerProf?.businessName || employer?.fullName || 'Employer',
    workCategory: workCategory || 'General work',
    title,
    description: description || '',
    workplaceAddress: workplaceAddress || employer?.currentLocation?.address || 'Bengaluru',
    latitude: latitude || employer?.currentLocation?.latitude || 12.9716,
    longitude: longitude || employer?.currentLocation?.longitude || 77.5946,
    photos,
    requiredWorkers: initialReq.requiredWorkers,
    confirmedWorkers: initialReq.confirmedWorkers,
    remainingWorkers: initialReq.remainingWorkers,
    confirmedWorkerIds: initialReq.confirmedWorkerIds,
    wagePerWorker: parseInt(wagePerWorker, 10),
    workDate: workDate || new Date().toISOString().split('T')[0],
    startTime: startTime || '09:00 AM',
    endTime: endTime || '06:00 PM',
    paymentType: paymentType || null,
    salaryType: salaryType || null,
    employmentType: employmentType || null,
    educationReq: educationReq || null,
    experienceReq: experienceReq || null,
    contact: contact || null,
    collection: collection || (resolvedJobType === 'gig' ? 'gigs' : 'jobs'),
    jobType: resolvedJobType,
    status: 'POSTED',
    applicants: [],
    createdAt: new Date().toISOString()
  };

  db.jobPostings.unshift(newJob);
  saveDatabase();

  return res.json({ success: true, job: newJob });
});

// Employer's Active & Past Job Postings
app.get('/api/employers/my-jobs', (req, res) => {
  const { employerId } = req.query;
  const db = getDb();

  const myJobs = db.jobPostings.filter(j => j.employerId === employerId);
  return res.json({ jobs: myJobs });
});

// View Applicants for a Job (with Recommendation Ranking Algorithm)
app.get(['/api/employers/jobs/:id/applicants', '/api/jobs/:id/applicants'], (req, res) => {
  const jobId = req.params.id;
  const db = getDb();
  const job = db.jobPostings.find(j => j.id === jobId);

  if (!job) return res.status(404).json({ error: 'Job not found' });

  // Gather applicants
  const applicantIds = (job.applicants || []).map(a => a.workerId);
  const rawWorkers = db.users
    .filter(u => applicantIds.includes(u.id))
    .map(u => {
      const wp = db.workerProfiles.find(p => p.userId === u.id);
      const appRecord = job.applicants.find(a => a.workerId === u.id);
      const completedCount = getUserCompletedCount(u.id);
      return {
        ...u,
        workCategories: wp?.workCategories || [],
        skills: wp?.skills || [],
        experienceYears: wp?.experienceYears || 1,
        expectedMinDailyWage: wp?.expectedMinDailyWage || 800,
        availabilityStatus: wp?.availabilityStatus || 'AVAILABLE',
        statistics: wp?.statistics,
        completedCount,
        isNewUser: completedCount < 15,
        applicationStatus: appRecord?.status || 'APPLIED',
        appliedAt: appRecord?.appliedAt
      };
    });

  // Rank applicants based on Distance, Reliability, Completed Jobs, Cancellation History
  const ranked = geoService.rankWorkers(rawWorkers, job.latitude, job.longitude);

  return res.json({
    job,
    remainingWorkers: job.remainingWorkers,
    confirmedWorkers: job.confirmedWorkers,
    requiredWorkers: job.requiredWorkers,
    applicants: ranked
  });
});

// Confirm an Applicant (Strict Automatic Worker Count Arithmetic)
app.post('/api/employers/jobs/:id/confirm-worker', (req, res) => {
  const jobId = req.params.id;
  const { workerId } = req.body;
  const db = getDb();
  const job = db.jobPostings.find(j => j.id === jobId);

  if (!job) return res.status(404).json({ error: 'Job not found' });

  try {
    // Uses workerCountService to strictly validate remaining count and auto-decrement
    workerCountService.confirmWorkerForJob(job, workerId);

    // Update applicant record status
    const appRecord = job.applicants?.find(a => a.workerId === workerId);
    if (appRecord) {
      appRecord.status = 'CONFIRMED';
    }

    // Update acceptedCount & status = FILLED when full
    const { requiredWorkers } = normalizeJobCounts(job);
    job.acceptedCount = job.confirmedWorkers;
    if (job.acceptedCount >= requiredWorkers) {
      job.status = 'FILLED';
    } else if (job.status !== 'VERIFIED_WORK_STARTED') {
      job.status = 'AWAITING_MEETING_VERIFICATION';
    }

    // Generate physical meeting OTP record for worker
    otpService.generateMeetingOtp('JOB', jobId, workerId, job.employerId);

    // Notify worker
    db.notifications.push({
      id: `notif_${Date.now()}`,
      userId: workerId,
      title: 'ಕೆಲಸ ಖಚಿತವಾಗಿದೆ! (Job Confirmed)',
      message: `You are confirmed for "${job.title}". Meet at the site to share your physical verification OTP.`,
      type: 'JOB_CONFIRMED',
      isRead: false,
      createdAt: new Date().toISOString()
    });

    saveDatabase();

    return res.json({
      success: true,
      message: `Worker confirmed! Remaining requirement: ${job.remainingWorkers} of ${job.requiredWorkers}`,
      job: {
        requiredWorkers: job.requiredWorkers,
        confirmedWorkers: job.confirmedWorkers,
        remainingWorkers: job.remainingWorkers,
        status: job.status
      }
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

/* ==========================================================================
   4. CUSTOMER WORKFLOW (Find Providers, Request Service, Accept Quotation)
   ========================================================================== */

function mapServiceToProfession(serviceType) {
  const raw = String(serviceType || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) return 'Service Specialist';
  if (lower.includes('electric')) return 'Electrician';
  if (lower.includes('plumb')) return 'Plumber';
  if (lower.includes('clean')) return 'House Cleaner';
  if (lower.includes('carpent')) return 'Carpenter';
  if (lower.includes('paint')) return 'Painter';
  if (lower.includes('cater')) return 'Caterer';
  if (lower.includes('ac')) return 'AC Technician';
  if (lower.includes('appliance')) return 'Appliance Technician';
  if (lower.includes('repair')) return 'Repair Specialist';
  return raw;
}

// Find Nearby Service Providers (within 20 km) & GET /providers
app.get(['/api/customers/nearby-providers', '/api/providers', '/providers'], (req, res) => {
  const { customerId, serviceCategory } = req.query;
  const db = getDb();
  const customer = findUser(customerId) || db.users.find(u => u.roles.includes('CUSTOMER'));

  const userLat = customer?.currentLocation?.latitude || 12.9121;
  const userLon = customer?.currentLocation?.longitude || 77.6446;

  // Find all service providers
  const providers = db.users
    .filter(u => u.roles.includes('SERVICE_PROVIDER') && !u.isSuspended)
    .map(u => {
      const sp = db.serviceProviderProfiles.find(p => p.userId === u.id);
      const rawService = sp?.serviceType || sp?.servicesOffered?.[0] || 'Service Specialist';
      return {
        ...u,
        profilePhoto: u.profilePhoto || sp?.profilePhoto || '',
        profession: mapServiceToProfession(rawService),
        location: sp?.location || u.currentLocation?.address || 'Bengaluru',
        servicesOffered: sp?.servicesOffered || [],
        skills: sp?.skills || [],
        experience: sp?.experience || `${sp?.experienceYears || 1} Years`,
        experienceYears: sp?.experienceYears || 1,
        minVisitingCharge: sp?.minVisitingCharge || 200,
        availabilityStatus: sp?.availabilityStatus || 'AVAILABLE',
        completedCount: getUserCompletedCount(u.id),
        isNewUser: getUserCompletedCount(u.id) < 15,
        shownCount: sp?.shownCount || 0,
        cancellationCount: sp?.cancellationCount || 0,
        avgRating: Number(sp?.rating || 0),
        reviewCount: Number(sp?.reviewCount || 0),
        rating: sp?.rating || 0,
        totalServicesCompleted: sp?.totalServicesCompleted || 0,
        workPhotos: sp?.workPhotos || []
      };
    })
    .filter(p => !serviceCategory || serviceCategory === 'All' || p.servicesOffered.includes(serviceCategory));

  const nearby = geoService.filterWithinRadius(providers, userLat, userLon, 20);

  return res.json({
    userLocation: { latitude: userLat, longitude: userLon, address: customer?.currentLocation?.address },
    radiusKm: 20,
    providers: nearby
  });
});

// Request a Service
app.post('/api/customers/request-service', (req, res) => {
  const {
    customerId,
    serviceCategory,
    title,
    description,
    serviceAddress,
    latitude,
    longitude,
    preferredDate,
    preferredTime
  } = req.body;

  if (!serviceCategory || !title) {
    return res.status(400).json({ error: 'Service category and problem title are required.' });
  }

  const db = getDb();
  const customer = findUser(customerId);

  const newRequest = {
    id: `srv_req_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    customerId,
    customerName: customer?.fullName || 'Customer',
    serviceCategory,
    title,
    description: description || '',
    serviceAddress: serviceAddress || customer?.currentLocation?.address || 'Bengaluru',
    latitude: latitude || customer?.currentLocation?.latitude || 12.9121,
    longitude: longitude || customer?.currentLocation?.longitude || 77.6446,
    preferredDate: preferredDate || new Date().toISOString().split('T')[0],
    preferredTime: preferredTime || '10:00 AM',
    status: 'REQUESTED',
    confirmedProviderId: null,
    quotations: [],
    createdAt: new Date().toISOString()
  };

  db.serviceRequests.unshift(newRequest);

  // Notify nearby matching service providers
  const matchingProviders = db.serviceProviderProfiles.filter(p => 
    p.servicesOffered.includes(serviceCategory)
  );
  matchingProviders.forEach(mp => {
    db.notifications.push({
      id: `notif_${Date.now()}_${mp.userId}`,
      userId: mp.userId,
      title: 'ಹೊಸ ಸೇವಾ ವಿನಂತಿ (New Service Request)',
      message: `Nearby request for ${serviceCategory} at ${newRequest.serviceAddress}.`,
      type: 'SERVICE_REQUEST',
      isRead: false,
      createdAt: new Date().toISOString()
    });
  });

  saveDatabase();
  return res.json({ success: true, serviceRequest: newRequest });
});

// Customer My Requests & History
app.get('/api/customers/my-requests', (req, res) => {
  const { customerId } = req.query;
  const db = getDb();

  const requests = db.serviceRequests.filter(r => r.customerId === customerId);
  return res.json({ requests });
});

// Customer Confirms Quotation and Provider
app.post('/api/customers/confirm-quotation', (req, res) => {
  const { customerId, serviceRequestId, quotationId } = req.body;
  const db = getDb();
  const reqItem = db.serviceRequests.find(r => r.id === serviceRequestId);

  if (!reqItem) return res.status(404).json({ error: 'Service request not found' });
  const quotation = reqItem.quotations.find(q => q.id === quotationId);
  if (!quotation) return res.status(404).json({ error: 'Quotation not found' });

  quotation.status = 'ACCEPTED';
  reqItem.confirmedProviderId = quotation.providerId;
  reqItem.confirmedQuotation = quotation;
  reqItem.status = 'AWAITING_MEETING_VERIFICATION';

  // Generate meeting OTP for provider to hold
  otpService.generateMeetingOtp('SERVICE', reqItem.id, quotation.providerId, customerId);

  // Notify provider
  db.notifications.push({
    id: `notif_${Date.now()}`,
    userId: quotation.providerId,
    title: 'ಕೊಟೇಶನ್ ಒಪ್ಪಿಕೊಳ್ಳಲಾಗಿದೆ (Quotation Accepted)',
    message: `${reqItem.customerName} confirmed your service quotation. Check your app for meeting verification OTP.`,
    type: 'QUOTATION_ACCEPTED',
    isRead: false,
    createdAt: new Date().toISOString()
  });

  saveDatabase();
  return res.json({ success: true, message: 'Provider confirmed!', serviceRequest: reqItem });
});

/* ==========================================================================
   5. SERVICE PROVIDER WORKFLOW (Requests, Quotations, Status)
   ========================================================================== */

// Service Provider Views Nearby Requests
app.get('/api/providers/requests', (req, res) => {
  const { providerId } = req.query;
  const db = getDb();
  const provider = findUser(providerId);
  const profile = db.serviceProviderProfiles.find(p => p.userId === providerId);

  const userLat = provider?.currentLocation?.latitude || 12.9308;
  const userLon = provider?.currentLocation?.longitude || 77.5838;

  const relevant = db.serviceRequests.filter(r => {
    if (!profile?.servicesOffered.includes(r.serviceCategory)) return false;
    return ['REQUESTED', 'PROVIDER_ACCEPTED', 'QUOTATION_SUBMITTED'].includes(r.status);
  });

  const nearby = geoService.filterWithinRadius(relevant, userLat, userLon, 20);

  // Decorate with provider's quotation status
  const decorated = nearby.map(r => {
    const myQuote = r.quotations?.find(q => q.providerId === providerId);
    return {
      ...r,
      hasSubmittedQuotation: !!myQuote,
      myQuotation: myQuote
    };
  });

  return res.json({
    userLocation: { latitude: userLat, longitude: userLon },
    requests: decorated
  });
});

// Provider Submits Quotation
app.post('/api/providers/submit-quotation', (req, res) => {
  const { providerId, serviceRequestId, visitingCharge, estimatedLaborCharge, notes } = req.body;
  const db = getDb();
  const reqItem = db.serviceRequests.find(r => r.id === serviceRequestId);
  if (!reqItem) return res.status(404).json({ error: 'Service request not found' });

  const provider = findUser(providerId);
  const total = (parseInt(visitingCharge, 10) || 0) + (parseInt(estimatedLaborCharge, 10) || 0);

  reqItem.quotations = reqItem.quotations || [];
  let existingQuote = reqItem.quotations.find(q => q.providerId === providerId);

  const quotationData = {
    id: existingQuote?.id || `quot_${Date.now()}`,
    providerId,
    providerName: provider?.fullName || 'Service Provider',
    visitingCharge: parseInt(visitingCharge, 10) || 200,
    estimatedLaborCharge: parseInt(estimatedLaborCharge, 10) || 0,
    estimatedTotal: total,
    notes: notes || '',
    submittedAt: new Date().toISOString(),
    status: 'PENDING'
  };

  if (existingQuote) {
    Object.assign(existingQuote, quotationData);
  } else {
    reqItem.quotations.push(quotationData);
  }

  reqItem.status = 'QUOTATION_SUBMITTED';

  // Notify customer
  db.notifications.push({
    id: `notif_${Date.now()}`,
    userId: reqItem.customerId,
    title: 'ಹೊಸ ಕೊಟೇಶನ್ ಬಂದಿದೆ (New Quotation Received)',
    message: `${provider?.fullName} submitted a quote of ₹${total} for "${reqItem.title}".`,
    type: 'NEW_QUOTATION',
    isRead: false,
    createdAt: new Date().toISOString()
  });

  saveDatabase();
  return res.json({ success: true, quotation: quotationData, serviceRequest: reqItem });
});

// Provider My Services and Earnings
app.get('/api/providers/my-services', (req, res) => {
  const { providerId } = req.query;
  const db = getDb();

  const confirmed = db.serviceRequests.filter(r => 
    r.confirmedProviderId === providerId &&
    ['CUSTOMER_CONFIRMED', 'AWAITING_MEETING_VERIFICATION'].includes(r.status)
  );

  const active = db.serviceRequests.filter(r => 
    r.confirmedProviderId === providerId &&
    ['VERIFIED_SERVICE_STARTED', 'IN_PROGRESS', 'COMPLETION_PENDING'].includes(r.status)
  );

  const completed = db.serviceRequests.filter(r => 
    r.confirmedProviderId === providerId && r.status === 'COMPLETED'
  );

  // Earnings
  const providerPayments = db.payments.filter(p => p.payeeUserId === providerId && p.status === 'PAID');
  const totalEarnings = providerPayments.reduce((acc, p) => acc + (p.breakdown?.netPayeeAmount || p.amount), 0);

  return res.json({
    confirmed,
    active,
    completed,
    totalEarnings,
    payments: providerPayments
  });
});

/* ==========================================================================
   6. PHYSICAL MEETING OTP VERIFICATION (BEFORE WORK/SERVICE STARTS!)
   ========================================================================== */

// Get Meeting OTP (Only the confirmed Worker or Service Provider can view this)
app.get('/api/meeting-otp/view', (req, res) => {
  const { contextType, contextId, holderUserId } = req.query;
  const db = getDb();

  let verifierUserId = null;
  if (contextType === 'JOB') {
    const job = db.jobPostings.find(j => j.id === contextId);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (!job.confirmedWorkerIds?.includes(holderUserId)) {
      return res.status(403).json({ error: 'Worker is not confirmed for this job.' });
    }
    verifierUserId = job.employerId;
  } else if (contextType === 'SERVICE') {
    const srv = db.serviceRequests.find(r => r.id === contextId);
    if (!srv) return res.status(404).json({ error: 'Service request not found' });
    if (srv.confirmedProviderId !== holderUserId) {
      return res.status(403).json({ error: 'Provider is not confirmed for this request.' });
    }
    verifierUserId = srv.customerId;
  } else {
    return res.status(400).json({ error: 'Invalid context type' });
  }

  const result = otpService.generateMeetingOtp(contextType, contextId, holderUserId, verifierUserId);
  return res.json(result);
});

// Verify Meeting OTP (Employer or Customer enters the code physically given by Worker/Provider)
app.post('/api/meeting-otp/verify', (req, res) => {
  const { contextType, contextId, holderUserId, enteredOtp, verifierUserId } = req.body;
  const db = getDb();

  const verificationResult = otpService.verifyMeetingOtp(
    contextType,
    contextId,
    holderUserId,
    enteredOtp,
    verifierUserId
  );

  if (!verificationResult.success) {
    return res.status(400).json(verificationResult);
  }

  // OTP is verified! Transition state strictly to WORK/SERVICE STARTED!
  if (contextType === 'JOB') {
    const job = db.jobPostings.find(j => j.id === contextId);
    if (job) {
      job.status = 'VERIFIED_WORK_STARTED';
      job.meetingVerifiedAt = verificationResult.verifiedAt;
    }
  } else if (contextType === 'SERVICE') {
    const srv = db.serviceRequests.find(r => r.id === contextId);
    if (srv) {
      srv.status = 'VERIFIED_SERVICE_STARTED';
      srv.meetingVerifiedAt = verificationResult.verifiedAt;
    }
  }

  // Record OTP Verification log
  db.otpVerifications.push({
    id: `verif_${Date.now()}`,
    contextType,
    contextId,
    holderUserId,
    verifierUserId,
    verifiedAt: verificationResult.verifiedAt
  });

  // Notify both participants
  db.notifications.push({
    id: `notif_${Date.now()}_holder`,
    userId: holderUserId,
    title: 'ಭೌತಿಕ ಭೇಟಿ ದೃಢಪಟ್ಟಿದೆ (Physical Meeting Verified)',
    message: 'Your meeting code was verified. Work/Service is officially marked as STARTED.',
    type: 'MEETING_VERIFIED',
    isRead: false,
    createdAt: new Date().toISOString()
  });

  saveDatabase();
  return res.json(verificationResult);
});

// Resend / Regenerate Meeting OTP
app.post('/api/meeting-otp/resend', (req, res) => {
  const { contextType, contextId, holderUserId, verifierUserId } = req.body;
  const result = otpService.resendMeetingOtp(contextType, contextId, holderUserId, verifierUserId);
  return res.json(result);
});

/* ==========================================================================
   7. SEPARATE WORK/SERVICE COMPLETION PROCESS
   ========================================================================== */

// Complete Job (Separate from meeting OTP)
app.post('/api/jobs/:id/complete', (req, res) => {
  const jobId = req.params.id;
  const { completedByUserId, remarks } = req.body;
  const db = getDb();
  const job = db.jobPostings.find(j => j.id === jobId);

  if (!job) return res.status(404).json({ error: 'Job not found' });

  job.status = 'COMPLETED';
  job.completedAt = new Date().toISOString();

  db.completionRecords.push({
    id: `comp_job_${Date.now()}`,
    contextType: 'JOB',
    contextId: jobId,
    completedByUserId,
    completedAt: job.completedAt,
    remarks: remarks || 'Work completed successfully.'
  });

  // Update worker statistics (increase completed jobs)
  (job.confirmedWorkerIds || []).forEach(wId => {
    const wp = db.workerProfiles.find(p => p.userId === wId);
    if (wp && wp.statistics) {
      wp.statistics.totalJobsCompleted = (wp.statistics.totalJobsCompleted || 0) + 1;
    }
  });

  saveDatabase();
  return res.json({ success: true, message: 'Job marked as COMPLETED!', job });
});

// Complete Service (Separate from meeting OTP)
app.post('/api/services/:id/complete', (req, res) => {
  const serviceId = req.params.id;
  const { completedByUserId, remarks } = req.body;
  const db = getDb();
  const srv = db.serviceRequests.find(r => r.id === serviceId);

  if (!srv) return res.status(404).json({ error: 'Service request not found' });

  srv.status = 'COMPLETED';
  srv.completedAt = new Date().toISOString();

  db.completionRecords.push({
    id: `comp_srv_${Date.now()}`,
    contextType: 'SERVICE',
    contextId: serviceId,
    completedByUserId,
    completedAt: srv.completedAt,
    remarks: remarks || 'Service completed successfully.'
  });

  // Update provider statistics
  if (srv.confirmedProviderId) {
    const sp = db.serviceProviderProfiles.find(p => p.userId === srv.confirmedProviderId);
    if (sp) {
      sp.totalServicesCompleted = (sp.totalServicesCompleted || 0) + 1;
    }
  }

  saveDatabase();
  return res.json({ success: true, message: 'Service marked as COMPLETED!', serviceRequest: srv });
});

/* ==========================================================================
   8. REAL PAYMENT SYSTEM & RAZORPAY INTEGRATION
   ========================================================================== */

// Get Platform Fee Configuration (Configurable via Admin)
app.get('/api/payments/config', (req, res) => {
  return res.json(paymentService.getPlatformConfig());
});

// Create Payment Order (Server-Side)
app.post('/api/payments/create-order', async (req, res) => {
  const { amount, purpose, metadata = {} } = req.body;
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: 'Valid payment amount is required.' });
  }

  try {
    const order = await paymentService.createPaymentOrder(parseFloat(amount), purpose, metadata);
    const breakdown = paymentService.calculatePaymentBreakdown(parseFloat(amount));

    return res.json({
      success: true,
      order,
      breakdown
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Verify Payment & Save Transaction Record
app.post('/api/payments/verify', (req, res) => {
  const {
    orderId,
    paymentId,
    signature,
    payerUserId,
    payeeUserId,
    contextType,
    contextId,
    purpose,
    amount,
    method = 'UPI'
  } = req.body;

  const db = getDb();

  const verif = paymentService.verifyPaymentSignature(orderId, paymentId, signature);
  if (!verif.isValid) {
    return res.status(400).json({ error: 'Payment signature verification failed. Unauthorized payment.' });
  }

  const breakdown = paymentService.calculatePaymentBreakdown(parseFloat(amount));

  const transaction = {
    id: `tx_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    orderId,
    paymentId,
    payerUserId,
    payeeUserId,
    contextType,
    contextId,
    purpose: purpose || 'SERVICE_PAYMENT',
    amount: parseFloat(amount),
    breakdown,
    status: 'PAID',
    method,
    paidAt: new Date().toISOString(),
    receiptUrl: `/receipts/${orderId}.pdf`
  };

  db.payments.unshift(transaction);

  // Notify payee
  if (payeeUserId) {
    db.notifications.push({
      id: `notif_${Date.now()}`,
      userId: payeeUserId,
      title: 'ಹಣ ಜಮೆಯಾಗಿದೆ! (Payment Received)',
      message: `₹${breakdown.netPayeeAmount} received into your LocalConnect wallet after platform commission.`,
      type: 'PAYMENT_RECEIVED',
      isRead: false,
      createdAt: new Date().toISOString()
    });
  }

  saveDatabase();
  return res.json({ success: true, transaction });
});

// Payment History
app.get('/api/payments/history', (req, res) => {
  const { userId } = req.query;
  const db = getDb();

  const transactions = db.payments.filter(p => 
    p.payerUserId === userId || p.payeeUserId === userId
  );

  return res.json({ transactions });
});

// Refund Payment (Admin / Dispute)
app.post('/api/payments/refund', (req, res) => {
  const { transactionId, reason } = req.body;
  const db = getDb();
  const tx = db.payments.find(p => p.id === transactionId);

  if (!tx) return res.status(404).json({ error: 'Transaction not found' });

  try {
    const refundResult = paymentService.processRefund(tx, reason);
    saveDatabase();
    return res.json(refundResult);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

/* ==========================================================================
   9. IN-APP CHAT & MESSAGING
   ========================================================================== */

app.get('/api/messages/:contextId', (req, res) => {
  const contextId = req.params.contextId;
  const db = getDb();
  const msgs = db.messages.filter(m => m.contextId === contextId);
  return res.json({ messages: msgs });
});

app.post('/api/messages/send', (req, res) => {
  const { contextType, contextId, senderId, receiverId, text } = req.body;
  if (!text || !senderId) {
    return res.status(400).json({ error: 'Message text and sender are required.' });
  }

  const db = getDb();
  const sender = findUser(senderId);

  const newMsg = {
    id: `msg_${Date.now()}`,
    contextType: contextType || 'JOB',
    contextId,
    senderId,
    senderName: sender?.fullName || 'User',
    receiverId,
    text,
    timestamp: new Date().toISOString()
  };

  db.messages.push(newMsg);

  // Notify recipient
  if (receiverId) {
    db.notifications.push({
      id: `notif_${Date.now()}`,
      userId: receiverId,
      title: `ಹೊಸ ಸಂದೇಶ (${sender?.fullName})`,
      message: text.substring(0, 60),
      type: 'CHAT_MESSAGE',
      isRead: false,
      createdAt: new Date().toISOString()
    });
  }

  saveDatabase();
  return res.json({ success: true, message: newMsg });
});

/* ==========================================================================
   10. PROFILE, RATINGS AND REVIEWS
   ========================================================================== */

app.post('/api/reviews/submit', (req, res) => {
  const { contextType, contextId, authorUserId, targetUserId, rating, reviewText } = req.body;
  if (!rating || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Please provide a rating between 1 and 5.' });
  }

  const db = getDb();
  const author = findUser(authorUserId);

  // Check for duplicate review
  const existing = db.reviews.find(r => 
    r.contextId === contextId && r.authorUserId === authorUserId && r.targetUserId === targetUserId
  );
  if (existing) {
    return res.status(400).json({ error: 'You have already submitted a review for this transaction.' });
  }

  const newReview = {
    id: `rev_${Date.now()}`,
    contextType: contextType || 'JOB',
    contextId,
    authorUserId,
    authorName: author?.fullName || 'User',
    targetUserId,
    rating: parseInt(rating, 10),
    reviewText: reviewText || '',
    createdAt: new Date().toISOString()
  };

  db.reviews.unshift(newReview);

  // Update target user's reliability/rating
  const allTargetReviews = db.reviews.filter(r => r.targetUserId === targetUserId);
  const avg = allTargetReviews.reduce((sum, r) => sum + r.rating, 0) / allTargetReviews.length;
  const roundedRating = parseFloat(avg.toFixed(1));

  const wp = db.workerProfiles.find(p => p.userId === targetUserId);
  if (wp && wp.statistics) {
    wp.statistics.reliabilityScore = roundedRating;
  }
  const sp = db.serviceProviderProfiles.find(p => p.userId === targetUserId);
  if (sp) {
    sp.rating = roundedRating;
  }

  saveDatabase();
  return res.json({ success: true, review: newReview, updatedRating: roundedRating });
});

app.get('/api/reviews/user/:userId', (req, res) => {
  const userId = req.params.userId;
  const db = getDb();
  const userReviews = db.reviews.filter(r => r.targetUserId === userId);
  return res.json({ reviews: userReviews });
});

/* ==========================================================================
   11. NOTIFICATIONS
   ========================================================================== */

app.get('/api/notifications', (req, res) => {
  const { userId } = req.query;
  const db = getDb();
  const userNotifs = db.notifications
    .filter(n => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return res.json({ notifications: userNotifs });
});

app.post('/api/notifications/mark-read', (req, res) => {
  const { notificationId } = req.body;
  const db = getDb();
  const notif = db.notifications.find(n => n.id === notificationId);
  if (notif) notif.isRead = true;
  saveDatabase();
  return res.json({ success: true });
});

/* ==========================================================================
   12. ADMINISTRATOR DASHBOARD & MANAGEMENT
   ========================================================================== */

app.get('/api/admin/stats', (req, res) => {
  const db = getDb();

  const totalUsers = db.users.length;
  const workersCount = db.users.filter(u => u.roles.includes('WORKER')).length;
  const employersCount = db.users.filter(u => u.roles.includes('EMPLOYER')).length;
  const customersCount = db.users.filter(u => u.roles.includes('CUSTOMER')).length;
  const providersCount = db.users.filter(u => u.roles.includes('SERVICE_PROVIDER')).length;

  const totalJobs = db.jobPostings.length;
  const activeJobs = db.jobPostings.filter(j => ['POSTED', 'APPLICATIONS_RECEIVED', 'ACCEPTED', 'CONFIRMED', 'VERIFIED_WORK_STARTED', 'IN_PROGRESS'].includes(j.status)).length;
  const completedJobs = db.jobPostings.filter(j => j.status === 'COMPLETED').length;

  const totalServices = db.serviceRequests.length;
  const activeServices = db.serviceRequests.filter(s => ['REQUESTED', 'QUOTATION_SUBMITTED', 'AWAITING_MEETING_VERIFICATION', 'VERIFIED_SERVICE_STARTED', 'IN_PROGRESS'].includes(s.status)).length;
  const completedServices = db.serviceRequests.filter(s => s.status === 'COMPLETED').length;

  const totalPayments = db.payments.reduce((acc, p) => acc + (p.amount || 0), 0);
  const totalPlatformFees = db.payments.reduce((acc, p) => acc + (p.breakdown?.platformFee || 0), 0);

  return res.json({
    users: {
      total: totalUsers,
      workers: workersCount,
      employers: employersCount,
      customers: customersCount,
      providers: providersCount
    },
    jobs: {
      total: totalJobs,
      active: activeJobs,
      completed: completedJobs
    },
    services: {
      total: totalServices,
      active: activeServices,
      completed: completedServices
    },
    finance: {
      totalPayments,
      totalPlatformFees,
      config: paymentService.getPlatformConfig()
    }
  });
});

app.get('/api/admin/users', (req, res) => {
  const db = getDb();
  return res.json({ users: db.users });
});

app.post('/api/admin/users/:id/toggle-suspend', (req, res) => {
  const userId = req.params.id;
  const db = getDb();
  const user = findUser(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  user.isSuspended = !user.isSuspended;
  saveDatabase();
  return res.json({ success: true, isSuspended: user.isSuspended });
});

app.get('/api/admin/config', (req, res) => {
  return res.json(paymentService.getPlatformConfig());
});

app.post('/api/admin/config', (req, res) => {
  const updated = paymentService.updatePlatformConfig(req.body);
  return res.json({ success: true, config: updated });
});

app.get('/api/categories', (req, res) => {
  const db = getDb();
  return res.json(db.categories);
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    app: 'LocalConnect Backend',
    version: '1.0.0',
    market: 'Bengaluru, Karnataka',
    timestamp: new Date().toISOString()
  });
});

// Start Server
migrateFilledJobs();
recalculateAllUsersCompletedCount();
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`LocalConnect Backend Server running on port ${PORT}`);
  console.log(`Target Market: Bengaluru, Karnataka, India`);
  console.log(`API Base: http://localhost:${PORT}/api`);
  console.log(`=======================================================`);
});

