import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  increment
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  deliverWorkDayOtp,
  formatSmsReminderKannada
} from './otpService';
import {
  isJobWeekend,
  doesWorkerMatchJobSchedule
} from '../utils/availabilityUtils';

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
  receiverId = null,
  fromUserId = null,
  senderId = null,
  type = 'general',
  message,
  relatedId = null,
  jobId = null,
  applicationId = null,
  chatId = null
}) {
  const targetId = toUserId || receiverId;
  if (!targetId) return null;
  const notificationId = makeId('notif');
  const resolvedSender = senderId || fromUserId || null;
  const resolvedJobId = jobId || (String(type || '').toLowerCase().includes('message') ? null : relatedId) || null;
  const payload = {
    notificationId,
    id: notificationId,
    toUserId: String(targetId),
    receiverId: String(targetId),
    fromUserId: resolvedSender ? String(resolvedSender) : null,
    senderId: resolvedSender ? String(resolvedSender) : null,
    type: type || 'general',
    message,
    relatedId: relatedId || resolvedJobId || chatId || null,
    jobId: resolvedJobId ? String(resolvedJobId) : null,
    applicationId: applicationId ? String(applicationId) : null,
    chatId: chatId ? String(chatId) : null,
    read: false,
    isRead: false,
    createdAt: serverTimestamp(),
    createdAtIso: new Date().toISOString()
  };
  await setDoc(doc(db, 'Notifications', notificationId), payload);
  return payload;
}

export async function fetchUserNotifications(userId) {
  if (!userId) return [];
  const q = query(
    collection(db, 'Notifications'),
    where('toUserId', '==', String(userId))
  );
  const snap = await getDocs(q);
  return sortByCreatedDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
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
  await updateDoc(doc(db, 'Notifications', String(notificationId)), { read: true, isRead: true });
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
    snap.docs.map((d) => updateDoc(doc(db, 'Notifications', d.id), { read: true, isRead: true }))
  );
}

export function isChatMessageNotification(n) {
  const tp = String(n?.type || '').toLowerCase();
  if (tp.includes('message') || tp.includes('chat')) return true;
  if ((tp === '' || tp === 'general') && Boolean(n?.chatId)) return true;
  return false;
}

export async function markMessageNotificationsRead(userId) {
  if (!userId) return;
  const q = query(
    collection(db, 'Notifications'),
    where('toUserId', '==', String(userId)),
    where('read', '==', false)
  );
  const snap = await getDocs(q);
  const msgDocs = snap.docs.filter((d) => isChatMessageNotification(d.data() || {}));
  await Promise.all(
    msgDocs.map((d) => updateDoc(doc(db, 'Notifications', d.id), { read: true, isRead: true }))
  );
}

