import React, { useState, useEffect, useRef } from 'react';
import { Briefcase, Plus, Users, MapPin, Clock, DollarSign, CheckCircle2, KeyRound, ShieldAlert, CreditCard, ArrowLeft, ChevronRight, Phone, MessageSquare, Calendar, Pencil, Lock, Trash2, MoreVertical, XCircle, X, Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import {
  subscribeJobPosts,
  isJobFilled,
  isRecruitmentJob,
  normalizeJobCounts,
  subscribeEmployerAcceptedJobIds,
  subscribeEmployerJobApplications,
  isAcceptedApplicationStatus,
  deleteJobPost,
  closeJobPost,
  hasAcceptedWorkerForJob
} from '../../services/firestoreService';
import { MeetingOtpModal } from '../../components/MeetingOtpModal';
import { PaymentModal } from '../../components/PaymentModal';
import { ClickableMapLocation, GetDirectionsButton } from '../../components/ClickableMapLocation';
import { formatTime12h, formatTimeRange12h } from '../../utils/timeFormat';

export function EmployerDashboard({ onNavigateToPostJob, onEditJob, onViewApplicants, onOpenChat }) {
  const { currentUser } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [firestoreJobs, setFirestoreJobs] = useState([]);
  const [backendJobs, setBackendJobs] = useState([]);
  const [employerApplications, setEmployerApplications] = useState([]);
  const [acceptedJobIds, setAcceptedJobIds] = useState(new Set());
  const [toastMsg, setToastMsg] = useState({ type: '', text: '' });
  const [jobTab, setJobTab] = useState('active'); // 'active' | 'history'
  const [loading, setLoading] = useState(true);
  const [otpModalData, setOtpModalData] = useState(null);
  const [paymentModalData, setPaymentModalData] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [openMenuJobId, setOpenMenuJobId] = useState(null);
  const [deleteConfirmJob, setDeleteConfirmJob] = useState(null);
  const [deletingJob, setDeletingJob] = useState(false);
  const listScrollRef = useRef(null);
  const savedScrollTopRef = useRef(0);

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

  useEffect(() => {
    const handleAndroidBack = (e) => {
      const renderDeleteConfirmModal = () => {
    if (!deleteConfirmJob) return null;
    const { activeWorkerCount } = deleteConfirmJob;
    return (
      <div
        className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-job-modal-title"
      >
        <div className="bg-white rounded-3xl w-full max-w-sm p-5 shadow-2xl border border-slate-200 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 size={20} />
              </div>
              <h3 id="delete-job-modal-title" className="font-black text-base text-slate-900">
                Delete this job?
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setDeleteConfirmJob(null)}
              disabled={deletingJob}
              className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <p className="text-xs text-slate-600 font-medium leading-relaxed">
            This job and its applications will be permanently deleted. This cannot be undone.
          </p>

          {activeWorkerCount > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex items-start gap-2 text-xs font-bold text-amber-900">
              <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <span>
                This job has {activeWorkerCount} active worker{activeWorkerCount > 1 ? 's' : ''}. Are you sure? This will cancel the work.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setDeleteConfirmJob(null)}
              disabled={deletingJob}
              className="py-2.5 px-3 rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-black text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteJob}
              disabled={deletingJob}
              className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white font-black text-xs shadow-sm"
              data-testid="confirm-delete-job-btn"
            >
              {deletingJob ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (selectedJob) {
        e.preventDefault();
        closeJobDetail();
      }
    };
    window.addEventListener('localconnect:android-back', handleAndroidBack);
    return () => window.removeEventListener('localconnect:android-back', handleAndroidBack);
  }, [selectedJob]);

  const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;

  useEffect(() => {
    if (!employerId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeJobPosts({ employerId }, (posts) => {
      const normalized = posts.map((p) => {
        const { requiredWorkers: required, acceptedCount: accepted } = normalizeJobCounts(p);
        return {
          ...p,
          id: p.postId || p.id,
          workCategory: p.type === 'gig' ? `Gig: ${p.category || p.title}` : `${p.type} Recruitment`,
          workplaceAddress: p.location || 'Bengaluru',
          requiredWorkers: required,
          confirmedWorkers: accepted,
          acceptedCount: accepted,
          remainingWorkers: Math.max(0, required - accepted),
          workDate: p.date || 'Ongoing',
          startTime: p.timings || p.workingHours || '',
          wagePerWorker: p.payment || p.salary || 0,
          isFirestorePost: true
        };
      });
      setFirestoreJobs(normalized);
      setLoading(false);
    });
    const unsubAccepted = subscribeEmployerAcceptedJobIds(employerId, setAcceptedJobIds);
    const unsubApps = subscribeEmployerJobApplications(employerId, setEmployerApplications);
    loadEmployerJobs();
    return () => {
      unsub();
      unsubAccepted();
      unsubApps();
    };
  }, [employerId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const pendingToast = sessionStorage.getItem('employer_toast');
    if (pendingToast) {
      sessionStorage.removeItem('employer_toast');
      setToastMsg({ type: 'success', text: pendingToast });
    }
  }, []);

  useEffect(() => {
    if (!toastMsg.text) return;
    const timer = setTimeout(() => setToastMsg({ type: '', text: '' }), 4500);
    return () => clearTimeout(timer);
  }, [toastMsg.text]);

  const LOCKED_MSG = 'Cannot edit - You have already accepted a worker for this job. Salary and details are locked to protect the worker.';

  const isJobEditLocked = (job) => {
    const jid = String(job?.postId || job?.id || '');
    return (
      acceptedJobIds.has(jid) ||
      Number(job?.acceptedCount || job?.confirmedWorkers || 0) > 0 ||
      (Array.isArray(job?.confirmedWorkerIds) && job.confirmedWorkerIds.length > 0)
    );
  };

  const handleEditClick = async (e, job) => {
    if (e) e.stopPropagation();
    if (isJobEditLocked(job)) {
      setToastMsg({ type: 'error', text: LOCKED_MSG });
      return;
    }
    const jid = job?.postId || job?.id;
    const lockedInDb = await hasAcceptedWorkerForJob(jid, job).catch(() => false);
    if (lockedInDb) {
      setToastMsg({ type: 'error', text: LOCKED_MSG });
      return;
    }
    if (onEditJob) onEditJob(job);
  };

  const getActiveWorkerCount = (job) => {
    const jid = String(job?.postId || job?.id || '');
    const apps = employerApplications.filter((a) => String(a.jobPostId || a.jobId || '') === jid);
    const acceptedFromApps = apps.filter((a) => isAcceptedApplicationStatus(a.status)).length;
    const confirmedFromJob = Number(job?.acceptedCount || job?.confirmedWorkers || job?.confirmedWorkerIds?.length || 0);
    return Math.max(acceptedFromApps, confirmedFromJob);
  };

  const handleDeleteClick = (e, job) => {
    if (e) e.stopPropagation();
    setOpenMenuJobId(null);
    if (job?.employerId && employerId && String(job.employerId) !== String(employerId)) {
      setToastMsg({ type: 'error', text: 'You can only delete your own jobs.' });
      return;
    }
    const activeWorkerCount = getActiveWorkerCount(job);
    setDeleteConfirmJob({ job, activeWorkerCount });
  };

  const handleConfirmDeleteJob = async () => {
    if (!deleteConfirmJob?.job) return;
    const job = deleteConfirmJob.job;
    const jid = job?.postId || job?.id;
    try {
      setDeletingJob(true);
      await Promise.all([
        deleteJobPost(jid, employerId).catch((err) => {
          if (err?.message?.includes('only delete your own')) throw err;
        }),
        api.deleteJob(jid, employerId)
      ]);
      setBackendJobs((prev) => prev.filter((bj) => String(bj.id) !== String(jid) && String(bj.postId) !== String(jid)));
      setFirestoreJobs((prev) => prev.filter((fj) => String(fj.id) !== String(jid) && String(fj.postId) !== String(jid)));
      await loadEmployerJobs();
      setDeleteConfirmJob(null);
      if (selectedJob && (selectedJob.id === jid || selectedJob.postId === jid)) {
        setSelectedJob(null);
      }
      setToastMsg({ type: 'success', text: 'Job deleted successfully' });
    } catch (err) {
      setToastMsg({ type: 'error', text: err?.message || 'Could not delete job' });
      setDeleteConfirmJob(null);
    } finally {
      setDeletingJob(false);
    }
  };

  const handleCloseJobClick = async (e, job) => {
    if (e) e.stopPropagation();
    setOpenMenuJobId(null);
    const jid = job?.postId || job?.id;
    if (job?.employerId && employerId && String(job.employerId) !== String(employerId)) {
      setToastMsg({ type: 'error', text: 'You can only close your own jobs.' });
      return;
    }
    try {
      await Promise.all([
        closeJobPost(jid, employerId).catch((err) => {
          if (err?.message?.includes('only close your own')) throw err;
        }),
        api.closeJob(jid, employerId)
      ]);
      await loadEmployerJobs();
      if (selectedJob && (selectedJob.id === jid || selectedJob.postId === jid)) {
        setSelectedJob(null);
      }
      setToastMsg({ type: 'success', text: 'Job closed and moved to History' });
    } catch (err) {
      setToastMsg({ type: 'error', text: err?.message || 'Could not close job' });
    }
  };

  const loadEmployerJobs = async () => {
    if (!currentUser?.id) return;
    try {
      const res = await api.getEmployerMyJobs(currentUser.id);
      setBackendJobs(res.jobs || []);
    } catch (err) {
      console.warn('Backend employer jobs skipped:', err.message);
    }
  };

  const getApplicationsForJob = (job) => {
    const jid = String(job?.postId || job?.id || '');
    if (!jid) return [];
    return employerApplications.filter((a) => String(a.jobPostId || a.jobId || '') === jid);
  };

  // Single source of truth: Firestore JobPosts (only include backendJobs if unique by id)
  const allJobs = [
    ...firestoreJobs,
    ...backendJobs.filter((bj) => !firestoreJobs.some((fj) => String(fj.id) === String(bj.id)))
  ];
  const isHistoryJob = (job) => {
    const statusUpper = String(job?.status || '').toUpperCase();
    if (['COMPLETED', 'PAID', 'HIRED', 'CANCELLED', 'EXPIRED', 'CLOSED'].includes(statusUpper)) {
      return true;
    }
    const apps = getApplicationsForJob(job);
    if (apps.length === 0) return false;
    const hasActiveApp = apps.some((a) => {
      const st = String(a?.status || '').toLowerCase();
      return st === 'accepted' || st === 'started' || st === 'verified';
    });
    if (hasActiveApp) return false;
    return apps.some((a) => {
      const st = String(a?.status || '').toLowerCase();
      const pSt = String(a?.paymentStatus || '').toLowerCase();
      return (
        st === 'completed' ||
        st === 'hired' ||
        st === 'cancelled' ||
        st === 'expired' ||
        pSt === 'payment_confirmed' ||
        pSt === 'paid_by_employer' ||
        pSt === 'waiting_for_worker_confirmation'
      );
    });
  };
  const activeJobs = allJobs.filter((j) => !isHistoryJob(j));
  const historyJobs = allJobs.filter((j) => isHistoryJob(j));
  const jobs = jobTab === 'history' ? historyJobs : activeJobs;

  const handleMarkJobCompleted = async (jobId) => {
    if (!confirm(isKn ? 'ಈ ಕೆಲಸ ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಲು ಖಚಿತಪಡಿಸಿ (Confirm Job Completion)?' : 'Confirm marking this job as completed?')) return;
    try {
      await api.completeJob(jobId, currentUser.id, 'Work completed successfully on site.');
      await loadEmployerJobs();
      alert(isKn ? 'ಕೆಲಸ ಯಶಸ್ವಿಯಾಗಿ ಪೂರ್ಣಗೊಂಡಿದೆ! ಈಗ ನೀವು ಕಾರ್ಮಿಕರಿಗೆ ಕೂಲಿ ಪಾವತಿಸಬಹುದು.' : 'Job marked completed! You can now pay your workers.');
    } catch (e) {
      alert(e.message);
    }
  };

  const renderDeleteConfirmModal = () => {
    if (!deleteConfirmJob) return null;
    const { activeWorkerCount } = deleteConfirmJob;
    return (
      <div
        className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-job-modal-title"
      >
        <div className="bg-white rounded-3xl w-full max-w-sm p-5 shadow-2xl border border-slate-200 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <Trash2 size={20} />
              </div>
              <h3 id="delete-job-modal-title" className="font-black text-base text-slate-900">
                Delete this job?
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setDeleteConfirmJob(null)}
              disabled={deletingJob}
              className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <p className="text-xs text-slate-600 font-medium leading-relaxed">
            This job and its applications will be permanently deleted. This cannot be undone.
          </p>

          {activeWorkerCount > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex items-start gap-2 text-xs font-bold text-amber-900">
              <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <span>
                This job has {activeWorkerCount} active worker{activeWorkerCount > 1 ? 's' : ''}. Are you sure? This will cancel the work.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setDeleteConfirmJob(null)}
              disabled={deletingJob}
              className="py-2.5 px-3 rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-black text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteJob}
              disabled={deletingJob}
              className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white font-black text-xs shadow-sm"
              data-testid="confirm-delete-job-btn"
            >
              {deletingJob ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (selectedJob) {
    const liveJob = allJobs.find((j) => String(j.id) === String(selectedJob.id)) || selectedJob;
    const liveJobApps = getApplicationsForJob(liveJob);
    const acceptedAppsCount = liveJobApps.filter((a) => isAcceptedApplicationStatus(a.status)).length;
    const computedRequired = Math.max(1, Number(liveJob.requiredWorkers || liveJob.workersRequired || 1));
    const computedConfirmed = Math.max(Number(liveJob.confirmedWorkers || liveJob.acceptedCount || 0), acceptedAppsCount);
    const computedRemaining = Math.max(0, computedRequired - computedConfirmed);
    const hasConfirmedWorker = liveJob.confirmedWorkerIds?.length > 0;
    const firstWorkerId = liveJob.confirmedWorkerIds?.[0];
    const empName = liveJob.organisationName || liveJob.employerName || currentUser?.fullName || currentUser?.name || 'Employer';
    const empPhone = liveJob.employerPhone || currentUser?.mobileNumber || currentUser?.phone || '9876543210';

    return (
      <div className="flex-1 flex flex-col bg-slate-50 h-full overflow-hidden">
        <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={closeJobDetail}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-black shrink-0"
            >
              <ArrowLeft size={15} /> Back
            </button>
            <span className="text-xs font-bold text-slate-500 truncate">Post Details</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => handleEditClick(e, liveJob)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-[11px] font-black"
            >
              <Pencil size={12} /> Edit Job
            </button>
            {!isJobFilled(liveJob) && (
              <button
                type="button"
                onClick={(e) => handleCloseJobClick(e, liveJob)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[11px] font-black"
              >
                <XCircle size={12} /> Close Job
              </button>
            )}
            <button
              type="button"
              onClick={(e) => handleDeleteClick(e, liveJob)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl text-[11px] font-black"
              data-testid="post-details-delete-btn"
            >
              <Trash2 size={12} /> Delete Job
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 pb-6">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  {!isJobFilled(liveJob) && liveJob.status !== 'COMPLETED' && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                      Actively Hiring
                    </span>
                  )}
                  <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 uppercase">
                    {liveJob.workCategory || 'Job'}
                  </span>
                  {liveJobApps.some((a) => {
                    const st = String(a.status || '').toLowerCase();
                    return st === 'started' || st === 'verified';
                  }) && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                      Working Now
                    </span>
                  )}
                </div>
                <h2 className="font-black text-base text-slate-900 mt-1">{liveJob.title}</h2>
                <p className="text-xs font-bold text-slate-600">{empName}</p>
              </div>
              <span className="font-black text-sm text-emerald-700 shrink-0">
                ₹{liveJob.wagePerWorker}/{liveJob.salaryType || 'day'}
              </span>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                {isKn ? 'ಕಾರ್ಮಿಕರ ಎಣಿಕೆ ನಿರ್ವಹಣೆ (Automatic Worker Counter):' : 'Automatic Worker Counter:'}
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-white p-2 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">{isKn ? 'ಅಗತ್ಯ ಕಾರ್ಮಿಕರು' : 'Required'}</span>
                  <span className="font-black text-sm text-slate-800">{computedRequired}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-green-200">
                  <span className="text-[10px] text-green-700 font-bold block">{isKn ? 'ದೃಢಪಟ್ಟವರು' : 'Confirmed'}</span>
                  <span className="font-black text-sm text-green-700">{computedConfirmed}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-blue-200">
                  <span className="text-[10px] text-blue-700 font-bold block">{isKn ? 'ಉಳಿದ ಸ್ಥಾನಗಳು' : 'Remaining'}</span>
                  <span className="font-black text-sm text-blue-700">{computedRemaining}</span>
                </div>
              </div>
              {(() => {
                const activeApp = liveJobApps.find((a) => isAcceptedApplicationStatus(a.status));
                if (!activeApp) return null;
                const st = String(activeApp.status || '').toLowerCase();
                const ps = String(activeApp.paymentStatus || '').toLowerCase();
                const isStarted = st === 'started' || st === 'verified' || st === 'completed';
                const isDone = st === 'completed';
                const isPaid = ps === 'waiting_for_worker_confirmation' || ps === 'paid_by_employer' || ps === 'payment_confirmed';
                const isConfirmed = ps === 'payment_confirmed';
                return (
                  <div className="mt-2.5 px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-bold text-slate-600 flex flex-wrap items-center gap-1">
                    <span className="text-emerald-700">✓ Accepted</span>
                    <span>→</span>
                    <span className={isStarted ? 'text-emerald-700' : 'text-slate-400'}>
                      {isStarted ? '✓ ' : ''}OTP Verified
                    </span>
                    <span>→</span>
                    <span className={isDone ? 'text-emerald-700' : 'text-slate-400'}>
                      {isDone ? '✓ ' : ''}Completed
                    </span>
                    <span>→</span>
                    <span className={isPaid ? 'text-emerald-700' : 'text-slate-400'}>
                      {isPaid ? '✓ ' : ''}Paid
                    </span>
                    <span>→</span>
                    <span className={isConfirmed ? 'text-emerald-800 font-black' : 'text-slate-400'}>
                      {isConfirmed ? '✓ ' : ''}Confirmed
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
            <div>
              <span className="text-[10px] font-black uppercase text-slate-400 block">Area &amp; Full Address</span>
              <div className="font-bold text-slate-800 mt-0.5 space-y-2">
                <ClickableMapLocation
                  location={liveJob.workplaceAddress || liveJob.location || ''}
                  latitude={liveJob.latitude ?? liveJob.lat}
                  longitude={liveJob.longitude ?? liveJob.lng}
                  fallback="Bengaluru"
                />
                <GetDirectionsButton
                  latitude={liveJob.latitude ?? liveJob.lat}
                  longitude={liveJob.longitude ?? liveJob.lng}
                  fallbackLocation={liveJob.workplaceAddress || liveJob.location || ''}
                  label="Get Directions (Google Maps)"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Timings</span>
                <span className="font-bold text-slate-800">
                  {formatTimeRange12h(liveJob.timings || liveJob.workingHours || liveJob.startTime) || 'Flexible'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Start Date</span>
                <span className="font-bold text-slate-800">{liveJob.workDate || liveJob.date || 'Immediate'}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <span className="text-[10px] font-black uppercase text-slate-400 block">Phone</span>
              <span className="font-black text-slate-900">{empPhone}</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-1.5">
            <span className="text-[10px] font-black uppercase text-slate-400 block">Work Description</span>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {liveJob.description || 'Employer job post.'}
            </p>
          </div>

          {/* Extra Employer Actions (OTP / Complete / Pay - Gig jobs only) */}
          {!isRecruitmentJob(liveJob) && (hasConfirmedWorker || liveJob.status === 'VERIFIED_WORK_STARTED') && (
            <div className="flex flex-wrap gap-2">
              {hasConfirmedWorker && liveJob.status === 'AWAITING_MEETING_VERIFICATION' && (
                <button
                  onClick={() =>
                    setOtpModalData({
                      contextType: 'JOB',
                      contextId: liveJob.id,
                      holderUserId: firstWorkerId,
                      verifierUserId: currentUser.id,
                      isHolder: false,
                      title: `${isKn ? 'ಭೇಟಿ ಪರಿಶೀಲನೆ:' : 'Meeting Verification:'} ${liveJob.title}`
                    })
                  }
                  className="flex-1 py-2.5 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <KeyRound size={14} />
                  {isKn ? 'ಕಾರ್ಮಿಕರ OTP ನಮೂದಿಸಿ' : 'Verify Worker OTP'}
                </button>
              )}

              {liveJob.status === 'VERIFIED_WORK_STARTED' && (
                <button
                  onClick={() => handleMarkJobCompleted(liveJob.id)}
                  className="flex-1 py-2.5 px-3 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 shadow-sm"
                >
                  <CheckCircle2 size={14} /> {isKn ? 'ಕೆಲಸ ಮುಕ್ತಾಯ' : 'Mark Complete'}
                </button>
              )}

              {hasConfirmedWorker && (
                <button
                  onClick={() =>
                    setPaymentModalData({
                      amount: liveJob.wagePerWorker,
                      purpose: 'JOB_PAYMENT',
                      contextType: 'JOB',
                      contextId: liveJob.id,
                      payeeUserId: firstWorkerId,
                      title: `${isKn ? 'ದಿನಗೂಲಿ ಪಾವತಿ:' : 'Daily Wage Payment:'} ${liveJob.title}`
                    })
                  }
                  className="flex-1 py-2.5 px-3 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 shadow-sm"
                >
                  <CreditCard size={14} /> {isKn ? 'ಕೂಲಿ ಪಾವತಿಸಿ' : 'Pay Wage'} (₹{liveJob.wagePerWorker})
                </button>
              )}
            </div>
          )}
        </div>

        <div className="bg-white border-t border-slate-200 p-3 grid grid-cols-3 gap-2 shrink-0">
          <a
            href={`tel:${empPhone}`}
            className="py-2.5 px-2 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <Phone size={14} /> Call
          </a>
          <button
            type="button"
            onClick={onOpenChat}
            className="py-2.5 px-2 rounded-xl bg-slate-100 text-slate-900 border border-slate-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <MessageSquare size={14} /> Chat
          </button>
          <button
            type="button"
            onClick={() => onViewApplicants(liveJob.postId || liveJob.id)}
            className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1 shadow-sm"
          >
            <Users size={14} /> Applications ({liveJobApps.length})
          </button>
        </div>
        {renderDeleteConfirmModal()}
      </div>
    );
  }

  return (
    <div ref={listScrollRef} className="p-4 space-y-4 overflow-y-auto h-full">
      {/* Top Action Bar */}
      <div className="bg-gradient-to-r from-blue-700 to-indigo-800 rounded-2xl p-4 text-white shadow-md flex items-center justify-between">
        <div>
          <h2 className="font-extrabold text-base leading-tight">
            {isKn ? 'ಉದ್ಯೋಗದಾತರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್' : 'Employer Dashboard'}
          </h2>
          <p className="text-xs text-blue-200 mt-0.5">
            {isKn ? 'ಕಾರ್ಮಿಕರ ಅಗತ್ಯತೆ ನಿರ್ವಹಣೆ ಮತ್ತು ನೇಮಕಾತಿ' : 'Manage job postings and hiring'}
          </p>
        </div>

        <button
          onClick={onNavigateToPostJob}
          className="px-3.5 py-2.5 bg-white text-blue-900 hover:bg-blue-50 font-black rounded-xl text-xs shadow transition-all active:scale-95 flex items-center gap-1 shrink-0"
        >
          <Plus size={16} /> {isKn ? 'ಹೊಸ ಕೆಲಸ ಪ್ರಕಟಿಸಿ' : 'Post New Job'}
        </button>
      </div>

      {toastMsg.text && (
        <div
          className={`p-3 rounded-xl text-xs font-bold border ${
            toastMsg.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Active vs History vs My Payments Tabs */}
      {(() => {
        const paidApps = employerApplications.filter((a) => Boolean(a.paymentStatus));
        return (
          <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => setJobTab('active')}
              className={`py-2 rounded-xl text-xs font-black transition-all ${
                jobTab === 'active' ? 'bg-blue-600 text-white shadow' : 'text-slate-600'
              }`}
            >
              Active ({activeJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setJobTab('history')}
              className={`py-2 rounded-xl text-xs font-black transition-all ${
                jobTab === 'history' ? 'bg-slate-900 text-white shadow' : 'text-slate-600'
              }`}
            >
              History ({historyJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setJobTab('payments')}
              className={`py-2 rounded-xl text-xs font-black transition-all ${
                jobTab === 'payments' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600'
              }`}
            >
              My Payments ({paidApps.length})
            </button>
          </div>
        );
      })()}

      {jobTab === 'payments' ? (
        <div className="space-y-2.5">
          <h3 className="font-black text-sm text-slate-900">
            My Payments ({employerApplications.filter((a) => Boolean(a.paymentStatus)).length})
          </h3>
          {employerApplications.filter((a) => Boolean(a.paymentStatus)).length === 0 ? (
            <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
              No payments recorded yet. Mark a completed job as Paid from Post Details → Applications.
            </div>
          ) : (
            employerApplications
              .filter((a) => Boolean(a.paymentStatus))
              .map((a) => {
                const ps = String(a.paymentStatus || '').toLowerCase();
                return (
                  <div
                    key={a.applicationId || a.id}
                    className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-black text-sm text-slate-900">{a.jobTitle || 'Job'}</h4>
                        <p className="text-xs font-bold text-slate-600">
                          Worker: {a.workerName || 'Worker'}
                        </p>
                      </div>
                      <span className="font-black text-sm text-emerald-700">₹{a.paymentAmount || 0}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                      <span className="text-slate-500 font-semibold">
                        {a.paymentMethod || 'Cash'} • {a.paidAt ? new Date(a.paidAt).toLocaleDateString() : 'Today'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          ps === 'payment_confirmed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ps === 'payment_disputed'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ps === 'payment_confirmed'
                          ? '✓ Confirmed'
                          : ps === 'payment_disputed'
                          ? '⚠️ Disputed'
                          : 'Waiting Confirmation'}
                      </span>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      ) : (
      /* Postings List with Automatic Requirement Tracker */
      <div>
        <h3 className="font-black text-sm text-slate-900 mb-3 flex items-center justify-between">
          <span>
            {jobTab === 'history'
              ? 'Filled & Completed Jobs (History)'
              : isKn
              ? 'ಸಕ್ರಿಯ ಕೆಲಸಗಳು ಮತ್ತು ಕಾರ್ಮಿಕರ ಎಣಿಕೆ (Requirements)'
              : 'Active Jobs & Worker Requirements'}
          </span>
          <span className="text-xs font-bold text-blue-700">{jobs.length} {isKn ? 'ಪ್ರಕಟಣೆಗಳು' : 'Posts'}</span>
        </h3>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">
            {isKn ? 'ಪ್ರಕಟಣೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading job postings...'}
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500 space-y-1.5">
            <Briefcase size={24} className="mx-auto text-slate-300" />
            <p className="font-semibold text-slate-600">
              {isKn
                ? 'ನೀವು ಇನ್ನೂ ಯಾವುದೇ ಕೆಲಸ ಪ್ರಕಟಿಸಿಲ್ಲ. ನಿಮ್ಮ ಮೊದಲ ಕೆಲಸವನ್ನು ಪ್ರಕಟಿಸಲು ಮೇಲಿನ + ಹೊಸ ಕೆಲಸ ಪ್ರಕಟಿಸಿ ಬಟನ್ ಒತ್ತಿರಿ.'
                : 'You have not posted any jobs yet. Tap + Post New Job above to post your first job.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {jobs.map((job) => {
              const empName = job.organisationName || job.employerName || currentUser?.fullName || currentUser?.name || 'Employer';
              const isHiring = !isJobFilled(job) && job.status !== 'COMPLETED';
              const locked = isJobEditLocked(job);

              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => openJobDetail(job)}
                  className="w-full text-left bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all active:scale-[0.99] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-black text-sm text-slate-900 leading-snug">
                      {job.title}
                    </h4>
                    <div className="flex items-center gap-1.5 shrink-0 relative">
                      {isHiring && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          Actively Hiring
                        </span>
                      )}
                      {locked && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center gap-0.5">
                          <Lock size={10} /> Locked
                        </span>
                      )}
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label="Job options"
                        data-testid={`job-menu-btn-${job.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuJobId((prev) => (prev === job.id ? null : job.id));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenMenuJobId((prev) => (prev === job.id ? null : job.id));
                          }
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                      >
                        <MoreVertical size={16} />
                      </span>

                      {openMenuJobId === job.id && (
                        <>
                          <div
                            className="fixed inset-0 z-30"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuJobId(null);
                            }}
                          />
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-8 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-40 text-xs font-bold text-slate-800"
                          >
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={() => {
                                setOpenMenuJobId(null);
                                openJobDetail(job);
                              }}
                              className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                            >
                              <Eye size={14} className="text-blue-600" /> View Details
                            </span>
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                setOpenMenuJobId(null);
                                handleEditClick(e, job);
                              }}
                              className={`w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer ${
                                locked ? 'text-slate-400' : 'text-slate-800'
                              }`}
                            >
                              <Pencil size={14} className={locked ? 'text-slate-400' : 'text-blue-600'} /> Edit Job
                            </span>
                            {!isJobFilled(job) && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => handleCloseJobClick(e, job)}
                                className="w-full px-3.5 py-2 hover:bg-amber-50 text-amber-800 flex items-center gap-2 cursor-pointer"
                              >
                                <XCircle size={14} className="text-amber-600" /> Close Job / Mark Filled
                              </span>
                            )}
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => handleDeleteClick(e, job)}
                              className="w-full px-3.5 py-2 hover:bg-red-50 text-red-600 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-0.5 pt-2"
                              data-testid={`delete-job-menu-item-${job.id}`}
                            >
                              <Trash2 size={14} className="text-red-600" /> Delete Job
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <p className="text-xs font-bold text-slate-600 truncate">
                    {empName}
                  </p>

                  <div className="flex items-center justify-between gap-2 text-xs text-slate-700 pt-0.5">
                    <ClickableMapLocation
                      location={job.workplaceAddress || job.location || ''}
                      latitude={job.latitude ?? job.lat}
                      longitude={job.longitude ?? job.lng}
                      fallback="Bengaluru"
                      truncate
                      className="font-semibold"
                    />
                    <span className="font-black text-emerald-700 shrink-0">
                      💰 ₹{job.wagePerWorker}/{job.salaryType || 'day'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-semibold">🕒 {job.workDate || job.date || 'Recent'}</span>
                      <span>•</span>
                      <span className="font-bold text-slate-700">{job.workCategory || 'Full-time'}</span>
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
      </div>
      )}

      {/* Meeting OTP Verification Modal */}
      {otpModalData && (
        <MeetingOtpModal
          isOpen={!!otpModalData}
          onClose={() => setOtpModalData(null)}
          contextType={otpModalData.contextType}
          contextId={otpModalData.contextId}
          holderUserId={otpModalData.holderUserId}
          verifierUserId={otpModalData.verifierUserId}
          isHolder={otpModalData.isHolder}
          title={otpModalData.title}
          onVerificationSuccess={() => loadEmployerJobs()}
        />
      )}

      {/* Payment Gateway Modal */}
      {paymentModalData && (
        <PaymentModal
          isOpen={!!paymentModalData}
          onClose={() => setPaymentModalData(null)}
          amount={paymentModalData.amount}
          purpose={paymentModalData.purpose}
          contextType={paymentModalData.contextType}
          contextId={paymentModalData.contextId}
          payeeUserId={paymentModalData.payeeUserId}
          title={paymentModalData.title}
          onPaymentSuccess={() => loadEmployerJobs()}
        />
      )}
      {/* Delete Job Confirmation Modal */}
      {renderDeleteConfirmModal()}
    </div>
  );
}

