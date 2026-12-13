import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Briefcase,
  MapPin,
  Clock,
  Calendar,
  Search,
  CheckCircle2,
  RefreshCw,
  UserCheck,
  XCircle,
  ChevronRight,
  Phone,
  MessageSquare,
  Users
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { NewUserBadge } from '../../components/NewUserBadge';
import { calculateDistanceKm } from '../../utils/providerDisplay';
import { useLanguage } from '../../context/LanguageContext';
import {
  subscribeJobPosts,
  subscribeWorkerApplications,
  applyForJobPost,
  withdrawJobApplication,
  getWorkerProfile,
  saveWorkerProfile,
  isJobFilled
} from '../../services/firestoreService';
import { formatTimeRange12h } from '../../utils/timeFormat';

function parseSkillsList(rawSkill, rawSkillsArr) {
  let list = [];
  if (Array.isArray(rawSkillsArr) && rawSkillsArr.length > 0) {
    list = rawSkillsArr;
  } else if (typeof rawSkill === 'string' && rawSkill.trim()) {
    list = rawSkill.split(',').map((s) => s.trim());
  }
  return list
    .map((s) => String(s || '').trim())
    .filter((s) => s && s.toLowerCase() !== 'willing to do any type of work' && s.toLowerCase() !== 'any');
}

function jobMatchesSkill(job, skill) {
  const skillLower = String(skill || '').trim().toLowerCase();
  if (!skillLower) return true;

  const title = (job.title || '').toLowerCase();
  const category = (job.category || '').toLowerCase();
  const reqSkills = (job.requiredSkills || '').toLowerCase();
  const desc = (job.description || '').toLowerCase();
  const hay = `${title} ${category} ${reqSkills} ${desc}`;

  if (hay.includes(skillLower)) return true;
  if (category && skillLower.includes(category)) return true;
  if (title && skillLower.includes(title)) return true;

  const stopWords = new Set(['and', 'for', 'the', 'min', 'work', 'helpers', 'helper', 'last']);
  const tokens = skillLower
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !stopWords.has(tok));
  if (tokens.length === 0) return false;

  const matched = tokens.filter((tok) => hay.includes(tok));
  return tokens.length === 1 ? matched.length === 1 : matched.length >= Math.min(2, tokens.length);
}

function formatTimeAgo(rawDate) {
  if (!rawDate) return 'Recently';
  const dateObj =
    typeof rawDate?.toDate === 'function'
      ? rawDate.toDate()
      : new Date(rawDate);
  if (Number.isNaN(dateObj.getTime())) return 'Recently';
  const diffMs = Date.now() - dateObj.getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return dateObj.toLocaleDateString();
}

function formatWorkTypeLabel(job) {
  const raw = String(job?.workType || job?.type || '').toLowerCase();
  if (raw.includes('part') && raw.includes('full')) return 'Full-time / Part-time';
  if (raw.includes('part')) return 'Part-time';
  if (raw.includes('full')) return 'Full-time';
  if (raw === 'gig' || raw.includes('daily')) return 'Gig / Daily';
  return job?.type === 'gig' ? 'Gig Work' : job?.type || 'Full-time';
}

