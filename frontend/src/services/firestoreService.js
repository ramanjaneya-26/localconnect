import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  increment
} from 'firebase/firestore';
import { db } from '../firebase';

// ============================================================
// HELPERS
// ============================================================
function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function sortByCreatedDesc(items) {
  return [...items].sort((a, b) => {
    const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || a.appliedAt || 0).getTime();
    const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || b.appliedAt || 0).getTime();
    return tB - tA;
  });
}

// ============================================================
// NOTIFICATIONS
// ============================================================
export async function createNotification({
  toUserId,
  fromUserId,
  type,
  message,
  relatedId = null
}) {
  if (!toUserId) return null;
  const notificationId = makeId('notif');
  const payload = {
    notificationId,
    id: notificationId,
    toUserId: String(toUserId),
    fromUserId: fromUserId ? String(fromUserId) : null,
    type,
    message,
    relatedId,
    read: false,
    createdAt: serverTimestamp(),
    createdAtIso: new Date().toISOString()
  };
  await setDoc(doc(db, 'Notifications', notificationId), payload);
  return payload;
}

export function subscribeNotifications(userId, callback) {
  if (!userId) {
    callback([]);
    return () => { };
  }
  const q = query(
    collection(db, 'Notifications'),
    where('toUserId', '==', String(userId))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(sortByCreatedDesc(list));
    },
    (err) => {
      console.warn('Notifications listener error:', err?.message || err);
      callback([]);
    }
  );
}

export async function markNotificationRead(notificationId) {
  if (!notificationId) return;
  await updateDoc(doc(db, 'Notifications', String(notificationId)), { read: true });
}

export async function markAllNotificationsRead(userId) {
  if (!userId) return;
  const q = query(
    collection(db, 'Notifications'),
    where('toUserId', '==', String(userId)),
    where('read', '==', false)
  );
  const snap = await getDocs(q);
  await Promise.all(
    snap.docs.map((d) => updateDoc(doc(db, 'Notifications', d.id), { read: true }))
  );
}