export async function markActivityNotificationsRead(userId) {
  if (!userId) return;
  const q = query(
    collection(db, 'Notifications'),
    where('toUserId', '==', String(userId)),
    where('read', '==', false)
  );
  const snap = await getDocs(q);
  const activityDocs = snap.docs.filter((d) => !isChatMessageNotification(d.data() || {}));
  await Promise.all(
    activityDocs.map((d) => updateDoc(doc(db, 'Notifications', d.id), { read: true, isRead: true }))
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

export function isRecruitmentJob(job) {
  const t = String(job?.type || job?.jobType || job?.workType || job?.employmentType || '')
    .toLowerCase()
    .trim();
  if (!t) return false;
  if (t === 'gig' || t === 'gig_work') return false;
  return (
    t.includes('part') ||
    t.includes('full') ||
    t === 'parttime' ||
    t === 'fulltime' ||
    t === 'part_full_time'
  );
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
    workSchedule: jobData.workSchedule || (jobData.date ? 'SPECIFIC_DATE' : 'FULL_WEEK'),
    isWeekend: isJobWeekend({
      workSchedule: jobData.workSchedule,
      date: jobData.date || jobData.workDate,
      isWeekend: jobData.isWeekend
    }),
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

  // Notify matching workers (never notify WEEKENDS_ONLY workers for weekday jobs)
  try {
    const wpSnap = await getDocs(collection(db, 'workerProfiles'));
    await Promise.all(
      wpSnap.docs.map(async (d) => {
        const wp = d.data() || {};
        const wid = wp.userId || d.id;
        if (!wid || String(wid) === String(jobData.employerId)) return;
        if (!doesWorkerMatchJobSchedule(wp.availability, payload)) return;
        await createNotification({
          userId: String(wid),
          type: 'new_job',
          title: payload.isWeekend ? 'New Weekend Job Available' : 'New Job Available',
          message: `${payload.title} in ${payload.location || 'Bengaluru'}`,
          relatedId: postId,
          jobId: postId
        }).catch(() => {});
      })
    );
  } catch (err) {
    console.warn('Matching worker notification warning:', err?.message || err);
  }

  return payload;
}

const ACCEPTED_APPLICATION_STATUSES = new Set([
  'accepted',
  'confirmed',
  'hired',
  'started',
  'verified',
  'completed',
  'verified_work_started',
  'awaiting_meeting_verification'
]);

export function isAcceptedApplicationStatus(status) {
  return ACCEPTED_APPLICATION_STATUSES.has(String(status || '').trim().toLowerCase());
}

export async function hasAcceptedWorkerForJob(jobPostId, jobDoc = null) {
  if (!jobPostId) return false;
  if (jobDoc) {
    const { acceptedCount } = normalizeJobCounts(jobDoc);
    if (acceptedCount > 0 || (Array.isArray(jobDoc.confirmedWorkerIds) && jobDoc.confirmedWorkerIds.length > 0)) {
      return true;
    }
  }
  const q = query(collection(db, 'JobApplications'), where('jobPostId', '==', String(jobPostId)));
  const snap = await getDocs(q);
  return snap.docs.some((d) => isAcceptedApplicationStatus(d.data()?.status));
}

export function subscribeEmployerJobApplications(employerId, callback) {
  if (!employerId) {
    callback([]);
    return () => { };
  }
  const q = query(
    collection(db, 'JobApplications'),
    where('employerId', '==', String(employerId))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((a) => String(a.status || '').toLowerCase() !== 'withdrawn');
      callback(sortByCreatedDesc(list));
    },
    (err) => {
      console.warn('Employer applications listener error:', err?.message || err);
      callback([]);
    }
  );
}

export function subscribeEmployerAcceptedJobIds(employerId, callback) {
  if (!employerId) {
    callback(new Set());
    return () => { };
  }
  const q = query(collection(db, 'JobApplications'), where('employerId', '==', String(employerId)));
  return onSnapshot(
    q,
    (snap) => {
      const locked = new Set();
      snap.docs.forEach((d) => {
        const data = d.data();
        if (isAcceptedApplicationStatus(data?.status) && data?.jobPostId) {
          locked.add(String(data.jobPostId));
        }
      });
      callback(locked);
    },
    (err) => {
      console.warn('Employer accepted jobs listener error:', err?.message || err);
      callback(new Set());
    }
  );
}

export async function updateJobPost(jobPostId, updates) {
  const id = String(jobPostId || '');
  if (!id) throw new Error('Job ID is required');
  const postRef = doc(db, 'JobPosts', id);
  const postSnap = await getDoc(postRef);
  if (!postSnap.exists()) {
    throw new Error('Job post not found.');
  }
  const currentJob = postSnap.data();

  // Enforce edit-lock: reject if any worker has been accepted/confirmed/hired
  const locked = await hasAcceptedWorkerForJob(id, currentJob);
  if (locked) {
    throw new Error('Cannot edit accepted job');
  }

  const reqCount = updates.requiredWorkers !== undefined || updates.workersRequired !== undefined
    ? Math.max(1, Number(updates.requiredWorkers || updates.workersRequired || 1))
    : undefined;

  const cleanUpdates = {
    ...updates,
    ...(reqCount !== undefined ? { requiredWorkers: reqCount, workersRequired: reqCount } : {}),
    updatedAt: serverTimestamp(),
    updatedAtIso: new Date().toISOString()
  };

  await updateDoc(postRef, cleanUpdates);

  // Also sync updated job details to pending applications so applicants see updated info
  try {
    const appsQ = query(collection(db, 'JobApplications'), where('jobPostId', '==', id));
    const appsSnap = await getDocs(appsQ);
    const appPatch = {
      ...(cleanUpdates.title ? { jobTitle: cleanUpdates.title } : {}),
      ...(cleanUpdates.location ? { location: cleanUpdates.location } : {}),
      ...(cleanUpdates.payment !== undefined && cleanUpdates.payment !== null
        ? { dailyWage: Number(cleanUpdates.payment), salary: Number(cleanUpdates.payment) }
        : cleanUpdates.salary !== undefined && cleanUpdates.salary !== null
        ? { dailyWage: Number(cleanUpdates.salary), salary: Number(cleanUpdates.salary) }
        : {}),
      updatedAt: serverTimestamp()
    };
    await Promise.all(
      appsSnap.docs
        .filter((d) => !isAcceptedApplicationStatus(d.data()?.status))
        .map((d) => updateDoc(doc(db, 'JobApplications', d.id), appPatch).catch(() => { }))
    );
  } catch (err) {
    console.warn('Pending application sync warning:', err?.message || err);
  }

  return { id, ...currentJob, ...cleanUpdates };
}

export async function deleteJobPost(jobPostId, employerId = null) {
  const id = String(jobPostId || '');
  if (!id) throw new Error('Job ID is required');
  const postRef = doc(db, 'JobPosts', id);
  const postSnap = await getDoc(postRef);
  if (!postSnap.exists()) {
    return { deleted: false, notFound: true, id };
  }
  const postData = postSnap.data();
  if (employerId && postData?.employerId && String(postData.employerId) !== String(employerId)) {
    throw new Error('You can only delete your own jobs.');
  }

  // Delete/cancel all applications for this job and notify affected workers
  try {
    const appsQ = query(collection(db, 'JobApplications'), where('jobPostId', '==', id));
    const appsSnap = await getDocs(appsQ);
    const notifiedWorkers = new Set();
    await Promise.all(
      appsSnap.docs.map(async (appDoc) => {
        const appData = appDoc.data() || {};
        const wId = appData.workerId || appData.applicantId;
        if (wId && !notifiedWorkers.has(String(wId))) {
          notifiedWorkers.add(String(wId));
          await createNotification({
            userId: String(wId),
            type: 'job_deleted',
            title: 'Job Deleted by Employer',
            message: `This job was deleted by employer (${postData?.title || 'Job Post'}).`,
            relatedId: id,
            jobId: id
          }).catch(() => {});
        }
        await deleteDoc(doc(db, 'JobApplications', appDoc.id)).catch(() => {});
      })
    );
  } catch (err) {
    console.warn('Application cleanup warning on job delete:', err?.message || err);
  }

  await deleteDoc(postRef);
  return { deleted: true, id };
}

export async function closeJobPost(jobPostId, employerId = null) {
  const id = String(jobPostId || '');
  if (!id) throw new Error('Job ID is required');
  const postRef = doc(db, 'JobPosts', id);
  const postSnap = await getDoc(postRef);
  if (!postSnap.exists()) {
    return { closed: false, notFound: true, id };
  }
  const postData = postSnap.data();
  if (employerId && postData?.employerId && String(postData.employerId) !== String(employerId)) {
    throw new Error('You can only close your own jobs.');
  }
  await updateDoc(postRef, {
    status: 'CLOSED',
    closedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedAtIso: new Date().toISOString()
  });
  return { closed: true, id };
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

export async function rateWorkerByEmployer({
  application,
  employerId,
  employerName = 'Employer',
  rating,
  performance = null,
  behaviour = null,
  workQuality = null,
  comment = ''
}) {
  const workerId = String(application.workerId || '');
  const appId = String(application.applicationId || application.id || '');
  const computedAvg =
    performance && behaviour && workQuality
      ? Math.round(((Number(performance) + Number(behaviour) + Number(workQuality)) / 3) * 10) / 10
      : Number(rating || 5);
  const numericRating = Math.min(5, Math.max(1, computedAvg));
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

  // Clear any unread rate_worker Activity notifications for this application
  if (employerId) {
    try {
      const nq = query(
        collection(db, 'Notifications'),
        where('toUserId', '==', String(employerId)),
        where('read', '==', false)
      );
      const nSnap = await getDocs(nq);
      const rateDocs = nSnap.docs.filter((d) => {
        const nd = d.data() || {};
        return String(nd.type || '').toLowerCase() === 'rate_worker' && String(nd.applicationId || '') === appId;
      });
      await Promise.all(
        rateDocs.map((d) => updateDoc(doc(db, 'Notifications', d.id), { read: true, isRead: true }))
      );
    } catch {}
  }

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
    jobId: jobPostId,
    workerId,
    workerName: workerUser.fullName || workerUser.name || 'Worker',
    workerPhone: workerUser.mobileNumber || workerUser.phone || '',
    workerPhoto: workerUser.profilePhoto || workerUser.photoUrl || '',
    employerId,
    postedBy: employerId,
    jobTitle: jobPost.title || jobPost.category || 'Job',
    jobType: jobPost.type || 'gig',
    appliedAt: serverTimestamp(),
    appliedAtIso: nowIso,
    applicationDate: nowIso,
    status: 'Applied'
  };

  await incrementWorkerStat(workerId, 'totalApplied', 1);
  await setDoc(doc(db, 'JobApplications', applicationId), payload);

  await createNotification({
    toUserId: employerId,
    fromUserId: workerId,
    senderId: workerId,
    type: 'new_application',
    message: `${payload.workerName} applied for "${payload.jobTitle}".`,
    relatedId: jobPostId,
    jobId: jobPostId,
    applicationId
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

export async function updateApplicationStatus({ application, newStatus, employerId, employerName = '' }) {
  const applicationId = String(application.applicationId || application.id);
  const prevStatus = application.status;
  const prevLower = String(prevStatus || '').toLowerCase();
  const nextLower = String(newStatus || '').toLowerCase();

  if (newStatus === 'Accepted' && prevLower === 'accepted') {
    throw new Error('Already accepted');
  }
  if (prevStatus === newStatus) return;

  const jobPostId = String(application.jobPostId);
  const jobRef = doc(db, 'JobPosts', jobPostId);
  const jobSnap = await getDoc(jobRef).catch(() => null);
  const currentJob = jobSnap?.exists() ? jobSnap.data() : {};
  const { requiredWorkers, acceptedCount } = normalizeJobCounts(currentJob);
  const isRecruitment = isRecruitmentJob(currentJob) || isRecruitmentJob(application);

  // Enforce rule: Employer CANNOT mark Completed before OTP verification (for Gig jobs only)
  const isOtpVerified =
    prevLower === 'started' ||
    prevLower === 'verified' ||
    application.otpStatus === 'verified';
  if (nextLower === 'completed' && !isRecruitment && !isOtpVerified) {
    throw new Error('First verify OTP to start work.');
  }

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
  } else if (newStatus === 'Hired' && prevStatus !== 'Hired') {
    await updateDoc(jobRef, {
      status: 'COMPLETED',
      hiredAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});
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

  const nowIso = new Date().toISOString();
  const completedTimeLabel = new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  await updateDoc(doc(db, 'JobApplications', applicationId), {
    status: newStatus,
    ...(nextLower === 'hired'
      ? {
        hiredAt: nowIso,
        otpStatus: 'not_required'
      }
      : {}),
    ...(nextLower === 'completed'
      ? {
        completedAt: nowIso,
        completedTimeLabel,
        otpStatus: 'expired'
      }
      : {}),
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
    // Automatically create a chat thread between employer and accepted worker
    const resolvedEmpId = String(employerId || currentJob?.employerId || application.employerId || '');
    const resolvedWorkerId = String(application.workerId || '');
    if (resolvedEmpId && resolvedWorkerId) {
      const thread = await createOrGetChatThread({
        jobId: jobPostId,
        jobTitle: currentJob?.title || application.jobTitle || 'Job',
        employerId: resolvedEmpId,
        employerName: currentJob?.employerName || currentJob?.organisationName || 'Employer',
        workerId: resolvedWorkerId,
        workerName: application.workerName || 'Worker',
        initialSystemMessage: `You accepted ${application.workerName || 'worker'} for this job`
      }).catch((err) => {
        console.warn('Auto chat thread warning:', err?.message || err);
        return null;
      });

      const resolvedWorkDate = resolveApplicationWorkDate(application, currentJob);
      await updateDoc(doc(db, 'JobApplications', applicationId), {
        workDate: resolvedWorkDate,
        employerPhone: currentJob?.employerPhone || application.employerPhone || '',
        location: currentJob?.location || application.location || ''
      }).catch(() => {});

      const enrichedApp = {
        ...application,
        id: applicationId,
        applicationId,
        jobPostId,
        employerId: resolvedEmpId,
        workerId: resolvedWorkerId,
        workDate: resolvedWorkDate,
        status: 'Accepted'
      };
      await ensureWorkRemindersForApplication({
        application: enrichedApp,
        job: currentJob,
        threadId: thread?.threadId || thread?.id || buildChatThreadId(jobPostId, resolvedEmpId, resolvedWorkerId)
      }).catch(() => {});
    }
  } else if (newStatus === 'Hired' && prevStatus !== 'Hired') {
    await updateDoc(jobRef, {
      status: 'COMPLETED',
      hiredAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});
  } else if (newStatus === 'Completed' && prevStatus !== 'Completed') {
    await updateDoc(jobRef, {
      status: 'COMPLETED',
      completedAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});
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
  } else if (newStatus === 'Hired' && prevStatus !== 'Hired') {
    await updateDoc(jobRef, {
      status: 'COMPLETED',
      hiredAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});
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

  if (newStatus === 'Accepted' || newStatus === 'Rejected' || newStatus === 'Hired' || newStatus === 'Not Selected') {
    const notifType =
      newStatus === 'Hired'
        ? 'application_hired'
        : newStatus === 'Accepted'
        ? 'application_accepted'
        : 'application_rejected';
    const jobTitleText = application.jobTitle || currentJob?.title || 'Job';
    const notifMessage =
      newStatus === 'Hired'
        ? `Hired for ${jobTitleText}`
        : newStatus === 'Accepted'
        ? `Your application for "${jobTitleText}" was Accepted!`
        : newStatus === 'Not Selected'
        ? `Not Selected for "${jobTitleText}".`
        : `Your application for "${jobTitleText}" was Rejected.`;
    await createNotification({
      toUserId: application.workerId,
      fromUserId: employerId || application.employerId,
      senderId: employerId || application.employerId,
      type: notifType,
      message: notifMessage,
      relatedId: jobPostId,
      jobId: jobPostId,
      applicationId
    });
    if (newStatus === 'Hired' && !application.employerRated) {
      const resolvedEmpId = String(employerId || application.employerId || currentJob?.employerId || '');
      const wName = application.workerName || 'Worker';
      if (resolvedEmpId) {
        await createNotification({
          toUserId: resolvedEmpId,
          fromUserId: application.workerId || resolvedEmpId,
          senderId: application.workerId || resolvedEmpId,
          type: 'rate_worker',
          message: `Hired ${wName} for ${jobTitleText} - Please rate ${wName}`,
          jobId: jobPostId,
          applicationId,
          relatedId: jobPostId
        }).catch(() => {});
      }
    }
  } else if (newStatus === 'Completed') {
    const resolvedEmpId = String(employerId || application.employerId || currentJob?.employerId || '');
    const resolvedEmpName = employerName || currentJob?.employerName || currentJob?.organisationName || 'Employer';
    const jobTitle = application.jobTitle || currentJob?.title || 'Job';
    const tid = buildChatThreadId(jobPostId, resolvedEmpId, application.workerId);
    const completionMsg = `Your work for ${jobTitle} is marked Completed by ${resolvedEmpName}. Thank you!`;

    await createNotification({
      toUserId: application.workerId,
      fromUserId: resolvedEmpId,
      senderId: resolvedEmpId,
      type: 'job_completed',
      message: completionMsg,
      relatedId: jobPostId,
      jobId: jobPostId,
      applicationId,
      chatId: tid
    });

    if (tid) {
      const msgId = makeId('msg');
      await setDoc(doc(db, 'ChatThreads', tid, 'messages', msgId), {
        id: msgId,
        threadId: tid,
        senderId: 'system',
        senderName: 'LocalConnect',
        text: `✓ Work Completed at ${completedTimeLabel} — ${completionMsg}`,
        isSystem: true,
        timestamp: nowIso,
        createdAt: serverTimestamp()
      }).catch(() => {});
      await updateDoc(doc(db, 'ChatThreads', tid), {
        lastMessage: `Work Completed at ${completedTimeLabel}`,
        lastMessageAt: nowIso,
        updatedAt: serverTimestamp()
      }).catch(() => {});
    }
  }
}

export async function markApplicationIncomplete({ application, employerId, employerName = '', reason = 'Left Early' }) {
  const applicationId = String(application.applicationId || application.id);
  const jobPostId = String(application.jobPostId || '');
  const nowIso = new Date().toISOString();
  const timeLabel = new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  await updateDoc(doc(db, 'JobApplications', applicationId), {
    status: 'incomplete',
    incompleteReason: reason,
    incompleteAt: nowIso,
    incompleteTimeLabel: timeLabel,
    otpStatus: 'expired',
    updatedAt: serverTimestamp()
  });

  if (String(reason).toLowerCase().includes('no-show') || String(reason).toLowerCase().includes('no show')) {
    await incrementWorkerStat(application.workerId, 'totalNoShow', 1).catch(() => {});
  } else {
    await incrementWorkerStat(application.workerId, 'totalCancelled', 1).catch(() => {});
  }

  const resolvedEmpId = String(employerId || application.employerId || '');
  const jobTitle = application.jobTitle || 'Job';
  const tid = buildChatThreadId(jobPostId, resolvedEmpId, application.workerId);
  const msg = `Work for ${jobTitle} was marked incomplete (${reason}) by ${employerName || 'Employer'}.`;

  await createNotification({
    toUserId: application.workerId,
    fromUserId: resolvedEmpId,
    senderId: resolvedEmpId,
    type: 'job_incomplete',
    message: msg,
    relatedId: jobPostId,
    jobId: jobPostId,
    applicationId,
    chatId: tid
  }).catch(() => {});

  if (tid) {
    const msgId = makeId('msg');
    await setDoc(doc(db, 'ChatThreads', tid, 'messages', msgId), {
      id: msgId,
      threadId: tid,
      senderId: 'system',
      senderName: 'LocalConnect',
      text: `⚠️ ${msg}`,
      isSystem: true,
      timestamp: nowIso,
      createdAt: serverTimestamp()
    }).catch(() => {});
  }

  return { success: true, status: 'incomplete', reason, timeLabel };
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
    requesterId: customerId,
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
  reviewerRole = 'CUSTOMER',
  targetRole = 'SERVICE_PROVIDER',
  rating,
  comment = ''
}) {
  if (!fromUserId || !toUserId) throw new Error('Reviewer and target user are required');
  if (String(fromUserId) === String(toUserId)) {
    throw new Error('You cannot review yourself.');
  }
  const numericRating = Math.min(5, Math.max(1, Number(rating || 5)));
  const cleanComment = String(comment || '').trim();
  const nowIso = new Date().toISOString();

  if (bookingId) {
    const existingQ = query(
      collection(db, 'Reviews'),
      where('bookingId', '==', String(bookingId)),
      where('fromUserId', '==', String(fromUserId))
    );
    const existingSnap = await getDocs(existingQ);
    if (!existingSnap.empty) {
      throw new Error('You have already rated this booking.');
    }
  }

  const reviewId = makeId('rev');
  const payload = {
    reviewId,
    id: reviewId,
    bookingId: bookingId ? String(bookingId) : null,
    jobId: jobId ? String(jobId) : null,
    fromUserId: String(fromUserId),
    reviewer: String(fromUserId),
    fromUserName,
    authorName: fromUserName || 'Customer',
    toUserId: String(toUserId),
    reviewedProvider: String(toUserId),
    reviewerRole,
    targetRole,
    rating: numericRating,
    comment: cleanComment,
    reviewText: cleanComment,
    createdAt: serverTimestamp(),
    createdAtIso: nowIso
  };
  await setDoc(doc(db, 'Reviews', reviewId), payload);

  if (bookingId) {
    const bookingReviewUpdate = {
      reviewedByCustomer: true,
      customerRating: numericRating,
      customerReview: cleanComment,
      reviewedAtIso: nowIso,
      updatedAt: serverTimestamp()
    };
    await Promise.all([
      setDoc(doc(db, 'ServiceBookings', String(bookingId)), bookingReviewUpdate, { merge: true }).catch(() => {}),
      setDoc(doc(db, 'bookings', String(bookingId)), bookingReviewUpdate, { merge: true }).catch(() => {})
    ]);
  }

  // Recompute provider profile rating from ONLY customer reviews TO this provider
  try {
    const targetQ = query(collection(db, 'Reviews'), where('toUserId', '==', String(toUserId)));
    const targetSnap = await getDocs(targetQ);
    const customerReviews = targetSnap.docs
      .map((d) => d.data())
      .filter((r) => String(r.reviewerRole || '').toUpperCase() !== 'SERVICE_PROVIDER');
    const reviewCount = customerReviews.length;
    const avgRating = reviewCount > 0
      ? Math.round((customerReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewCount) * 10) / 10
      : 0;

    const ratingUpdate = {
      avgRating,
      rating: avgRating,
      reviewCount,
      updatedAt: serverTimestamp()
    };
    await Promise.all([
      setDoc(
        doc(db, 'workerStats', String(toUserId)),
        { userId: String(toUserId), ratingAvg: avgRating, ratingCount: reviewCount, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {}),
      setDoc(doc(db, 'ServiceProviderProfiles', String(toUserId)), ratingUpdate, { merge: true }).catch(() => {}),
      setDoc(doc(db, 'serviceProviders', String(toUserId)), ratingUpdate, { merge: true }).catch(() => {}),
      setDoc(doc(db, 'users', String(toUserId)), ratingUpdate, { merge: true }).catch(() => {})
    ]);
  } catch (err) {
    console.warn('Could not update provider rating summary:', err?.message || err);
  }

  return payload;
}

// ============================================================
// WORK-DAY REMINDERS & OTP VERIFICATION
// ============================================================
export function getLocalTodayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveApplicationWorkDate(application, job = null) {
  const raw = String(application?.workDate || job?.date || job?.workDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = raw ? new Date(raw) : null;
  if (parsed && !Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return getLocalTodayYmd();
}

function parseYmdLocalMidnight(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export async function ensureWorkRemindersForApplication({ application, job = null, threadId = null }) {
  if (!application) return;
  const appId = String(application.applicationId || application.id || '');
  if (!appId) return;

  const stLower = String(application.status || '').toLowerCase();
  if (stLower !== 'accepted') return;

  const workDate = resolveApplicationWorkDate(application, job);
  const workMidnight = parseYmdLocalMidnight(workDate);
  const now = new Date();
  const todayYmd = getLocalTodayYmd();

  const threeDaysBefore = new Date(workMidnight.getTime() - 3 * 24 * 60 * 60 * 1000);
  const oneDayBefore = new Date(workMidnight.getTime() - 1 * 24 * 60 * 60 * 1000);
  const morning7am = new Date(workMidnight.getFullYear(), workMidnight.getMonth(), workMidnight.getDate(), 7, 0, 0, 0);

  const jobTitle = job?.title || application.jobTitle || 'Job';
  const loc = job?.location || application.location || 'work location';
  const startLabel = (job?.timings || job?.workingHours || '9 AM').split('-')[0].trim() || '9 AM';
  const sent = { ...(application.remindersSent || {}) };

  const remindersToSend = [];
  if (!sent['3d'] && now >= threeDaysBefore && todayYmd < workDate) {
    remindersToSend.push({
      key: '3d',
      text: `Only 3 more days left for ${jobTitle} job. Be ready.`
    });
  }
  if (!sent['1d'] && now >= oneDayBefore && todayYmd < workDate) {
    remindersToSend.push({
      key: '1d',
      text: `Tomorrow is your work day at ${jobTitle}. Be ready at ${startLabel}. Location: ${loc}.`
    });
  }
  if (!sent['7am'] && (now >= morning7am || todayYmd === workDate)) {
    remindersToSend.push({
      key: '7am',
      text: `Today is your work day! Reach on time. Your OTP will come in WhatsApp/SMS + Call.`
    });
  }

  if (remindersToSend.length === 0) return;

  const resolvedThreadId =
    threadId ||
    buildChatThreadId(application.jobPostId || job?.id, application.employerId || job?.employerId, application.workerId);
  const updatedSent = { ...sent };
  const workerDoc = application.workerId ? await getUserDoc(application.workerId).catch(() => null) : null;
  const workerHasWhatsApp = workerDoc?.hasWhatsApp !== undefined ? Boolean(workerDoc.hasWhatsApp) : true;
  const workerPhone = application.workerPhone || workerDoc?.mobileNumber || workerDoc?.phone || '';

  for (const r of remindersToSend) {
    updatedSent[r.key] = true;
    const smsKannadaText = !workerHasWhatsApp
      ? formatSmsReminderKannada({ key: r.key, jobTitle, startLabel, location: loc })
      : '';
    if (!workerHasWhatsApp && workerPhone) {
      console.log(`SMS_SENT_TO: ${workerPhone}, REMINDER: ${smsKannadaText}`);
    }
    await createNotification({
      toUserId: application.workerId,
      fromUserId: application.employerId || job?.employerId || null,
      type: 'work_reminder',
      message: smsKannadaText ? `${r.text} (SMS: ${smsKannadaText})` : r.text,
      jobId: application.jobPostId || job?.id || null,
      applicationId: appId,
      chatId: resolvedThreadId,
      relatedId: resolvedThreadId
    }).catch(() => {});

    if (resolvedThreadId) {
      const msgId = makeId('msg');
      const nowIso = new Date().toISOString();
      await setDoc(doc(db, 'ChatThreads', resolvedThreadId, 'messages', msgId), {
        id: msgId,
        threadId: resolvedThreadId,
        senderId: 'system',
        senderName: 'LocalConnect Reminder',
        text: `⏰ ${r.text}`,
        isSystem: true,
        isReminder: true,
        reminderKey: r.key,
        timestamp: nowIso,
        createdAt: serverTimestamp()
      }).catch(() => {});
    }
  }

  await updateDoc(doc(db, 'JobApplications', appId), {
    remindersSent: updatedSent,
    updatedAt: serverTimestamp()
  }).catch(() => {});
}

export async function ensureWorkDayOtpForApplication(application, job = null, threadId = null, { forceGenerate = false } = {}) {
  if (!application) return null;
  const appId = String(application.applicationId || application.id || '');
  if (!appId) return null;

  // Part-time / Full-time recruitment jobs NEVER use OTP
  if (isRecruitmentJob(job) || isRecruitmentJob(application)) {
    return application;
  }

  const stLower = String(application.status || '').toLowerCase();
  if (stLower !== 'accepted') return application;
  if (application.otpStatus === 'verified' || stLower === 'started' || stLower === 'verified') {
    return application;
  }

  // OTP is ONLY generated when employer clicks "Verify Worker Arrival / Enter OTP"
  if (!forceGenerate && !application.otp) {
    return application;
  }

  const workDate = resolveApplicationWorkDate(application, job);
  let otp = application.otp;
  const nowIso = new Date().toISOString();
  const patch = {};

  if (!otp) {
    otp = String(Math.floor(1000 + Math.random() * 9000));
    patch.otp = otp;
    patch.otpStatus = 'active';
    patch.workDate = workDate;
    patch.otpGeneratedAt = nowIso;
    patch.otpFailedAttempts = 0;
    patch.otpLockedUntil = null;
    patch.otpCallAttempts = 0;

    // Trigger strict 2-channel delivery (WhatsApp + Call OR SMS + Call)
    const workerDoc = application.workerId ? await getUserDoc(application.workerId).catch(() => null) : null;
    const workerHasWhatsApp = workerDoc?.hasWhatsApp !== undefined ? Boolean(workerDoc.hasWhatsApp) : true;
    const workerPhone = application.workerPhone || workerDoc?.mobileNumber || workerDoc?.phone || '';
    const delivery = await deliverWorkDayOtp({
      phone: workerPhone,
      otp,
      jobTitle: job?.title || application.jobTitle || 'Job',
      hasWhatsApp: workerHasWhatsApp,
      playAudio: false
    }).catch(() => null);
    if (delivery) {
      patch.otpChannels = delivery.channels;
      patch.otpDeliveryLabel = delivery.label;
    }
  } else if (!application.otpStatus) {
    patch.otpStatus = 'active';
  }

  if (!application.otpNotifSent && application.workerId && otp) {
    patch.otpNotifSent = true;
    const jobTitle = job?.title || application.jobTitle || 'Job';
    const empName = job?.employerName || application.employerName || 'Employer';
    await createNotification({
      toUserId: application.workerId,
      fromUserId: application.employerId || job?.employerId || null,
      senderId: application.employerId || job?.employerId || null,
      type: 'work_otp',
      message: `Your Work OTP for ${jobTitle} is ${otp} - Share it with ${empName} to start work`,
      jobId: application.jobPostId || job?.id || null,
      applicationId: appId,
      relatedId: application.jobPostId || job?.id || appId
    }).catch(() => {});
  }

  if (Object.keys(patch).length > 0) {
    patch.updatedAt = serverTimestamp();
    await updateDoc(doc(db, 'JobApplications', appId), patch).catch(() => {});
  }

  return { ...application, ...patch, otp, otpStatus: patch.otpStatus || application.otpStatus || 'active', workDate };
}

export async function getApplicationForChatThread(thread) {
  if (!thread?.jobId || !thread?.workerId) return null;
  const q = query(
    collection(db, 'JobApplications'),
    where('jobPostId', '==', String(thread.jobId)),
    where('workerId', '==', String(thread.workerId))
  );
  const snap = await getDocs(q);
  const appDoc = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .find((a) => String(a.status || '').toLowerCase() !== 'withdrawn');
  if (!appDoc) return null;

  const jobSnap = await getDoc(doc(db, 'JobPosts', String(thread.jobId))).catch(() => null);
  const jobData = jobSnap?.exists() ? { id: jobSnap.id, ...jobSnap.data() } : null;

  const tid = thread.threadId || thread.id;
  await ensureWorkRemindersForApplication({ application: appDoc, job: jobData, threadId: tid }).catch(() => {});
  return {
    application: appDoc,
    job: jobData
  };
}

export async function verifyWorkDayOtp({ applicationId, enteredOtp, employerId }) {
  const appId = String(applicationId || '');
  if (!appId) throw new Error('Application ID required');
  const appRef = doc(db, 'JobApplications', appId);
  const appSnap = await getDoc(appRef);
  if (!appSnap.exists()) throw new Error('Application not found');

  const app = { id: appSnap.id, ...appSnap.data() };
  if (app.otpStatus === 'verified' || String(app.status || '').toLowerCase() === 'started') {
    throw new Error('Worker arrival is already verified.');
  }

  // Check 5-minute lockout after 3 wrong attempts
  if (app.otpLockedUntil) {
    const lockUntilMs = new Date(app.otpLockedUntil).getTime();
    if (!Number.isNaN(lockUntilMs) && Date.now() < lockUntilMs) {
      const minsLeft = Math.ceil((lockUntilMs - Date.now()) / 60000);
      throw new Error(`Too many wrong attempts. Locked for ${minsLeft} min(s).`);
    }
  }

  const jobSnap = app.jobPostId
    ? await getDoc(doc(db, 'JobPosts', String(app.jobPostId))).catch(() => null)
    : null;
  const jobData = jobSnap?.exists() ? { id: jobSnap.id, ...jobSnap.data() } : null;

  // Ensure OTP is generated if employer clicked Verify Worker Arrival
  const ensured = await ensureWorkDayOtpForApplication(app, jobData, null, { forceGenerate: true });
  const activeOtp = String(ensured?.otp || app.otp || '').trim();
  if (!activeOtp) {
    throw new Error('OTP is only active on the scheduled work date.');
  }

  const cleanedInput = String(enteredOtp || '').replace(/\D/g, '').trim();
  if (cleanedInput.length !== 4) {
    throw new Error('Please enter the 4-digit OTP.');
  }

  const nowIso = new Date().toISOString();
  if (cleanedInput === activeOtp) {
    const timeLabel = new Date(nowIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    await updateDoc(appRef, {
      status: 'started',
      otpStatus: 'verified',
      otp: null,
      workStartedAt: nowIso,
      workStartedTimeLabel: timeLabel,
      otpFailedAttempts: 0,
      otpLockedUntil: null,
      verifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    const resolvedEmpId = String(employerId || app.employerId || '');
    const tid = buildChatThreadId(app.jobPostId, resolvedEmpId, app.workerId);
    const msgId = makeId('msg');
    await setDoc(doc(db, 'ChatThreads', tid, 'messages', msgId), {
      id: msgId,
      threadId: tid,
      senderId: 'system',
      senderName: 'LocalConnect',
      text: `✓ Worker Verified - Work Started at ${timeLabel}`,
      isSystem: true,
      timestamp: nowIso,
      createdAt: serverTimestamp()
    }).catch(() => {});
    await updateDoc(doc(db, 'ChatThreads', tid), {
      lastMessage: `Work Started at ${timeLabel}`,
      lastMessageAt: nowIso,
      updatedAt: serverTimestamp()
    }).catch(() => {});

    await createNotification({
      toUserId: app.workerId,
      fromUserId: resolvedEmpId,
      type: 'work_started',
      message: `You are verified for today! Work started at ${timeLabel}.`,
      jobId: app.jobPostId,
      applicationId: appId,
      chatId: tid,
      relatedId: app.jobPostId
    }).catch(() => {});

    return { success: true, workStartedAt: nowIso, timeLabel };
  }

  // Wrong OTP handling: 3 attempts -> 5 min lock
  const prevAttempts = Number(app.otpFailedAttempts || 0);
  const nextAttempts = prevAttempts + 1;
  if (nextAttempts >= 3) {
    const lockUntil = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    await updateDoc(appRef, {
      otpFailedAttempts: 3,
      otpLockedUntil: lockUntil,
      updatedAt: serverTimestamp()
    });
    throw new Error('Wrong OTP. Too many attempts — locked for 5 minutes.');
  }

  await updateDoc(appRef, {
    otpFailedAttempts: nextAttempts,
    updatedAt: serverTimestamp()
  });
  throw new Error(`Wrong OTP. Ask worker again. (${3 - nextAttempts} attempts left)`);
}

export async function getReviewsForUser(userId) {
  if (!userId) return [];
  const q = query(collection(db, 'Reviews'), where('toUserId', '==', String(userId)));
  const snap = await getDocs(q);
  const list = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => String(r.reviewerRole || '').toUpperCase() !== 'SERVICE_PROVIDER');
  return sortByCreatedDesc(list);
}

// ============================================================
// CHAT THREADS & MESSAGES (Job-linked Employer <-> Worker)
// ============================================================
export function buildChatThreadId(jobId, employerId, workerId) {
  return `chat_${String(jobId)}_${String(employerId)}_${String(workerId)}`;
}

export async function createOrGetChatThread({
  jobId,
  jobTitle = 'Job',
  employerId,
  employerName = 'Employer',
  workerId,
  workerName = 'Worker',
  initialSystemMessage = ''
}) {
  const jid = String(jobId || '');
  const eid = String(employerId || '');
  const wid = String(workerId || '');
  if (!jid || !eid || !wid) throw new Error('jobId, employerId, and workerId are required');

  const threadId = buildChatThreadId(jid, eid, wid);
  const threadRef = doc(db, 'ChatThreads', threadId);
  const existing = await getDoc(threadRef).catch(() => null);
  const nowIso = new Date().toISOString();

  if (existing?.exists()) {
    return { id: existing.id, ...existing.data() };
  }

  const starterMsg = initialSystemMessage || `You accepted ${workerName} for this job`;
  const threadPayload = {
    threadId,
    id: threadId,
    jobId: jid,
    jobTitle,
    employerId: eid,
    employerName,
    workerId: wid,
    workerName,
    participants: [eid, wid],
    lastMessage: starterMsg,
    lastMessageAt: nowIso,
    createdAt: serverTimestamp(),
    createdAtIso: nowIso,
    updatedAt: serverTimestamp()
  };

  await setDoc(threadRef, threadPayload);

  const msgId = makeId('msg');
  await setDoc(doc(db, 'ChatThreads', threadId, 'messages', msgId), {
    id: msgId,
    threadId,
    senderId: 'system',
    senderName: 'LocalConnect',
    text: starterMsg,
    isSystem: true,
    timestamp: nowIso,
    createdAt: serverTimestamp()
  });

  return threadPayload;
}

export function subscribeUserChatThreads(userId, callback) {
  if (!userId) {
    callback([]);
    return () => { };
  }
  const q = query(
    collection(db, 'ChatThreads'),
    where('participants', 'array-contains', String(userId))
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const tA = new Date(a.lastMessageAt || a.createdAtIso || 0).getTime();
        const tB = new Date(b.lastMessageAt || b.createdAtIso || 0).getTime();
        return tB - tA;
      });
      callback(list);
    },
    (err) => {
      console.warn('Chat threads listener error:', err?.message || err);
      callback([]);
    }
  );
}

export function subscribeThreadMessages(threadId, callback) {
  if (!threadId) {
    callback([]);
    return () => { };
  }
  const q = collection(db, 'ChatThreads', String(threadId), 'messages');
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime());
      callback(list);
    },
    (err) => {
      console.warn('Thread messages listener error:', err?.message || err);
      callback([]);
    }
  );
}

export async function sendThreadMessage({ threadId, senderId, senderName, text }) {
  const cleanText = String(text || '').trim();
  if (!threadId || !senderId || !cleanText) return;
  const nowIso = new Date().toISOString();
  const msgId = makeId('msg');
  const tid = String(threadId);
  await setDoc(doc(db, 'ChatThreads', tid, 'messages', msgId), {
    id: msgId,
    threadId: tid,
    senderId: String(senderId),
    senderName: senderName || 'User',
    text: cleanText,
    timestamp: nowIso,
    createdAt: serverTimestamp()
  });
  const threadSnapBefore = await getDoc(doc(db, 'ChatThreads', tid)).catch(() => null);
  const tDataBefore = threadSnapBefore?.exists() ? threadSnapBefore.data() : null;
  const otherUid = tDataBefore
    ? String(tDataBefore.employerId) === String(senderId)
      ? String(tDataBefore.workerId || '')
      : String(tDataBefore.employerId || '')
    : '';

  await updateDoc(doc(db, 'ChatThreads', tid), {
    lastMessage: cleanText,
    lastMessageAt: nowIso,
    lastSenderId: String(senderId),
    ...(otherUid ? { unreadFor: [otherUid] } : {}),
    seenAt: null,
    updatedAt: serverTimestamp()
  });

  // Notify the other participant with deep-link chatId
  try {
    if (tDataBefore && otherUid) {
      await createNotification({
        toUserId: otherUid,
        fromUserId: senderId,
        senderId,
        type: 'new_message',
        message: `${senderName || 'User'}: ${cleanText}`,
        chatId: tid,
        jobId: tDataBefore.jobId || null,
        relatedId: tid
      });
    }
  } catch (err) {
    console.warn('Message notification warning:', err?.message || err);
  }
}

export async function markThreadAsRead(threadId, userId) {
  if (!threadId || !userId) return;
  const tid = String(threadId);
  const uid = String(userId);
  try {
    const snap = await getDoc(doc(db, 'ChatThreads', tid));
    if (snap.exists()) {
      const data = snap.data() || {};
      const prevUnread = Array.isArray(data.unreadFor) ? data.unreadFor.map(String) : [];
      if (prevUnread.includes(uid) || !data.seenAt) {
        await updateDoc(doc(db, 'ChatThreads', tid), {
          unreadFor: prevUnread.filter((id) => id !== uid),
          seenAt: new Date().toISOString(),
          updatedAt: serverTimestamp()
        }).catch(() => {});
      }
    }
  } catch {}
  try {
    const q = query(
      collection(db, 'Notifications'),
      where('toUserId', '==', uid),
      where('read', '==', false)
    );
    const nSnap = await getDocs(q);
    const matching = nSnap.docs.filter((d) => {
      const n = d.data() || {};
      return isChatMessageNotification(n) && (String(n.chatId || '') === tid || String(n.relatedId || '') === tid);
    });
    await Promise.all(
      matching.map((d) => updateDoc(doc(db, 'Notifications', d.id), { read: true, isRead: true }))
    );
  } catch {}
}

function extractQuotedJobTitle(message) {
  const msg = String(message || '');
  const quoted = msg.match(/["']([^"']+)["']/);
  if (quoted && quoted[1]) return quoted[1].trim();
  const forWas = msg.match(/for\s+(.+?)\s+was\s+/i);
  if (forWas && forWas[1]) return forWas[1].trim();
  return '';
}

export async function resolveNotificationDeepLink(notification, currentUserId) {
  const rawType = String(notification?.type || '').toLowerCase();
  const message = String(notification?.message || '');
  let jobId = notification?.jobId || (rawType.includes('message') ? null : notification?.relatedId) || null;

  // 1. Chat notification (ONLY actual chat messages, never job/OTP/payment notifications)
  if (isChatMessageNotification(notification)) {
    const chatId = notification?.chatId || notification?.relatedId || null;
    if (chatId) {
      const threadSnap = await getDoc(doc(db, 'ChatThreads', String(chatId))).catch(() => null);
      if (threadSnap?.exists()) {
        return { kind: 'chat', thread: { id: threadSnap.id, ...threadSnap.data() } };
      }
    }
    if (notification?.senderId || notification?.fromUserId) {
      const otherId = String(notification.senderId || notification.fromUserId);
      const q = query(
        collection(db, 'ChatThreads'),
        where('participants', 'array-contains', String(currentUserId))
      );
      const snap = await getDocs(q).catch(() => null);
      const matched = snap?.docs
        ?.map((d) => ({ id: d.id, ...d.data() }))
        ?.find((t) => Array.isArray(t.participants) && t.participants.includes(otherId));
      if (matched) {
        return { kind: 'chat', thread: matched };
      }
    }
    return { kind: 'chat', thread: null };
  }

  // 2. Verify jobId exists or fallback to parsing job title from legacy notification message
  let jobExists = false;
  if (jobId) {
    const jSnap = await getDoc(doc(db, 'JobPosts', String(jobId))).catch(() => null);
    if (jSnap?.exists()) {
      jobExists = true;
    } else {
      jobId = null;
    }
  }

  if (!jobExists) {
    const parsedTitle = extractQuotedJobTitle(message);
    if (parsedTitle) {
      const allPostsSnap = await getDocs(collection(db, 'JobPosts')).catch(() => null);
      const posts = allPostsSnap?.docs?.map((d) => ({ id: d.id, ...d.data() })) || [];
      const targetLower = parsedTitle.toLowerCase();
      const exactMatch = posts.find((p) => String(p.title || '').toLowerCase() === targetLower);
      const partialMatch =
        exactMatch ||
        posts.find(
          (p) =>
            String(p.title || '').toLowerCase().includes(targetLower) ||
            targetLower.includes(String(p.title || '').toLowerCase())
        );
      if (partialMatch) {
        jobId = partialMatch.postId || partialMatch.id;
        jobExists = true;
      }
    }
  }

  // 3. Route based on notification type
  if (rawType === 'rate_worker') {
    if (jobExists && jobId) {
      return {
        kind: 'employer_rate_worker',
        jobId: String(jobId),
        applicationId: notification?.applicationId || null
      };
    }
    return { kind: 'employer_home', notFound: true };
  }

  const isEmployerNewApp =
    rawType === 'new_application' || rawType === 'job_application';
  if (isEmployerNewApp) {
    if (jobExists && jobId) {
      return {
        kind: 'employer_applicants',
        jobId: String(jobId),
        applicationId: notification?.applicationId || null
      };
    }
    return { kind: 'employer_home', notFound: true };
  }

  const isWorkerAppOrJob =
    rawType === 'application_accepted' ||
    rawType === 'application_rejected' ||
    rawType === 'application_hired' ||
    rawType === 'job_completed' ||
    rawType === 'job_posted' ||
    rawType === 'work_otp' ||
    rawType === 'work_started' ||
    rawType === 'work_reminder' ||
    rawType.includes('payment') ||
    rawType.includes('work') ||
    rawType.includes('application') ||
    rawType.includes('job');

  if (isWorkerAppOrJob) {
    if (jobExists && jobId) {
      return {
        kind: 'worker_job',
        jobId: String(jobId),
        applicationId: notification?.applicationId || null
      };
    }
    return { kind: 'worker_jobs_list', notFound: true };
  }

  return { kind: 'general' };
}