export function JobsListScreen({ defaultFilter = null, onBack, onOpenChat }) {
  const { currentUser, currentGps, workerType } = useAuth();
  const { t } = useLanguage();

  const workerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
  const workerLat = currentGps?.latitude ?? currentUser?.currentLocation?.latitude ?? null;
  const workerLng = currentGps?.longitude ?? currentUser?.currentLocation?.longitude ?? null;

  const savedPreferredWorkType =
    typeof window !== 'undefined' ? localStorage.getItem('preferred_work_type') : null;
  const savedPreferredSkill =
    typeof window !== 'undefined' ? localStorage.getItem('preferred_skill') : '';
  const savedPreferredSkillsJson =
    typeof window !== 'undefined' ? localStorage.getItem('preferred_skills') : null;

  let initialSkills = [];
  try {
    const parsed = savedPreferredSkillsJson ? JSON.parse(savedPreferredSkillsJson) : [];
    initialSkills = parseSkillsList(savedPreferredSkill, parsed);
  } catch {
    initialSkills = parseSkillsList(savedPreferredSkill, []);
  }

  const savedSubOption =
    typeof window !== 'undefined' ? localStorage.getItem('selectedSubOption') : null;
  const effectivePrefType =
    defaultFilter ||
    savedPreferredWorkType ||
    (savedSubOption === 'PART_FULL_TIME' ? 'part_full_time' : savedSubOption === 'GIG_WORK' ? 'gig' : null) ||
    workerType;
  const initialTab =
    effectivePrefType === 'part_full_time' || effectivePrefType === 'parttime' || effectivePrefType === 'fulltime'
      ? 'part_full_time'
      : effectivePrefType === 'gig'
      ? 'gig'
      : 'all';

  const [viewMode, setViewMode] = useState('browse'); // 'browse' | 'applications'
  const [typeFilter, setTypeFilter] = useState(defaultFilter ? initialTab : 'all'); // 'all' | 'gig' | 'part_full_time'
  const [activeSkills, setActiveSkills] = useState(initialSkills);
  const [skillFilterEnabled, setSkillFilterEnabled] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [minPayFilter, setMinPayFilter] = useState('');

  const [jobPosts, setJobPosts] = useState([]);
  const [myApps, setMyApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyJobId, setBusyJobId] = useState(null);
  const [appliedSuccessJob, setAppliedSuccessJob] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const listScrollRef = useRef(null);
  const savedScrollTopRef = useRef(0);

  // Job-Seeker Profile Page (for Part-time / Full-time & Gig)
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const openJobDetail = (job) => {
    if (listScrollRef.current) {
      savedScrollTopRef.current = listScrollRef.current.scrollTop;
    }
    setSelectedJob(job);
  };

  const closeJobDetail = () => {
    setSelectedJob(null);
    requestAnimationFrame(() => {
      if (listScrollRef.current) {
        listScrollRef.current.scrollTop = savedScrollTopRef.current;
      }
    });
  };

  const openProfilePage = () => {
    if (listScrollRef.current) {
      savedScrollTopRef.current = listScrollRef.current.scrollTop;
    }
    setIsProfileModalOpen(true);
  };

  const closeProfilePage = () => {
    setIsProfileModalOpen(false);
    requestAnimationFrame(() => {
      if (listScrollRef.current) {
        listScrollRef.current.scrollTop = savedScrollTopRef.current;
      }
    });
  };

  useEffect(() => {
    const handleAndroidBack = (e) => {
      if (selectedJob) {
        e.preventDefault();
        closeJobDetail();
      } else if (isProfileModalOpen) {
        e.preventDefault();
        closeProfilePage();
      }
    };
    window.addEventListener('localconnect:android-back', handleAndroidBack);
    return () => window.removeEventListener('localconnect:android-back', handleAndroidBack);
  }, [selectedJob, isProfileModalOpen]);
  const [profileForm, setProfileForm] = useState({
    education: '',
    experience: '',
    skills: '',
    preferredJobType: 'fulltime',
    expectedSalary: '',
    availability: 'Immediate',
    preferredLocation: ''
  });
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setLoading(true);
    const unsubPosts = subscribeJobPosts({}, (posts) => {
      setJobPosts(posts);
      setLoading(false);
    });
    const unsubApps = subscribeWorkerApplications(workerId, (apps) => {
      setMyApps(apps);
    });
    if (workerId) {
      getWorkerProfile(workerId)
        .then((wp) => {
          if (wp) {
            const profWorkType = wp.preferred_work_type || wp.preferredJobType || 'fulltime';
            const profSkills = parseSkillsList(wp.preferred_skill, wp.preferred_skills || wp.skills);
            setProfileForm({
              education: wp.education || '',
              experience: wp.experience || '',
              skills: Array.isArray(wp.skills) ? wp.skills.join(', ') : wp.skills || '',
              preferredJobType: profWorkType,
              expectedSalary: wp.expectedSalary || '',
              availability: wp.availability || 'Immediate',
              preferredLocation: wp.preferredLocation || ''
            });
            if (profSkills.length > 0) {
              setActiveSkills(profSkills);
            }
          }
        })
        .catch(() => {});
    }
    return () => {
      unsubPosts();
      unsubApps();
    };
  }, [workerId]);

  const appByJobId = useMemo(() => {
    const map = {};
    myApps.forEach((a) => {
      // Keep most recent non-withdrawn or latest application per job
      if (!map[a.jobPostId] || a.status !== 'Withdrawn') {
        map[a.jobPostId] = a;
      }
    });
    return map;
  }, [myApps]);

  const filteredPosts = useMemo(() => {
    return jobPosts.filter((job) => {
      // Defensive filter: never show filled/closed/completed jobs in Worker Feed
      if (isJobFilled(job)) return false;
      if (typeFilter === 'gig' && job.type !== 'gig') return false;
      if (typeFilter === 'part_full_time' && job.type !== 'parttime' && job.type !== 'fulltime') {
        return false;
      }
      if (skillFilterEnabled && activeSkills.length > 0) {
        const matchesAnySkill = activeSkills.some((skill) => jobMatchesSkill(job, skill));
        if (!matchesAnySkill) return false;
      }
      if (searchText.trim()) {
        const q = searchText.toLowerCase();
        const hay = `${job.title || ''} ${job.category || ''} ${job.description || ''} ${job.organisationName || ''} ${job.employerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (locationFilter.trim()) {
        const lq = locationFilter.toLowerCase();
        if (!(job.location || '').toLowerCase().includes(lq)) return false;
      }
      if (dateFilter) {
        if ((job.date || '') !== dateFilter) return false;
      }
      if (minPayFilter) {
        const pay = Number(job.payment ?? job.salary ?? 0);
        if (pay < Number(minPayFilter)) return false;
      }
      return true;
    });
  }, [jobPosts, typeFilter, skillFilterEnabled, activeSkills, searchText, locationFilter, dateFilter, minPayFilter]);

  const handleApply = async (job) => {
    try {
      setBusyJobId(job.postId || job.id);
      setFeedback({ type: '', text: '' });
      await applyForJobPost({ jobPost: job, workerUser: currentUser });
      setAppliedSuccessJob(job);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to apply' });
    } finally {
      setBusyJobId(null);
    }
  };

  const handleWithdraw = async (application) => {
    try {
      const appId = application.applicationId || application.id;
      setBusyJobId(application.jobPostId);
      setFeedback({ type: '', text: '' });
      await withdrawJobApplication(appId);
      setFeedback({ type: 'success', text: 'Application withdrawn.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to withdraw' });
    } finally {
      setBusyJobId(null);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!workerId) return;
    try {
      setSavingProfile(true);
      const updatedSkills = parseSkillsList(profileForm.skills, []);
      localStorage.setItem('preferred_work_type', profileForm.preferredJobType);
      localStorage.setItem('preferred_skill', updatedSkills.join(', '));
      localStorage.setItem('preferred_skills', JSON.stringify(updatedSkills));
      await saveWorkerProfile(workerId, {
        ...profileForm,
        name: currentUser?.fullName || currentUser?.name || '',
        fullName: currentUser?.fullName || currentUser?.name || '',
        mobile: currentUser?.mobileNumber || currentUser?.phone || '',
        phone: currentUser?.mobileNumber || currentUser?.phone || '',
        email: currentUser?.email || '',
        preferred_work_type: profileForm.preferredJobType,
        preferred_skill: updatedSkills.join(', '),
        preferred_skills: updatedSkills
      });
      setActiveSkills(updatedSkills);
      setIsProfileModalOpen(false);
      setFeedback({ type: 'success', text: 'Profile saved!' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Could not save profile' });
    } finally {
      setSavingProfile(false);
    }
  };

  if (appliedSuccessJob) {
    return (
      <div className="flex-1 flex flex-col p-6 bg-white justify-between overflow-y-auto animate-fadeIn">
        <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
          <div className="w-20 h-20 rounded-full bg-emerald-100 border-4 border-emerald-200 text-emerald-600 flex items-center justify-center mb-4 shadow-lg shadow-emerald-100">
            <CheckCircle2 size={44} strokeWidth={2.5} />
          </div>
          <h2 className="text-2xl font-black text-slate-900">Applied Successfully!</h2>
          <p className="text-sm text-slate-500 mt-1.5">You have applied for this job.</p>

          <div className="mt-5 w-full max-w-sm p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-1.5 text-xs">
            <div className="font-black text-slate-900 text-sm">{appliedSuccessJob.title}</div>
            <div className="text-slate-600 flex items-center gap-1.5">
              <MapPin size={12} className="text-red-500" />
              <span>{appliedSuccessJob.location || 'Bengaluru'}</span>
            </div>
            {(appliedSuccessJob.duration || appliedSuccessJob.timings || appliedSuccessJob.workingHours) && (
              <div className="text-slate-600 flex items-center gap-1.5">
                <Clock size={12} className="text-amber-500" />
                <span>{formatTimeRange12h(appliedSuccessJob.duration || appliedSuccessJob.timings || appliedSuccessJob.workingHours)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="pt-6 space-y-2.5">
          {/* 1. Primary Big Blue Button */}
          <button
            type="button"
            onClick={() => {
              setAppliedSuccessJob(null);
              setViewMode('applications');
            }}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl text-sm shadow-xl shadow-blue-600/20 transition-all active:scale-95"
          >
            View My Applications
          </button>

          {/* 2. Secondary Outline Button */}
          <button
            type="button"
            onClick={() => {
              setAppliedSuccessJob(null);
              setViewMode('browse');
            }}
            className="w-full py-3.5 bg-white hover:bg-slate-50 text-slate-800 font-extrabold border-2 border-slate-300 rounded-2xl text-xs transition-all shadow-sm active:scale-95"
          >
            Browse More Jobs
          </button>
        </div>
      </div>
    );
  }

  if (isProfileModalOpen) {
    return (
      <div className="flex-1 flex flex-col bg-slate-50 h-full overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-2">
          <button
            type="button"
            onClick={closeProfilePage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-black"
          >
            <ArrowLeft size={15} /> Back
          </button>
          <h3 className="font-black text-base text-slate-900">Job-Seeker Profile</h3>
        </div>

        <form onSubmit={handleSaveProfile} className="p-4 space-y-3 pb-12">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Education</label>
              <input
                type="text"
                value={profileForm.education}
                onChange={(e) => setProfileForm({ ...profileForm, education: e.target.value })}
                placeholder="e.g., 10th Pass, 12th, Diploma, Graduate"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Experience</label>
              <input
                type="text"
                value={profileForm.experience}
                onChange={(e) => setProfileForm({ ...profileForm, experience: e.target.value })}
                placeholder="e.g., Fresher, 2 Years"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Skills (comma separated)</label>
              <input
                type="text"
                value={profileForm.skills}
                onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
                placeholder="e.g., Driving, Packing, Billing"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Preferred Job Type</label>
                <select
                  value={profileForm.preferredJobType}
                  onChange={(e) => setProfileForm({ ...profileForm, preferredJobType: e.target.value })}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-xl outline-none bg-white"
                >
                  <option value="gig">Gig</option>
                  <option value="parttime">Part-time</option>
                  <option value="fulltime">Full-time</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Expected Salary (₹)</label>
                <input
                  type="number"
                  value={profileForm.expectedSalary}
                  onChange={(e) => setProfileForm({ ...profileForm, expectedSalary: e.target.value })}
                  placeholder="15000"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Availability</label>
                <input
                  type="text"
                  value={profileForm.availability}
                  onChange={(e) => setProfileForm({ ...profileForm, availability: e.target.value })}
                  placeholder="Immediate"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Preferred Location</label>
                <input
                  type="text"
                  value={profileForm.preferredLocation}
                  onChange={(e) => setProfileForm({ ...profileForm, preferredLocation: e.target.value })}
                  placeholder="Bengaluru"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs shadow"
          >
            {savingProfile ? 'Saving...' : 'Save Job-Seeker Profile'}
          </button>
        </form>
      </div>
    );
  }

  if (selectedJob) {
    const postId = selectedJob.postId || selectedJob.id;
    const existingApp = appByJobId[postId];
    const isApplied = existingApp && existingApp.status !== 'Withdrawn';
    const isOwnPost = workerId && String(selectedJob.employerId) === String(workerId);
    const payAmount = selectedJob.payment ?? selectedJob.salary ?? selectedJob.wagePerWorker ?? 0;
    const empName = selectedJob.organisationName || selectedJob.employerName || 'Employer';
    const empPhoto = selectedJob.employerPhoto || '';
    const empPhone = selectedJob.employerPhone || selectedJob.phone || selectedJob.mobileNumber || '9876543210';
    const requiredCount = Number(selectedJob.requiredWorkers || selectedJob.workersRequired || 1);
    const acceptedCount = Number(selectedJob.acceptedCount || selectedJob.workersAccepted || 0);
    const locText = selectedJob.location || selectedJob.area || 'Bengaluru';
    const fullAddress = selectedJob.workplaceAddress || selectedJob.fullAddress || selectedJob.address || locText;
    const timingsText = formatTimeRange12h(selectedJob.duration || selectedJob.timings || selectedJob.workingHours || '');
    const postedText = formatTimeAgo(selectedJob.createdAt || selectedJob.postedAt);

    return (
      <div className="flex-1 flex flex-col bg-slate-50 h-full overflow-hidden">
        {/* Top-Left Back Bar (NO X button) */}
        <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={closeJobDetail}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-black transition-all"
          >
            <ArrowLeft size={15} /> Back
          </button>
          <span className="text-xs font-bold text-slate-500 truncate">Work Details</span>
        </div>

        {/* Full Details Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 pb-6">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-start gap-3">
              {empPhoto ? (
                <img
                  src={empPhoto}
                  alt={empName}
                  className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-800 font-black text-lg flex items-center justify-center shrink-0">
                  {empName.trim().charAt(0).toUpperCase()}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                    Actively Hiring
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                    {formatWorkTypeLabel(selectedJob)}
                  </span>
                </div>
                <h2 className="text-base font-black text-slate-900 mt-1 leading-snug">
                  {selectedJob.title}
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-600">{empName}</span>
                  <NewUserBadge
                    completedCount={selectedJob.employerCompletedCount ?? selectedJob.completedCount ?? 0}
                    isNewUser={selectedJob.isNewUser}
                    compact
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold text-emerald-700 block">Wage / Salary</span>
                <span className="font-black text-sm text-emerald-900">
                  ₹{payAmount}/{selectedJob.salaryType || 'day'}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold text-slate-500 block">Workers Needed</span>
                <span className="font-black text-sm text-slate-900 flex items-center gap-1">
                  <Users size={13} className="text-blue-600" />
                  {requiredCount} ({Math.max(0, requiredCount - acceptedCount)} left)
                </span>
              </div>
            </div>
          </div>

          {/* Location, Experience, Phone */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
            <div>
              <span className="text-[10px] font-black uppercase text-slate-400 block">Area &amp; Full Address</span>
              <p className="font-bold text-slate-800 flex items-start gap-1.5 mt-0.5">
                <MapPin size={14} className="text-red-500 shrink-0 mt-0.5" />
                <span>{locText}{fullAddress && fullAddress !== locText ? ` — ${fullAddress}` : ''}</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Experience</span>
                <span className="font-bold text-slate-800">{selectedJob.experience || selectedJob.experienceRequired || 'Any / Fresher'}</span>
              </div>
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Posted</span>
                <span className="font-bold text-slate-800">{postedText}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Timings</span>
                <span className="font-bold text-slate-800 flex items-center gap-1">
                  <Clock size={12} className="text-amber-500" /> {timingsText || 'Flexible'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Start Date</span>
                <span className="font-bold text-slate-800 flex items-center gap-1">
                  <Calendar size={12} className="text-blue-500" /> {selectedJob.date || selectedJob.workDate || 'Immediate'}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Phone</span>
                <span className="font-black text-slate-900">{empPhone}</span>
              </div>
              <a
                href={`tel:${empPhone}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-black text-xs"
              >
                <Phone size={13} /> Call
              </a>
            </div>
          </div>

          {/* Full Work Description */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-1.5">
            <span className="text-[10px] font-black uppercase text-slate-400 block">Work Description</span>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {selectedJob.description || 'Direct work opportunity. Contact employer for site details.'}
            </p>
          </div>
        </div>

        {/* Bottom Sticky Action Bar */}
        <div className="bg-white border-t border-slate-200 p-3 grid grid-cols-3 gap-2 shrink-0">
          <a
            href={`tel:${empPhone}`}
            className="py-2.5 px-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <Phone size={14} /> Call
          </a>
          <button
            type="button"
            onClick={() => onOpenChat && onOpenChat()}
            className="py-2.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <MessageSquare size={14} /> Chat
          </button>
          {isOwnPost ? (
            <span className="py-2.5 px-2 rounded-xl bg-slate-100 text-slate-500 font-bold text-xs flex items-center justify-center">
              Your Post
            </span>
          ) : isApplied ? (
            <button
              type="button"
              disabled={busyJobId === postId || existingApp.status !== 'Applied'}
              onClick={() => existingApp.status === 'Applied' && handleWithdraw(existingApp)}
              className="py-2.5 px-2 rounded-xl bg-blue-100 text-blue-800 font-black text-xs flex items-center justify-center gap-1"
            >
              <CheckCircle2 size={14} /> {existingApp.status}
            </button>
          ) : (
            <button
              type="button"
              disabled={busyJobId === postId}
              onClick={() => handleApply(selectedJob)}
              className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1 shadow-sm"
            >
              <CheckCircle2 size={14} /> {busyJobId === postId ? 'Applying...' : 'Apply'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div ref={listScrollRef} className="flex-1 flex flex-col bg-slate-50 h-full overflow-y-auto p-4 space-y-3.5 pb-12">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {onBack && (
            <button onClick={onBack} className="p-1.5 bg-white border border-slate-200 rounded-xl">
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <h2 className="font-black text-base text-slate-900">
              {t('jobs.title', 'Jobs') === 'jobs.title' ? 'Jobs' : t('jobs.title', 'Jobs')}
            </h2>
            <p className="text-[11px] text-slate-500">
              {t('jobs.subtitle', 'Live opportunities') === 'jobs.subtitle' ? 'Live opportunities' : t('jobs.subtitle', 'Live opportunities')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openProfilePage}
          className="px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
        >
          <UserCheck size={14} /> {t('jobs.myProfile', 'My Profile') === 'jobs.myProfile' ? 'My Profile' : t('jobs.myProfile', 'My Profile')}
        </button>
      </div>

      {/* Browse vs My Applications Toggle */}
      <div className="grid grid-cols-2 gap-2 bg-white p-1 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => setViewMode('browse')}
          className={`py-2 rounded-xl text-xs font-black transition-all ${
            viewMode === 'browse' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600'
          }`}
        >
          {t('jobs.browseJobs')} ({filteredPosts.length})
        </button>
        <button
          type="button"
          onClick={() => setViewMode('applications')}
          className={`py-2 rounded-xl text-xs font-black transition-all ${
            viewMode === 'applications' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600'
          }`}
        >
          {t('jobs.myApplications')} ({myApps.length})
        </button>
      </div>

      {feedback.text && (
        <div
          className={`p-3 rounded-xl text-xs font-bold border ${
            feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {viewMode === 'browse' ? (
        <>
          {/* Type Filter Pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[
              { id: 'all', label: t('jobs.allWork') },
              { id: 'gig', label: t('jobs.gigWork') },
              { id: 'part_full_time', label: t('jobs.partFullTime') }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${
                  typeFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Skill Filter Toggle Bar */}
          {activeSkills.length > 0 && (
            <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 px-3 py-2 rounded-xl text-[11px] shadow-xs">
              <button
                type="button"
                onClick={() => setSkillFilterEnabled(!skillFilterEnabled)}
                className={`px-3 py-1 rounded-lg font-extrabold transition-all ${
                  skillFilterEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {skillFilterEnabled
                  ? `Filter by my skills: ON (${activeSkills.join(', ')})`
                  : 'Filter by my skills: OFF'}
              </button>
              {skillFilterEnabled && (
                <button
                  type="button"
                  onClick={() => setSkillFilterEnabled(false)}
                  className="text-red-600 font-black underline shrink-0"
                >
                  Clear filter
                </button>
              )}
            </div>
          )}

          {/* Search & Filter Controls */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 space-y-2">
            <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
              <Search size={15} className="text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t('jobs.searchPlaceholder')}
                className="bg-transparent text-xs font-semibold text-slate-800 w-full outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                placeholder={t('jobs.locationPlaceholder')}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold outline-none"
              />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold outline-none"
              />
              <input
                type="number"
                value={minPayFilter}
                onChange={(e) => setMinPayFilter(e.target.value)}
                placeholder={t('jobs.minPayPlaceholder')}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] font-semibold outline-none"
              />
            </div>
          </div>

          {/* Job List */}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <RefreshCw size={22} className="animate-spin text-emerald-600" />
              <span>...</span>
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-2">
              <Briefcase size={32} className="mx-auto text-slate-300" />
              <p className="font-black text-sm text-slate-700">{t('jobs.noJobsFound')}</p>
              <p className="text-xs text-slate-500">
                {skillFilterEnabled && activeSkills.length > 0
                  ? `No ${activeSkills.join(', ')} ${
                      typeFilter === 'gig' ? 'Gig ' : typeFilter === 'part_full_time' ? 'Part/Full-time ' : ''
                    }jobs found. Try Clear filter to see all jobs.`
                  : t('jobs.noJobsHint')}
              </p>
              {skillFilterEnabled && activeSkills.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSkillFilterEnabled(false)}
                  className="mt-2 px-4 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
                >
                  Clear filter
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredPosts.map((job) => {
                const postId = job.postId || job.id;
                const payAmount = job.payment ?? job.salary ?? job.wagePerWorker ?? 0;
                const empName = job.organisationName || job.employerName || 'Employer';
                const locText = job.location || job.area || 'Bengaluru';
                const postedAgo = formatTimeAgo(job.createdAt || job.postedAt);
                const workTypeLabel = formatWorkTypeLabel(job);
                const isHiring = !isJobFilled(job) && job.status !== 'COMPLETED';

                return (
                  <button
                    key={postId}
                    type="button"
                    onClick={() => openJobDetail(job)}
                    className="w-full text-left bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all active:scale-[0.99] space-y-1.5"
                  >
                    {/* Top line: Work Title in BOLD + [Actively Hiring] green badge */}
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-black text-sm text-slate-900 leading-snug">
                        {job.title}
                      </h3>
                      {isHiring && (
                        <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          Actively Hiring
                        </span>
                      )}
                    </div>

                    {/* Second line: Name / Company */}
                    <p className="text-xs font-bold text-slate-600 truncate">
                      {empName}
                    </p>

                    {/* Row 1: Area + Wage */}
                    <div className="flex items-center justify-between text-xs text-slate-700 pt-0.5">
                      <span className="flex items-center gap-1 font-semibold truncate">
                        <span>📍</span>
                        <span>{locText}</span>
                      </span>
                      <span className="font-black text-emerald-700 shrink-0">
                        💰 ₹{payAmount}/{job.salaryType || 'day'}
                      </span>
                    </div>

                    {/* Row 2: Posted time + Work Type + View Details */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                      <div className="flex items-center gap-2 truncate">
                        <span className="font-semibold">🕒 {postedAgo}</span>
                        <span>•</span>
                        <span className="font-bold text-slate-700">{workTypeLabel}</span>
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-blue-600 font-black shrink-0">
                        View Details <ChevronRight size={14} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* My Applications Tab */
        <div className="space-y-3">
          {myApps.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-1">
              <Briefcase size={32} className="mx-auto text-slate-300" />
              <p className="font-bold text-sm text-slate-700">{t('jobs.noAppsYet')}</p>
              <p className="text-xs text-slate-500">{t('jobs.noAppsHint')}</p>
            </div>
          ) : (
            myApps.map((app) => {
              const appId = app.applicationId || app.id;
              return (
                <div
                  key={appId}
                  className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center justify-between gap-3"
                >
                  <div>
                    <h4 className="font-black text-sm text-slate-900">{app.jobTitle || 'Job'}</h4>
                    <p className="text-[11px] text-slate-500 capitalize">
                      Type: {app.jobType || 'gig'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase ${
                        app.status === 'Accepted'
                          ? 'bg-emerald-100 text-emerald-800'
                          : app.status === 'Rejected'
                          ? 'bg-red-100 text-red-700'
                          : app.status === 'Withdrawn'
                          ? 'bg-slate-200 text-slate-600'
                          : app.status === 'Under Review'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {app.status}
                    </span>
                    {app.status === 'Applied' && (
                      <button
                        type="button"
                        onClick={() => handleWithdraw(app)}
                        className="px-2.5 py-1 bg-red-50 text-red-700 border border-red-200 rounded-lg text-[11px] font-bold"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

    </div>
  );
}