// ============================================================
// PROFILES: users, WorkerProfiles, EmployerProfiles, ServiceProviderProfiles
// ============================================================
export async function getUserDoc(userId) {
  if (!userId) return null;
  const snap = await getDoc(doc(db, 'users', String(userId)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveWorkerProfile(userId, profileData) {
  if (!userId) throw new Error('User ID is required');
  const skillsArr = Array.isArray(profileData.skills)
    ? profileData.skills
    : String(profileData.skills || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  const preferredWorkType = profileData.preferred_work_type || profileData.preferredJobType || 'fulltime';
  const preferredSkill =
    profileData.preferred_skill !== undefined
      ? profileData.preferred_skill
      : skillsArr.join(', ');

  const resolvedName = profileData.name || profileData.fullName || '';
  const resolvedMobile = profileData.mobile || profileData.phone || profileData.mobileNumber || '';

  const payload = {
    userId: String(userId),
    name: resolvedName,
    fullName: profileData.fullName || resolvedName,
    mobile: resolvedMobile,
    phone: profileData.phone || resolvedMobile,
    email: profileData.email || '',
    education: profileData.education || '',
    experience: profileData.experience || '',
    skills: skillsArr,
    preferredJobType: preferredWorkType,
    preferred_work_type: preferredWorkType,
    preferred_skill: preferredSkill,
    preferred_skills: Array.isArray(profileData.preferred_skills) ? profileData.preferred_skills : skillsArr,
    expectedSalary: profileData.expectedSalary || '',
    availability: profileData.availability || 'Immediate',
    preferredLocation: profileData.preferredLocation || '',
    ...(profileData.profilePhoto || profileData.photoUrl
      ? {
        profilePhoto: profileData.profilePhoto || profileData.photoUrl,
        photoUrl: profileData.photoUrl || profileData.profilePhoto
      }
      : {}),
    createdAt: profileData.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  await setDoc(doc(db, 'WorkerProfiles', String(userId)), payload, { merge: true });
  return payload;
}

export async function getWorkerProfile(userId) {
  if (!userId) return null;
  const snap = await getDoc(doc(db, 'WorkerProfiles', String(userId)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveEmployerProfile(userId, profileData) {
  if (!userId) throw new Error('User ID is required');
  const payload = {
    userId: String(userId),
    organisationName: profileData.organisationName || profileData.companyName || '',
    companyName: profileData.companyName || profileData.organisationName || '',
    hiringWorkTypes: Array.isArray(profileData.hiringWorkTypes) ? profileData.hiringWorkTypes : [],
    typicalWorkersNeeded: Number(profileData.typicalWorkersNeeded || 1),
    hiringLocation: profileData.hiringLocation || profileData.location || '',
    location: profileData.location || profileData.hiringLocation || '',
    businessAddress: profileData.businessAddress || '',
    gstProof: profileData.gstProof || '',
    updatedAt: serverTimestamp()
  };
  await setDoc(doc(db, 'EmployerProfiles', String(userId)), payload, { merge: true });
  return payload;
}

export async function getEmployerProfile(userId) {
  if (!userId) return null;
  const snap = await getDoc(doc(db, 'EmployerProfiles', String(userId)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveServiceProviderProfile(userId, profileData) {
  if (!userId) throw new Error('User ID is required');
  const resolvedLoc = profileData.locationText || profileData.location || '';
  const resolvedServiceType = profileData.serviceType || profileData.category || '';
  const resolvedServices = Array.isArray(profileData.services)
    ? profileData.services
    : resolvedServiceType
      ? [resolvedServiceType]
      : [];

  const payload = {
    userId: String(userId),
    name: profileData.name || '',
    phone: profileData.phone || '',
    category: profileData.category || resolvedServiceType,
    serviceType: resolvedServiceType,
    services: resolvedServices,
    experience: profileData.experience || '',
    description: profileData.description || '',
    charges: Number(profileData.charges || 0),
    location: resolvedLoc,
    locationText: resolvedLoc,
    isManualLocation: Boolean(profileData.isManualLocation),
    ...(profileData.latitude !== undefined ? { latitude: Number(profileData.latitude), lat: Number(profileData.latitude) } : {}),
    ...(profileData.longitude !== undefined ? { longitude: Number(profileData.longitude), lng: Number(profileData.longitude) } : {}),
    workingDays: Array.isArray(profileData.workingDays)
      ? profileData.workingDays
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    timeSlots: Array.isArray(profileData.timeSlots)
      ? profileData.timeSlots
      : ['09:00 AM - 12:00 PM', '12:00 PM - 03:00 PM', '03:00 PM - 06:00 PM'],
    availability: profileData.availability !== undefined ? Boolean(profileData.availability) : true,
    updatedAt: serverTimestamp()
  };
  await setDoc(doc(db, 'ServiceProviderProfiles', String(userId)), payload, { merge: true });
  return payload;
}

export async function getServiceProviderProfile(userId) {
  if (!userId) return null;
  const snap = await getDoc(doc(db, 'ServiceProviderProfiles', String(userId)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function toggleServiceProviderAvailability(userId, availability) {
  if (!userId) throw new Error('User ID is required');
  await setDoc(
    doc(db, 'ServiceProviderProfiles', String(userId)),
    { availability: Boolean(availability), updatedAt: serverTimestamp() },
    { merge: true }
  );
}

export function subscribeServiceProviders(category, callback) {
  const colRef = collection(db, 'ServiceProviderProfiles');
  return onSnapshot(
    colRef,
    async (snap) => {
      let list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (category && category !== 'All') {
        const target = category.toLowerCase().trim();
        list = list.filter((p) => {
          const svc = String(p.serviceType || p.category || '').toLowerCase().trim();
          const arr = Array.isArray(p.services) ? p.services.join(' ').toLowerCase() : '';
          const combined = `${svc} ${arr}`;
          if (svc === target || combined.includes(target)) return true;
          if (target.includes('plumb') && combined.includes('plumb')) return true;
          if (target.includes('electric') && combined.includes('electric')) return true;
          if (target.includes('paint') && combined.includes('paint')) return true;
          if (target.includes('clean') && combined.includes('clean')) return true;
          if (target.includes('carpent') && combined.includes('carpent')) return true;
          return false;
        });
      }

      const enriched = await Promise.all(
        list.map(async (p) => {
          const pid = String(p.userId || p.id || '');
          const [userDoc, statsDoc] = await Promise.all([
            getUserDoc(pid).catch(() => null),
            getWorkerStats(pid).catch(() => null)
          ]);
          const resolvedPhoto =
            p.profilePhoto || p.photoUrl || userDoc?.profilePhoto || userDoc?.photoUrl || '';
          const resolvedLat = p.latitude ?? userDoc?.currentLocation?.latitude ?? null;
          const resolvedLng = p.longitude ?? userDoc?.currentLocation?.longitude ?? null;
          const resolvedLoc =
            p.locationText || p.location || userDoc?.currentLocation?.address || 'Bengaluru';

          const completedCount = Number(statsDoc?.totalCompleted ?? p.completedCount ?? 0);
          return {
            ...p,
            name: p.name || userDoc?.fullName || userDoc?.name || 'Service Provider',
            profilePhoto: resolvedPhoto,
            photoUrl: resolvedPhoto,
            latitude: resolvedLat,
            longitude: resolvedLng,
            location: resolvedLoc,
            completedCount,
            isNewUser: completedCount < 15,
            shownCount: Number(statsDoc?.totalApplied ?? p.shownCount ?? 0),
            cancellationCount: Number(statsDoc?.totalCancelled ?? p.cancellationCount ?? 0),
            avgRating: Number(statsDoc?.ratingAvg ?? p.avgRating ?? p.rating ?? 0),
            reviewCount: Number(statsDoc?.ratingCount ?? p.reviewCount ?? 0)
          };
        })
      );

      callback(enriched);
    },
    (err) => {
      console.warn('ServiceProviderProfiles listener error:', err?.message || err);
      callback([]);
    }
  );
}

// ============================================================
// JOB POSTS (Gig & Part-time / Full-time) - SINGLE SOURCE OF TRUTH
// ============================================================
export function normalizeJobCounts(job) {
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
      job?.workersAccepted ??
      job?.confirmedWorkers ??
      job?.accepted ??
      0
    )
  );
  return { requiredWorkers, acceptedCount };
}

export function isJobFilled(job) {
  const { requiredWorkers, acceptedCount } = normalizeJobCounts(job);
  const statusUpper = String(job?.status || '').toUpperCase();
  return (
    acceptedCount >= requiredWorkers ||
    statusUpper === 'FILLED' ||
    statusUpper === 'CLOSED' ||
    statusUpper === 'COMPLETED'
  );
}

export async function createJobPost(jobData) {
  const postId = makeId('post');
  const reqCount = Math.max(1, Number(jobData.requiredWorkers || jobData.workersRequired || 1));
  const payload = {
    postId,
    id: postId,
    employerId: String(jobData.employerId),
    employerName: jobData.employerName || 'Employer',
    employerPhone: jobData.employerPhone || '',
    employerPhoto: jobData.employerPhoto || '',
    latitude: jobData.latitude ?? null,
    longitude: jobData.longitude ?? null,
    type: jobData.type, // 'gig' | 'parttime' | 'fulltime'
    title: jobData.title || jobData.category || 'Job Opening',
    category: jobData.category || '',
    description: jobData.description || '',
    location: jobData.location || '',
    date: jobData.date || '',
    timings: jobData.timings || '',
    duration: jobData.duration || '',
    payment: jobData.payment !== undefined ? Number(jobData.payment) : null,
    salary: jobData.salary !== undefined ? Number(jobData.salary) : null,
    salaryType: jobData.salaryType || (jobData.type === 'gig' ? 'Per Day' : 'Monthly'),
    workersRequired: reqCount,
    requiredWorkers: reqCount,
    workersAccepted: 0,
    acceptedCount: 0,
    // Recruitment fields (parttime / fulltime)
    organisationName: jobData.organisationName || '',
    requiredEducation: jobData.requiredEducation || '',
    requiredExperience: jobData.requiredExperience || '',
    requiredSkills: jobData.requiredSkills || '',
    workingHours: jobData.workingHours || jobData.timings || '',
    status: 'OPEN',
    createdAt: serverTimestamp(),
    createdAtIso: new Date().toISOString()
  };

  await setDoc(doc(db, 'JobPosts', postId), payload);
  return payload;
}

export function subscribeJobPosts({ type = null, employerId = null, includeFilled = false } = {}, callback) {
  let q = collection(db, 'JobPosts');
  if (employerId) {
    q = query(q, where('employerId', '==', String(employerId)));
  }
  return onSnapshot(
    q,
    async (snap) => {
      let list = snap.docs.map((d) => {
        const raw = { id: d.id, ...d.data() };
        const { requiredWorkers, acceptedCount } = normalizeJobCounts(raw);
        // Auto-migrate old filled jobs that still have OPEN/Open status
        if (acceptedCount >= requiredWorkers && String(raw.status || '').toUpperCase() !== 'FILLED' && String(raw.status || '').toUpperCase() !== 'COMPLETED') {
          updateDoc(doc(db, 'JobPosts', d.id), {
            status: 'FILLED',
            acceptedCount,
            requiredWorkers
          }).catch(() => { });
          raw.status = 'FILLED';
        }
        return {
          ...raw,
          requiredWorkers,
          workersRequired: requiredWorkers,
          acceptedCount,
          workersAccepted: acceptedCount
        };
      });

      // Worker feed: ALWAYS hide filled jobs unless employerId or includeFilled is set
      if (!employerId && !includeFilled) {
        list = list.filter((j) => !isJobFilled(j));
      }

      if (type === 'gig') {
        list = list.filter((j) => j.type === 'gig');
      } else if (type === 'part_full_time') {
        list = list.filter((j) => j.type === 'parttime' || j.type === 'fulltime');
      } else if (type) {
        list = list.filter((j) => j.type === type);
      }

      // Enrich jobs with Employer Photo, Name, Completed Count, and Coordinates
      const uniqueEmployerIds = [...new Set(list.map((j) => String(j.employerId || '')).filter(Boolean))];
      const employerCache = {};
      await Promise.all(
        uniqueEmployerIds.map(async (empId) => {
          const [empUser, empStats] = await Promise.all([
            getUserDoc(empId).catch(() => null),
            getWorkerStats(empId).catch(() => null)
          ]);
          employerCache[empId] = { empUser, empStats };
        })
      );

      const enriched = list.map((j) => {
        const cached = employerCache[String(j.employerId || '')] || {};
        const empUser = cached.empUser || null;
        const empStats = cached.empStats || null;
        const rawPhone = String(j.employerPhone || empUser?.mobileNumber || empUser?.phone || '');
        const maskedPhone = rawPhone.length >= 4 ? `******${rawPhone.slice(-4)}` : rawPhone;
        const resolvedEmpName =
          j.organisationName ||
          j.employerName ||
          empUser?.fullName ||
          empUser?.name ||
          (maskedPhone ? `Employer (${maskedPhone})` : 'Employer');
        const resolvedEmpPhoto =
          j.employerPhoto || empUser?.profilePhoto || empUser?.photoUrl || '';
        const employerCompletedCount = Math.max(
          0,
          Number(
            empUser?.hiresCompleted ??
              empUser?.completedCount ??
              empStats?.totalCompleted ??
              j.employerCompletedCount ??
              0
          )
        );
        return {
          ...j,
          employerName: resolvedEmpName,
          employerPhoto: resolvedEmpPhoto,
          employerCompletedCount,
          isNewUser: employerCompletedCount < 15,
          latitude: j.latitude ?? empUser?.currentLocation?.latitude ?? null,
          longitude: j.longitude ?? empUser?.currentLocation?.longitude ?? null
        };
      });

      callback(sortByCreatedDesc(enriched));
    },
    (err) => {
      console.warn('JobPosts listener error:', err?.message || err);
      callback([]);
    }
  );
}

// ============================================================
// WORKER TRUST STATS (`workerStats/{userId}`)
// ============================================================
export async function getWorkerStats(userId) {
  if (!userId) return null;
  const uid = String(userId);
  const snap = await getDoc(doc(db, 'workerStats', uid));
  const data = snap.exists() ? snap.data() : {};
  return {
    userId: uid,
    totalApplied: Number(data.totalApplied || 0),
    totalAccepted: Number(data.totalAccepted || 0),
    totalRejected: Number(data.totalRejected || 0),
    totalCompleted: Number(data.totalCompleted || 0),
    totalCancelled: Number(data.totalCancelled || 0),
    totalNoShow: Number(data.totalNoShow || 0),
    ratingAvg: Number(data.ratingAvg || 0),
    ratingCount: Number(data.ratingCount || 0)
  };
}

export async function incrementWorkerStat(userId, field, delta = 1) {
  if (!userId || !field) return;
  try {
    await setDoc(
      doc(db, 'workerStats', String(userId)),
      {
        userId: String(userId),
        [field]: increment(delta),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('workerStats update skipped:', err?.message || err);
  }
}

export async function rateWorkerByEmployer({ application, employerId, employerName = 'Employer', rating, comment = '' }) {
  const workerId = String(application.workerId || '');
  const appId = String(application.applicationId || application.id || '');
  const numericRating = Math.min(5, Math.max(1, Number(rating || 5)));
  if (!workerId || !appId) throw new Error('Worker and application are required');

  const current = await getWorkerStats(workerId);
  const oldCount = Number(current?.ratingCount || 0);
  const oldAvg = Number(current?.ratingAvg || 0);
  const nextCount = oldCount + 1;
  const nextAvg = Math.round(((oldAvg * oldCount + numericRating) / nextCount) * 10) / 10;

  await setDoc(
    doc(db, 'workerStats', workerId),
    {
      userId: workerId,
      ratingAvg: nextAvg,
      ratingCount: nextCount,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );

  await updateDoc(doc(db, 'JobApplications', appId), {
    employerRating: numericRating,
    employerRated: true,
    updatedAt: serverTimestamp()
  });

  await submitReview({
    bookingId: appId,
    fromUserId: employerId,
    fromUserName: employerName,
    toUserId: workerId,
    rating: numericRating,
    comment
  }).catch(() => { });

  return { ratingAvg: nextAvg, ratingCount: nextCount };
}

// ============================================================
// JOB APPLICATIONS (Applied -> Under Review -> Accepted / Rejected / Completed / No Show / Withdrawn)
// ============================================================
export async function applyForJobPost({ jobPost, workerUser }) {
  if (!jobPost?.postId && !jobPost?.id) throw new Error('Invalid job post');
  if (!workerUser?.id && !workerUser?.uid) throw new Error('Please log in first');

  const jobPostId = String(jobPost.postId || jobPost.id);
  const workerId = String(workerUser.uid || workerUser.id);
  const employerId = String(jobPost.employerId);

  if (workerId === employerId) {
    throw new Error('You cannot apply to your own job post.');
  }

  // Re-fetch latest JobPosts doc to prevent race conditions on last slot
  const jobSnap = await getDoc(doc(db, 'JobPosts', jobPostId)).catch(() => null);
  const latestJob = jobSnap?.exists() ? { id: jobSnap.id, ...jobSnap.data() } : jobPost;
  if (isJobFilled(latestJob)) {
    throw new Error('Job already filled');
  }

  // Prevent duplicate active application by same worker to same job
  const existingQ = query(
    collection(db, 'JobApplications'),
    where('jobPostId', '==', jobPostId),
    where('workerId', '==', workerId)
  );
  const existingSnap = await getDocs(existingQ);
  const activeExisting = existingSnap.docs.find((d) => d.data().status !== 'Withdrawn');
  if (activeExisting) {
    throw new Error('You have already applied for this job.');
  }

  const applicationId = makeId('app');
  const nowIso = new Date().toISOString();
  const payload = {
    applicationId,
    id: applicationId,
    jobPostId,
    workerId,
    workerName: workerUser.fullName || workerUser.name || 'Worker',
    workerPhone: workerUser.mobileNumber || workerUser.phone || '',
    workerPhoto: workerUser.profilePhoto || workerUser.photoUrl || '',
    employerId,
    jobTitle: jobPost.title || jobPost.category || 'Job',
    jobType: jobPost.type || 'gig',
    appliedAt: serverTimestamp(),
    applicationDate: nowIso,
    status: 'Applied'
  };

  await incrementWorkerStat(workerId, 'totalApplied', 1);
  await setDoc(doc(db, 'JobApplications', applicationId), payload);
  await incrementWorkerStat(workerId, 'totalApplied', 1);

  await createNotification({
    toUserId: employerId,
    fromUserId: workerId,
    type: 'JOB_APPLICATION',
    message: `${payload.workerName} applied for "${payload.jobTitle}".`,
    relatedId: jobPostId
  });

  return payload;
}

export async function withdrawJobApplication(applicationId) {
  if (!applicationId) throw new Error('Application ID required');
  const appRef = doc(db, 'JobApplications', String(applicationId));
  const snap = await getDoc(appRef).catch(() => null);
  const appData = snap?.exists() ? snap.data() : null;
  const workerId = appData?.workerId || null;
  const prevStatus = appData?.status || null;
  const jobPostId = appData?.jobPostId ? String(appData.jobPostId) : null;

  await updateDoc(appRef, {
    status: 'Withdrawn',
    updatedAt: serverTimestamp()
  });

  if (workerId && prevStatus !== 'Withdrawn') {
    await incrementWorkerStat(workerId, 'totalCancelled', 1);
  }

  // Reopen job if an accepted worker withdrew
  if (prevStatus === 'Accepted' && jobPostId) {
    const jobRef = doc(db, 'JobPosts', jobPostId);
    const jobSnap = await getDoc(jobRef).catch(() => null);
    if (jobSnap?.exists()) {
      const { requiredWorkers, acceptedCount } = normalizeJobCounts(jobSnap.data());
      const nextAccepted = Math.max(0, acceptedCount - 1);
      await updateDoc(jobRef, {
        workersAccepted: nextAccepted,
        acceptedCount: nextAccepted,
        status: nextAccepted >= requiredWorkers ? 'FILLED' : 'OPEN',
        updatedAt: serverTimestamp()
      });
    }
  }
}

export async function updateApplicationStatus({ application, newStatus, employerId }) {
  const applicationId = String(application.applicationId || application.id);
  const prevStatus = application.status;
  if (prevStatus === newStatus) return;

  const jobPostId = String(application.jobPostId);
  const jobRef = doc(db, 'JobPosts', jobPostId);
  const jobSnap = await getDoc(jobRef).catch(() => null);
  const currentJob = jobSnap?.exists() ? jobSnap.data() : {};
  const { requiredWorkers, acceptedCount } = normalizeJobCounts(currentJob);

  if (newStatus === 'Accepted' && prevStatus !== 'Accepted') {
    if (acceptedCount >= requiredWorkers) {
      throw new Error('Job already filled');
    }
  }

  // Update workerStats counters before updating JobApplications so listeners see fresh stats
  if (newStatus === 'Accepted' && prevStatus !== 'Accepted') {
    await incrementWorkerStat(application.workerId, 'totalAccepted', 1);
  } else if (newStatus === 'Rejected' && prevStatus !== 'Rejected') {
    await incrementWorkerStat(application.workerId, 'totalRejected', 1);
  } else if (newStatus === 'Completed' && prevStatus !== 'Completed') {
    await incrementWorkerStat(application.workerId, 'totalCompleted', 1);
    if (application.workerId) {
      setDoc(
        doc(db, 'users', String(application.workerId)),
        { completedCount: increment(1), updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    const resolvedEmpId = employerId || currentJob?.employerId;
    if (resolvedEmpId) {
      setDoc(
        doc(db, 'users', String(resolvedEmpId)),
        { hiresCompleted: increment(1), completedCount: increment(1), updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  } else if (newStatus === 'No Show' && prevStatus !== 'No Show') {
    await incrementWorkerStat(application.workerId, 'totalNoShow', 1);
  } else if (newStatus === 'Cancelled' && prevStatus !== 'Cancelled') {
    await incrementWorkerStat(application.workerId, 'totalCancelled', 1);
  }

  await updateDoc(doc(db, 'JobApplications', applicationId), {
    status: newStatus,
    updatedAt: serverTimestamp()
  });

  // Update acceptedCount / status on JobPosts (FILLED when full, OPEN when reopened)
  if (newStatus === 'Accepted' && prevStatus !== 'Accepted') {
    const nextAccepted = acceptedCount + 1;
    await updateDoc(jobRef, {
      workersAccepted: nextAccepted,
      acceptedCount: nextAccepted,
      requiredWorkers,
      status: nextAccepted >= requiredWorkers ? 'FILLED' : 'OPEN',
      updatedAt: serverTimestamp()
    });
  } else if (prevStatus === 'Accepted' && newStatus !== 'Accepted' && newStatus !== 'Completed') {
    const nextAccepted = Math.max(0, acceptedCount - 1);
    await updateDoc(jobRef, {
      workersAccepted: nextAccepted,
      acceptedCount: nextAccepted,
      requiredWorkers,
      status: nextAccepted >= requiredWorkers ? 'FILLED' : 'OPEN',
      updatedAt: serverTimestamp()
    });
  }

  // Update workerStats counters
  if (newStatus === 'Accepted' && prevStatus !== 'Accepted') {
    await incrementWorkerStat(application.workerId, 'totalAccepted', 1);
  } else if (newStatus === 'Rejected' && prevStatus !== 'Rejected') {
    await incrementWorkerStat(application.workerId, 'totalRejected', 1);
  } else if (newStatus === 'Completed' && prevStatus !== 'Completed') {
    await incrementWorkerStat(application.workerId, 'totalCompleted', 1);
    if (application.workerId) {
      setDoc(
        doc(db, 'users', String(application.workerId)),
        { completedCount: increment(1), updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    const resolvedEmpId = employerId || currentJob?.employerId;
    if (resolvedEmpId) {
      setDoc(
        doc(db, 'users', String(resolvedEmpId)),
        { hiresCompleted: increment(1), completedCount: increment(1), updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  } else if (newStatus === 'No Show' && prevStatus !== 'No Show') {
    await incrementWorkerStat(application.workerId, 'totalNoShow', 1);
  } else if (newStatus === 'Cancelled' && prevStatus !== 'Cancelled') {
    await incrementWorkerStat(application.workerId, 'totalCancelled', 1);
  }

  if (newStatus === 'Accepted' || newStatus === 'Rejected') {
    await createNotification({
      toUserId: application.workerId,
      fromUserId: employerId || application.employerId,
      type: newStatus === 'Accepted' ? 'APPLICATION_ACCEPTED' : 'APPLICATION_REJECTED',
      message:
        newStatus === 'Accepted'
          ? `Your application for "${application.jobTitle || 'Job'}" was Accepted!`
          : `Your application for "${application.jobTitle || 'Job'}" was Rejected.`,
      relatedId: jobPostId
    });
  }
}

export function subscribeWorkerApplications(workerId, callback) {
  if (!workerId) {
    callback([]);
    return () => { };
  }
  const q = query(
    collection(db, 'JobApplications'),
    where('workerId', '==', String(workerId))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(sortByCreatedDesc(list));
    },
    (err) => {
      console.warn('Worker applications listener error:', err?.message || err);
      callback([]);
    }
  );
}

export function subscribeJobApplicationsForPost(jobPostId, callback) {
  if (!jobPostId) {
    callback([]);
    return () => { };
  }
  const q = query(
    collection(db, 'JobApplications'),
    where('jobPostId', '==', String(jobPostId))
  );
  return onSnapshot(
    q,
    async (snap) => {
      const rawApps = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      // Enrich each applicant with full profile from `users` + `WorkerProfiles` + `workerStats`
      const enriched = await Promise.all(
        rawApps.map(async (app) => {
          const [userDoc, workerProf, statsDoc] = await Promise.all([
            getUserDoc(app.workerId).catch(() => null),
            getWorkerProfile(app.workerId).catch(() => null),
            getWorkerStats(app.workerId).catch(() => null)
          ]);
          const resolvedPhoto =
            userDoc?.profilePhoto ||
            userDoc?.photoUrl ||
            workerProf?.profilePhoto ||
            workerProf?.photoUrl ||
            app.workerPhoto ||
            '';
          const completedCount = Number(statsDoc?.totalCompleted || 0);
          return {
            ...app,
            completedCount,
            isNewUser: completedCount < 15,
            userProfile: userDoc
              ? { ...userDoc, profilePhoto: resolvedPhoto }
              : resolvedPhoto
                ? { profilePhoto: resolvedPhoto }
                : null,
            workerProfile: workerProf,
            workerStats: statsDoc
          };
        })
      );
      callback(sortByCreatedDesc(enriched));
    },
    (err) => {
      console.warn('Job applications listener error:', err?.message || err);
      callback([]);
    }
  );
}

// ============================================================
// SERVICE BOOKINGS (Pending -> Accepted / Rejected -> In Progress -> Completed / Cancelled)
// ============================================================
export async function createServiceBooking({
  customerUser,
  provider,
  date,
  visitDate = '',
  timeSlot,
  notes = '',
  address = '',
  serviceType = '',
  userLocation = '',
  providerLocation = '',
  distanceKm = 0,
  consultationFee = 0,
  consultationStatus = 'Consultation Included',
  painterConfirmed = false,
  assignedProviderId = null,
  city = 'Bengaluru',
  status = 'OPEN'
}) {
  const customerId = String(customerUser?.uid || customerUser?.id || '');
  const providerId = provider ? String(provider?.userId || provider?.id || '') : '';
  if (!customerId) throw new Error('Customer is required');
  if (providerId && customerId === providerId) {
    throw new Error('You cannot book your own service profile.');
  }

  const effectiveDate = visitDate || date || '';
  const bookingId = makeId('book');
  const resolvedServiceType = serviceType || provider?.serviceType || provider?.category || 'Service';
  const payload = {
    bookingId,
    id: bookingId,
    customerId,
    customerName: customerUser.fullName || customerUser.name || 'Customer',
    customerPhone: customerUser.mobileNumber || customerUser.phone || '',
    providerId: providerId || '',
    assignedProviderId: assignedProviderId ?? null,
    providerName: provider?.name || 'Any Available Provider',
    providerPhone: provider?.phone || '',
    category: resolvedServiceType,
    serviceType: resolvedServiceType,
    city: city || 'Bengaluru',
    charges: Number(provider?.charges || 0),
    date: effectiveDate,
    visitDate: effectiveDate,
    timeSlot: timeSlot || '10:00 AM',
    requestedDateTime: `${effectiveDate} ${timeSlot || '10:00 AM'}`.trim(),
    address: userLocation || address || customerUser?.currentLocation?.address || '',
    userLocation: userLocation || address || customerUser?.currentLocation?.address || '',
    providerLocation: providerLocation || provider?.location || 'Bengaluru',
    distanceKm: Number(distanceKm || 0),
    consultationFee: Number(consultationFee || 0),
    consultationStatus: consultationStatus || (Number(distanceKm || 0) > 20 ? 'Consultation Fee: ₹100' : 'Consultation Included'),
    painterConfirmed: Boolean(painterConfirmed),
    description: notes,
    notes,
    status,
    createdAt: serverTimestamp(),
    createdAtIso: new Date().toISOString()
  };

  await setDoc(doc(db, 'ServiceBookings', bookingId), payload);
  await setDoc(doc(db, 'bookings', bookingId), payload);

  if (providerId) {
    await createNotification({
      toUserId: providerId,
      fromUserId: customerId,
      type: 'BOOKING_REQUESTED',
      message: `${payload.customerName} requested ${payload.serviceType} for ${effectiveDate || 'TBD'}.`,
      relatedId: bookingId
    });
  }

  return payload;
}

export async function updateServiceBookingStatus({ booking, newStatus, actorId, providerName = '' }) {
  const bookingId = String(booking.bookingId || booking.id);
  const visitDate = booking.visitDate || booking.date || '';
  const isConfirming = newStatus === 'Accepted' || newStatus === 'Confirmed';
  const resolvedStatus = isConfirming ? 'Accepted' : newStatus;
  const updatePayload = {
    status: resolvedStatus,
    ...(isConfirming
      ? {
        painterConfirmed: true,
        assignedProviderId: actorId || booking.assignedProviderId || booking.providerId || '',
        providerId: actorId || booking.providerId || '',
        ...(providerName ? { providerName } : {})
      }
      : {}),
    updatedAt: serverTimestamp()
  };

  await updateDoc(doc(db, 'ServiceBookings', bookingId), updatePayload);
  await setDoc(doc(db, 'bookings', bookingId), updatePayload, { merge: true }).catch(() => { });

  if (isConfirming || newStatus === 'Rejected') {
    await createNotification({
      toUserId: booking.customerId,
      fromUserId: actorId || booking.providerId,
      type: isConfirming ? 'BOOKING_ACCEPTED' : 'BOOKING_REJECTED',
      message: isConfirming
        ? `${providerName || booking.providerName || 'Provider'} accepted your ${booking.serviceType || booking.category} booking${visitDate ? ` for ${visitDate}` : ''}.`
        : `${booking.providerName || 'Provider'} declined your ${booking.serviceType || booking.category} booking.`,
      relatedId: bookingId
    });
  } else if (newStatus === 'Completed' || newStatus === 'Cancelled') {
    const label = newStatus === 'Completed' ? 'completed' : 'cancelled';
    await Promise.all([
      createNotification({
        toUserId: booking.customerId,
        fromUserId: actorId || booking.providerId,
        type: `BOOKING_${newStatus.toUpperCase()}`,
        message: `Your ${booking.category} booking (${visitDate}) has been ${label}.`,
        relatedId: bookingId
      }),
      createNotification({
        toUserId: booking.providerId,
        fromUserId: actorId || booking.customerId,
        type: `BOOKING_${newStatus.toUpperCase()}`,
        message: `${booking.category} booking with ${booking.customerName || 'Customer'} (${visitDate}) has been ${label}.`,
        relatedId: bookingId
      })
    ]);
  }
}

export function subscribeCustomerBookings(customerId, callback) {
  if (!customerId) {
    callback([]);
    return () => { };
  }
  const q = query(
    collection(db, 'ServiceBookings'),
    where('customerId', '==', String(customerId))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(sortByCreatedDesc(list));
    },
    (err) => {
      console.warn('Customer bookings listener error:', err?.message || err);
      callback([]);
    }
  );
}

function isSameServiceType(bookingSvc, providerSvc) {
  const b = String(bookingSvc || '').toLowerCase().trim();
  const p = String(providerSvc || '').toLowerCase().trim();
  if (!p) return true;
  if (!b) return false;
  if (b.includes(p) || p.includes(b)) return true;
  if (b.includes('plumb') && p.includes('plumb')) return true;
  if (b.includes('electric') && p.includes('electric')) return true;
  if (b.includes('paint') && p.includes('paint')) return true;
  if (b.includes('clean') && p.includes('clean')) return true;
  if (b.includes('carpent') && p.includes('carpent')) return true;
  return false;
}

function normalizeCityName(val) {
  const s = String(val || '').toLowerCase().trim().replace(/bengaluru/g, 'bangalore');
  if (
    !s ||
    s.includes('bangal') ||
    s.includes('hessarghatta') ||
    s.includes('rajanukunte') ||
    s.includes('yelahanka') ||
    s.includes('doddaballapur') ||
    s.includes('koramangala') ||
    s.includes('indiranagar') ||
    s.includes('hsr') ||
    s.includes('whitefield') ||
    s.includes('jayanagar')
  ) {
    return 'bangalore';
  }
  return s;
}

export function subscribeProviderBookings(providerId, providerServiceTypeOrCb, providerCityOrUndef, maybeCallback) {
  let providerServiceType = '';
  let providerCity = 'Bengaluru';
  let callback = maybeCallback;

  if (typeof providerServiceTypeOrCb === 'function') {
    callback = providerServiceTypeOrCb;
  } else {
    providerServiceType = providerServiceTypeOrCb || '';
    if (typeof providerCityOrUndef === 'function') {
      callback = providerCityOrUndef;
    } else {
      providerCity = providerCityOrUndef || 'Bengaluru';
    }
  }

  if (!providerId) {
    if (callback) callback([]);
    return () => { };
  }

  const colRef = collection(db, 'ServiceBookings');
  return onSnapshot(
    colRef,
    (snap) => {
      const allList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const pCityNorm = normalizeCityName(providerCity);

      const filtered = allList.filter((b) => {
        const isAssignedToMe =
          String(b.assignedProviderId || '') === String(providerId) ||
          (!b.assignedProviderId && String(b.providerId || '') === String(providerId) && !['open', 'pending'].includes(String(b.status || '').toLowerCase()) && !String(b.status || '').toLowerCase().includes('awaiting'));

        const statusLower = String(b.status || '').toLowerCase();
        const isOpen =
          !b.assignedProviderId &&
          (statusLower === 'open' ||
            statusLower === 'pending' ||
            statusLower.includes('awaiting'));

        if (isAssignedToMe) return true;
        if (isOpen) {
          const bSvc = b.serviceType || b.category || '';
          const bCityNorm = normalizeCityName(b.city || b.userLocation || b.address || 'Bengaluru');
          const withinRadius = b.distanceKm == null || Number(b.distanceKm) <= 30;
          return isSameServiceType(bSvc, providerServiceType) && bCityNorm === pCityNorm && withinRadius;
        }
        return false;
      });

      if (callback) callback(sortByCreatedDesc(filtered));
    },
    (err) => {
      console.warn('Provider bookings listener error:', err?.message || err);
      if (callback) callback([]);
    }
  );
}

// ============================================================
// REVIEWS
// ============================================================
export async function submitReview({
  bookingId = null,
  jobId = null,
  fromUserId,
  fromUserName = '',
  toUserId,
  rating,
  comment = ''
}) {
  if (!fromUserId || !toUserId) throw new Error('Reviewer and target user are required');
  const reviewId = makeId('rev');
  const payload = {
    reviewId,
    id: reviewId,
    bookingId,
    jobId,
    fromUserId: String(fromUserId),
    fromUserName,
    toUserId: String(toUserId),
    rating: Number(rating),
    comment: comment.trim(),
    createdAt: serverTimestamp(),
    createdAtIso: new Date().toISOString()
  };
  await setDoc(doc(db, 'Reviews', reviewId), payload);
  return payload;
}

export async function getReviewsForUser(userId) {
  if (!userId) return [];
  const q = query(collection(db, 'Reviews'), where('toUserId', '==', String(userId)));
  const snap = await getDocs(q);
  return sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}
