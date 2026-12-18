import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users,
  ChevronLeft,
  MapPin,
  CheckCircle2,
  XCircle,
  Eye,
  Phone,
  GraduationCap,
  Briefcase,
  RefreshCw,
  X,
  Clock,
  Star,
  AlertTriangle,
  ShieldCheck,
  MessageSquare,
  KeyRound,
  CreditCard
} from 'lucide-react';
import {
  formatAvailabilityLabel,
  doesWorkerMatchJobSchedule
} from '../../utils/availabilityUtils';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { NewUserBadge } from '../../components/NewUserBadge';
import { PaymentModal } from '../../components/PaymentModal';
import {
  subscribeJobApplicationsForPost,
  updateApplicationStatus,
  rateWorkerByEmployer,
  createOrGetChatThread,
  verifyWorkDayOtp,
  ensureWorkDayOtpForApplication,
  markApplicationIncomplete,
  isRecruitmentJob
} from '../../services/firestoreService';
import {
  PAYMENT_METHODS,
  markPaymentByEmployer
} from '../../services/paymentService';

function computeReliabilityPct(stats) {
  const completed = Number(stats?.totalCompleted || 0);
  const cancelled = Number(stats?.totalCancelled || 0);
  const noShow = Number(stats?.totalNoShow || 0);
  const denom = completed + cancelled + noShow;
  if (denom === 0) return 100;
  return Math.round((completed / denom) * 100);
}

export function JobApplicantsScreen({
  jobId,
  highlightApplicantId = null,
  autoRateApplicantId = null,
  onClearAutoRate,
  onBack,
  onApplicantConfirmed,
  onOpenChat
}) {
  const { currentUser } = useAuth();
  const [job, setJob] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedApplicantId, setSelectedApplicantId] = useState(null);
  const [sortBy, setSortBy] = useState('reliability'); // 'reliability' | 'rating' | 'completed' | 'lowest_noshow'
  const [ratingValue, setRatingValue] = useState(5);
  const [perfRating, setPerfRating] = useState(5);
  const [behavRating, setBehavRating] = useState(5);
  const [qualRating, setQualRating] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratePromptInfo, setRatePromptInfo] = useState(null);
  const [rateModalApp, setRateModalApp] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [otpTargetApp, setOtpTargetApp] = useState(null);
  const [otpBoxes, setOtpBoxes] = useState(['', '', '', '']);
  const [otpVerifyError, setOtpVerifyError] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const otpInputRefs = useRef([]);
  const [completeModalApp, setCompleteModalApp] = useState(null);
  const [showIncompletePicker, setShowIncompletePicker] = useState(false);
  const [incompleteReason, setIncompleteReason] = useState('Left Early');
  const [completingWork, setCompletingWork] = useState(false);
  const [paymentModalData, setPaymentModalData] = useState(null);
  const [paymentMethodMap, setPaymentMethodMap] = useState({});
  const [paymentAmountMap, setPaymentAmountMap] = useState({});
  const [payingAppId, setPayingAppId] = useState(null);

  useEffect(() => {
    if (!jobId) {
      setLoading(false);
      return;
    }

    const unsubJob = onSnapshot(doc(db, 'JobPosts', String(jobId)), (snap) => {
      if (snap.exists()) {
        setJob({ id: snap.id, ...snap.data() });
      }
    });

    const unsubApps = subscribeJobApplicationsForPost(jobId, (list) => {
      setApplicants((list || []).filter((a) => String(a.status || '').toLowerCase() !== 'withdrawn'));
      setLoading(false);
    });

    return () => {
      unsubJob();
      unsubApps();
    };
  }, [jobId]);

  useEffect(() => {
    if (!autoRateApplicantId || applicants.length === 0) return;
    const match = applicants.find(
      (a) => String(a.applicationId || a.id) === String(autoRateApplicantId)
    );
    if (match && !match.employerRated) {
      setPerfRating(5);
      setBehavRating(5);
      setQualRating(5);
      setRatingComment('');
      setRateModalApp(match);
    }
    if (onClearAutoRate) onClearAutoRate();
  }, [autoRateApplicantId, applicants, onClearAutoRate]);

  const handleStatusChange = async (application, newStatus) => {
    if (newStatus === 'Accepted' && String(application.status || '').toLowerCase() === 'accepted') {
      setErrorMsg('Already accepted');
      return;
    }
    try {
      setUpdatingId(application.applicationId || application.id);
      setErrorMsg('');
      setSuccessMsg('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const employerName = currentUser?.fullName || currentUser?.name || job?.employerName || 'Employer';
      await updateApplicationStatus({ application, newStatus, employerId, employerName });
      setSuccessMsg(`Application marked as ${newStatus}.`);
      if (newStatus === 'Hired' && !application.employerRated) {
        setRatePromptInfo({
          application,
          title: 'Worker Hired ✅',
          message: `You hired ${application.workerName || 'the worker'} for ${job?.title || application.jobTitle || 'this job'}. Please rate ${application.workerName || 'the worker'} based on your experience.`
        });
      }
      if (newStatus === 'Accepted' && onApplicantConfirmed) {
        onApplicantConfirmed();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to update application status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleOpenWorkerChat = async (application) => {
    try {
      const employerId = String(currentUser?.uid || currentUser?.firebaseUid || currentUser?.id || '');
      const workerId = String(application?.workerId || '');
      const jid = String(application?.jobPostId || jobId || '');
      const u = application?.userProfile || {};
      const wp = application?.workerProfile || {};
      const workerName = application?.workerName || u.fullName || wp.fullName || 'Worker';
      const thread = await createOrGetChatThread({
        jobId: jid,
        jobTitle: job?.title || application?.jobTitle || 'Job',
        employerId,
        employerName: currentUser?.fullName || currentUser?.name || job?.employerName || 'Employer',
        workerId,
        workerName,
        initialSystemMessage: `You accepted ${workerName} for this job`
      });
      if (onOpenChat) {
        onOpenChat(thread);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not open chat');
    }
  };

  const handleRateWorker = async (application, useCategories = false) => {
    try {
      setSubmittingRating(true);
      setErrorMsg('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const employerName = currentUser?.fullName || currentUser?.name || 'Employer';
      const avg = useCategories
        ? Math.round(((perfRating + behavRating + qualRating) / 3) * 10) / 10
        : ratingValue;
      await rateWorkerByEmployer({
        application,
        employerId,
        employerName,
        rating: avg,
        ...(useCategories ? { performance: perfRating, behaviour: behavRating, workQuality: qualRating } : {}),
        comment: ratingComment.trim()
      });
      setRatingComment('');
      setRateModalApp(null);
      setRatePromptInfo(null);
      setSuccessMsg(`Rated worker ${avg} ★ successfully!`);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to submit rating');
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleOpenOtpVerifyModal = (application) => {
    setOtpTargetApp(application);
    setOtpBoxes(['', '', '', '']);
    setOtpVerifyError('');
    if (application) {
      ensureWorkDayOtpForApplication(application, job, null, { forceGenerate: true }).catch(() => {});
    }
    setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 100);
  };

  const handleOtpBoxInput = (idx, val) => {
    setOtpVerifyError('');
    const digit = String(val || '').replace(/\D/g, '').slice(-1);
    const next = [...otpBoxes];
    next[idx] = digit;
    setOtpBoxes(next);
    if (digit && idx < 3) {
      otpInputRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpBoxKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !otpBoxes[idx] && idx > 0) {
      otpInputRefs.current[idx - 1]?.focus();
    }
  };

  const handleOtpBoxPaste = (e) => {
    e.preventDefault();
    const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 4).split('');
    if (digits.length === 0) return;
    setOtpBoxes([digits[0] || '', digits[1] || '', digits[2] || '', digits[3] || '']);
    setOtpVerifyError('');
  };

  const handleConfirmVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpTargetApp) return;
    const code = otpBoxes.join('');
    if (code.length !== 4) {
      setOtpVerifyError('Please enter all 4 digits.');
      return;
    }
    try {
      setVerifyingOtp(true);
      setOtpVerifyError('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const res = await verifyWorkDayOtp({
        applicationId: otpTargetApp.applicationId || otpTargetApp.id,
        enteredOtp: code,
        employerId
      });
      setOtpTargetApp(null);
      setOtpBoxes(['', '', '', '']);
      setSuccessMsg(`✓ Worker Verified - Work Started at ${res.timeLabel || 'now'}`);
    } catch (err) {
      setOtpVerifyError(err?.message || 'Wrong OTP. Ask worker again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleOpenCompleteModal = (application) => {
    const stLower = String(application?.status || '').toLowerCase();
    const isOtpVerified = stLower === 'started' || stLower === 'verified' || application?.otpStatus === 'verified';
    if (!isOtpVerified) {
      setErrorMsg('First verify OTP to start work.');
      return;
    }
    setCompleteModalApp(application);
    setShowIncompletePicker(false);
    setIncompleteReason('Left Early');
  };

  const handleConfirmWorkCompleted = async () => {
    if (!completeModalApp) return;
    try {
      setCompletingWork(true);
      setErrorMsg('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const employerName = currentUser?.fullName || currentUser?.name || job?.employerName || 'Employer';
      await updateApplicationStatus({
        application: completeModalApp,
        newStatus: 'Completed',
        employerId,
        employerName
      });
      setCompleteModalApp(null);
      setSuccessMsg('✓ Work Completed! Worker has been notified.');
    } catch (err) {
      setErrorMsg(err?.message || 'Could not mark work completed');
    } finally {
      setCompletingWork(false);
    }
  };

  const handleConfirmIncomplete = async (reasonChoice) => {
    if (!completeModalApp) return;
    try {
      setCompletingWork(true);
      setErrorMsg('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const employerName = currentUser?.fullName || currentUser?.name || job?.employerName || 'Employer';
      await markApplicationIncomplete({
        application: completeModalApp,
        employerId,
        employerName,
        reason: reasonChoice || incompleteReason
      });
      setCompleteModalApp(null);
      setShowIncompletePicker(false);
      setSuccessMsg(`Marked as ${reasonChoice || incompleteReason}. Worker notified.`);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not update status');
    } finally {
      setCompletingWork(false);
    }
  };

  const handleEmployerMarkPaid = async (app, defaultWage) => {
    const appId = app.applicationId || app.id;
    const method = paymentMethodMap[appId] || 'Cash';
    const amount = paymentAmountMap[appId] !== undefined ? paymentAmountMap[appId] : defaultWage;
    try {
      setPayingAppId(appId);
      setErrorMsg('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const employerName = currentUser?.fullName || currentUser?.name || job?.employerName || 'Employer';
      const res = await markPaymentByEmployer({
        application: app,
        job,
        employerId,
        employerName,
        paymentMethod: method,
        paymentAmount: amount
      });
      setSuccessMsg(
        res.isKeypadWorker
          ? `Paid ₹${res.paymentAmount} (${res.paymentMethod}). Keypad worker SMS sent.`
          : `Marked ₹${res.paymentAmount} paid by ${res.paymentMethod}. Waiting for worker confirmation.`
      );
      if (!app.employerRated) {
        const wName = app.workerName || 'Worker';
        const jTitle = job?.title || app.jobTitle || 'this job';
        setRatePromptInfo({
          application: app,
          title: 'Payment Completed ✅',
          message: `You paid ₹${res.paymentAmount} to ${wName} for ${jTitle}. Please rate ${wName} based on his work.`
        });
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not record payment');
    } finally {
      setPayingAppId(null);
    }
  };

  const sortedApplicants = useMemo(() => {
    const list = [...applicants];
    list.sort((a, b) => {
      const sa = a.workerStats || {};
      const sb = b.workerStats || {};
      if (sortBy === 'rating') {
        return Number(sb.ratingAvg || 0) - Number(sa.ratingAvg || 0) || Number(sb.totalCompleted || 0) - Number(sa.totalCompleted || 0);
      }
      if (sortBy === 'completed') {
        return Number(sb.totalCompleted || 0) - Number(sa.totalCompleted || 0);
      }
      if (sortBy === 'lowest_noshow') {
        return Number(sa.totalNoShow || 0) - Number(sb.totalNoShow || 0) || computeReliabilityPct(sb) - computeReliabilityPct(sa);
      }
      // Default: Highest Reliability Score first (tie-break by completed desc)
      return computeReliabilityPct(sb) - computeReliabilityPct(sa) || Number(sb.totalCompleted || 0) - Number(sa.totalCompleted || 0);
    });
    return list;
  }, [applicants, sortBy]);

  const selectedApplicant = useMemo(() => {
    if (!selectedApplicantId) return null;
    return applicants.find((a) => (a.applicationId || a.id) === selectedApplicantId) || null;
  }, [applicants, selectedApplicantId]);

  const requiredWorkers = Number(job?.workersRequired || 1);
  const acceptedWorkers = applicants.filter((a) => {
    const st = String(a.status || '').toLowerCase();
    return st === 'accepted' || st === 'started' || st === 'verified' || st === 'completed';
  }).length;
  const remainingWorkers = Math.max(0, requiredWorkers - acceptedWorkers);

  return (
    <div className="flex-1 flex flex-col p-4 bg-slate-50 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-200">
        <button onClick={onBack} className="p-1.5 hover:bg-slate-200 rounded-lg">
          <ChevronLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="font-black text-base text-slate-900 leading-tight">
            All Applicants ({applicants.length})
          </h2>
          <p className="text-[11px] text-slate-500 truncate">
            {job?.title || 'Job Post'}
          </p>
        </div>
      </div>

      {/* Required / Accepted / Remaining Tracker */}
      <div className="bg-white rounded-2xl p-3.5 border-2 border-blue-200 shadow-sm mb-3.5">
        <span className="text-[10px] font-black text-blue-900 uppercase tracking-widest block mb-1.5">
          Worker Requirement Tracker
        </span>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="bg-slate-50 p-2 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 block">Required</span>
            <span className="font-black text-base text-slate-800">{requiredWorkers}</span>
          </div>
          <div className="bg-green-50 p-2 rounded-xl border border-green-200">
            <span className="text-[10px] text-green-700 font-bold block">Accepted</span>
            <span className="font-black text-base text-green-700">{acceptedWorkers}</span>
          </div>
          <div className="bg-blue-50 p-2 rounded-xl border border-blue-200">
            <span className="text-[10px] text-blue-700 font-bold block">Remaining</span>
            <span className="font-black text-base text-blue-700">{remainingWorkers}</span>
          </div>
        </div>
      </div>

      {/* Sort Selector */}
      {applicants.length > 0 && (
        <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-2xl border border-slate-200 mb-3 text-xs">
          <span className="font-bold text-slate-600 shrink-0">Sort by:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="flex-1 font-extrabold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 outline-none"
          >
            <option value="reliability">Highest Reliability Score</option>
            <option value="rating">Best Rated</option>
            <option value="completed">Most Completed</option>
            <option value="lowest_noshow">Lowest No-Show</option>
          </select>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold mb-3">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold mb-3">
          {successMsg}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
          <RefreshCw size={22} className="animate-spin text-blue-600" />
          <span>Loading all applicants...</span>
        </div>
      ) : applicants.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-2">
          <Users size={32} className="mx-auto text-slate-300" />
          <p className="font-bold text-sm text-slate-700">No applicants yet</p>
          <p className="text-xs text-slate-500">
            When workers apply for this job, all applications will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3 pb-6">
          {sortedApplicants.map((app) => {
            const u = app.userProfile || {};
            const wp = app.workerProfile || {};
            const st = app.workerStats || {};
            const name = wp.name || wp.fullName || u.fullName || u.name || app.workerName || 'Worker';
            const cardPhoto = u.profilePhoto || u.photoUrl || wp.profilePhoto || wp.photoUrl || app.workerPhoto || '';
            const phone = wp.mobile || wp.phone || u.phone || u.mobileNumber || app.workerPhone || '';
            const appId = app.applicationId || app.id;
            const isUpdating = updatingId === appId;
            const ratingAvg = Number(st.ratingAvg || 0);
            const ratingCount = Number(st.ratingCount || 0);
            const completed = Number(st.totalCompleted || 0);
            const cancelled = Number(st.totalCancelled || 0);
            const noShow = Number(st.totalNoShow || 0);

            const isHighlighted = highlightApplicantId && String(appId) === String(highlightApplicantId);

            return (
              <div
                key={appId}
                className={`bg-white rounded-2xl p-4 border shadow-sm space-y-3 ${
                  isHighlighted ? 'border-blue-500 ring-2 ring-blue-200' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 flex-1 min-w-0">
                    {cardPhoto ? (
                      <img
                        src={cardPhoto}
                        alt={name}
                        className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-slate-200 text-slate-700 font-black text-sm flex items-center justify-center shrink-0">
                        {name.trim().charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-black text-sm text-slate-900 truncate">{name}</h4>
                        <NewUserBadge completedCount={completed} isNewUser={app.isNewUser} compact />
                      </div>
                    {/* Mini Trust Row */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-extrabold">
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        ⭐ {ratingCount > 0 ? ratingAvg.toFixed(1) : 'New'} ({ratingCount})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          completed > 0
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        ✅ {completed} Completed
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-700 border border-slate-200">
                        👁️ {Number(st.totalApplied || 0)} Shown
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          cancelled > 0
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        ❌ {cancelled} Cancelled
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border ${
                          noShow > 0
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        ⚠️ {noShow} No-Show
                      </span>
                    </div>
                    {phone && (
                      <p className="text-xs text-slate-600 flex items-center gap-1 mt-1">
                        <Phone size={12} className="text-blue-600" /> +91 {phone}
                      </p>
                    )}
                    {(wp.preferredLocation || u.currentLocation?.address) && (
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin size={11} className="text-red-500" />
                        {wp.preferredLocation || u.currentLocation?.address}
                      </p>
                    )}
                    </div>
                  </div>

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
                </div>

                {/* Quick profile summary */}
                {(wp.education || wp.experience || wp.expectedSalary) && (
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    {wp.education && (
                      <span className="text-slate-700 flex items-center gap-1">
                        <GraduationCap size={12} className="text-indigo-600" /> {wp.education}
                      </span>
                    )}
                    {wp.experience && (
                      <span className="text-slate-700 flex items-center gap-1">
                        <Briefcase size={12} className="text-emerald-600" /> {wp.experience}
                      </span>
                    )}
                    {wp.expectedSalary && (
                      <span className="text-slate-700 font-bold col-span-2">
                        Expected: ₹{wp.expectedSalary}
                      </span>
                    )}
                  </div>
                )}

                {/* Open Complete Profile + Individual Accept / Reject */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setRatingValue(5);
                      setRatingComment('');
                      setSelectedApplicantId(appId);
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1"
                  >
                    <Eye size={14} /> View Profile
                  </button>

                  {(() => {
                    const stLower = String(app.status || '').toLowerCase();
                    if (stLower === 'withdrawn') return null;

                    if (stLower === 'completed') {
                      const wageAmt = Number(job?.payment || job?.salary || job?.wagePerWorker || 500);
                      const pStatus = String(app.paymentStatus || '').toLowerCase();
                      const isPaidWaiting = pStatus === 'waiting_for_worker_confirmation' || pStatus === 'paid_by_employer';
                      const isPaymentConfirmed = pStatus === 'payment_confirmed';
                      const isPaymentDisputed = pStatus === 'payment_disputed';
                      const selectedMethod = paymentMethodMap[appId] || 'Cash';
                      const editedAmount = paymentAmountMap[appId] !== undefined ? paymentAmountMap[appId] : String(wageAmt);
                      const isPaying = payingAppId === appId;

                      return (
                        <div className="w-full space-y-2.5 pt-1">
                          <div className="px-3 py-2 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-black flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1">
                              <CheckCircle2 size={14} className="text-emerald-600" /> ✓ Work Completed
                            </span>
                            {app.completedTimeLabel && (
                              <span className="text-[11px] font-bold text-emerald-700">
                                at {app.completedTimeLabel}
                              </span>
                            )}
                          </div>

                          {/* 5-Step Timeline */}
                          <div className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-600 flex flex-wrap items-center gap-1">
                            <span className="text-emerald-700">✓ Accepted</span>
                            <span>→</span>
                            <span className="text-emerald-700">
                              ✓ Started {app.workStartedTimeLabel ? `(${app.workStartedTimeLabel})` : ''}
                            </span>
                            <span>→</span>
                            <span className="text-emerald-700">
                              ✓ Completed {app.completedTimeLabel ? `(${app.completedTimeLabel})` : ''}
                            </span>
                            <span>→</span>
                            <span className={isPaidWaiting || isPaymentConfirmed ? 'text-emerald-700' : 'text-slate-400'}>
                              {isPaidWaiting || isPaymentConfirmed ? '✓ ' : ''}Paid
                            </span>
                            <span>→</span>
                            <span className={isPaymentConfirmed ? 'text-emerald-800 font-black' : 'text-slate-400'}>
                              {isPaymentConfirmed ? '✓ ' : ''}Confirmed
                            </span>
                          </div>

                          {/* Payment Status Badges */}
                          {isPaidWaiting && (
                            <div className="p-2.5 bg-amber-50 border border-amber-300 text-amber-900 rounded-xl text-xs font-black space-y-1">
                              <div>⏳ Waiting for Worker to Confirm Payment (₹{app.paymentAmount} • {app.paymentMethod})</div>
                              {app.paymentKeypadAutoConfirmed && (
                                <p className="text-[10px] font-semibold text-amber-800">
                                  Keypad worker: SMS sent for payment confirmation. In production, SMS reply NO = dispute.
                                </p>
                              )}
                            </div>
                          )}

                          {isPaymentConfirmed && (
                            <div className="p-2.5 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-black space-y-0.5">
                              <div>✓ Worker Confirmed Payment Received (₹{app.paymentAmount} • {app.paymentMethod})</div>
                              {app.paymentKeypadAutoConfirmed && (
                                <p className="text-[10px] font-semibold text-emerald-800">
                                  Keypad worker: SMS sent for payment confirmation. In production, SMS reply NO = dispute.
                                </p>
                              )}
                            </div>
                          )}

                          {isPaymentDisputed && (
                            <div className="p-2.5 bg-red-50 border border-red-300 text-red-800 rounded-xl text-xs font-black space-y-1">
                              <div>⚠️ Payment Dispute - Worker says Not Received</div>
                              {app.paymentDisputeReason && (
                                <p className="text-[11px] font-bold text-red-700">
                                  Reason: {app.paymentDisputeReason}{app.paymentDisputeNote ? ` — ${app.paymentDisputeNote}` : ''}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Employer Payment Box (shown when not yet paid OR when resolving a dispute) */}
                          {(!pStatus || isPaymentDisputed) && (
                            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-black text-slate-900">
                                  {isPaymentDisputed ? 'Resolve Payment' : 'Pay Worker'}
                                </span>
                                <span className="font-bold text-blue-800">Job Wage: ₹{wageAmt}</span>
                              </div>

                              <div>
                                <span className="text-[11px] font-bold text-slate-700 block mb-1">Payment Method:</span>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {PAYMENT_METHODS.map((m) => (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => setPaymentMethodMap((prev) => ({ ...prev, [appId]: m }))}
                                      className={`py-1.5 px-2 rounded-lg text-[10px] font-black border transition-all ${
                                        selectedMethod === m
                                          ? 'bg-blue-600 text-white border-blue-600'
                                          : 'bg-white text-slate-700 border-slate-300'
                                      }`}
                                    >
                                      {m.split(' - ')[0]}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div>
                                <label className="text-[11px] font-bold text-slate-700 block mb-1">Amount Paid (₹):</label>
                                <input
                                  type="number"
                                  min="1"
                                  value={editedAmount}
                                  onChange={(e) => setPaymentAmountMap((prev) => ({ ...prev, [appId]: e.target.value }))}
                                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-black bg-white text-slate-900 outline-none focus:border-blue-600"
                                />
                              </div>

                              <button
                                type="button"
                                disabled={isPaying}
                                onClick={() => handleEmployerMarkPaid(app, wageAmt)}
                                className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-sm"
                              >
                                <CreditCard size={14} />
                                {isPaying
                                  ? 'Recording...'
                                  : isPaymentDisputed
                                  ? `Resolve - Mark as Paid Again (₹${editedAmount || wageAmt})`
                                  : `I Have Paid ₹${editedAmount || wageAmt}`}
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenWorkerChat(app)}
                              className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1"
                            >
                              <MessageSquare size={14} /> Chat with Worker
                            </button>
                          </div>
                        </div>
                      );
                    }

                    if (stLower === 'incomplete' || stLower === 'left_early') {
                      return (
                        <div className="w-full space-y-2 pt-1">
                          <div className="px-3 py-2 bg-amber-50 border border-amber-300 text-amber-900 rounded-xl text-xs font-black flex items-center justify-between gap-2">
                            <span>⚠️ {app.incompleteReason || 'Incomplete / Left Early'}</span>
                            {app.incompleteTimeLabel && (
                              <span className="text-[11px] font-bold">{app.incompleteTimeLabel}</span>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (stLower === 'started' || stLower === 'verified') {
                      return (
                        <div className="w-full space-y-2 pt-1">
                          <div className="px-3 py-2 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl text-xs font-black flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1">
                              <CheckCircle2 size={14} className="text-emerald-600" /> ✓ Worker Verified - Work Started
                            </span>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                              Working Now{app.workStartedTimeLabel ? ` (${app.workStartedTimeLabel})` : ''}
                            </span>
                          </div>
                          {/* Timeline */}
                          <div className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-bold text-slate-600 flex flex-wrap items-center gap-1.5">
                            <span className="text-emerald-700">✓ Accepted</span>
                            <span>→</span>
                            <span className="text-emerald-800 font-black">
                              ✓ OTP Verified {app.workStartedTimeLabel ? `(${app.workStartedTimeLabel})` : ''}
                            </span>
                            <span>→</span>
                            <span className="text-slate-400">Work Completed</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenWorkerChat(app)}
                              className="px-3 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1 shadow-sm"
                            >
                              <MessageSquare size={14} /> Chat
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleOpenCompleteModal(app)}
                              className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-sm flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 size={14} /> Mark Work Completed
                            </button>
                          </div>
                        </div>
                      );
                    }

                    if (stLower === 'hired') {
                      return (
                        <div className="w-full space-y-2 pt-1">
                          <div className="px-3 py-2 bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl text-xs font-black flex items-center justify-between">
                            <span>✓ Hired / Joined</span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenWorkerChat(app)}
                              className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1 shadow-sm"
                            >
                              <MessageSquare size={14} /> Chat with Worker
                            </button>
                            {app.workerPhone && (
                              <a
                                href={`tel:${app.workerPhone}`}
                                className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200 rounded-xl text-xs font-black flex items-center justify-center gap-1"
                              >
                                <Phone size={14} /> Call Worker
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (stLower === 'not selected') {
                      return (
                        <span className="px-3 py-2 bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-black flex items-center gap-1">
                          <XCircle size={14} /> NOT SELECTED
                        </span>
                      );
                    }

                    if (stLower === 'accepted') {
                      if (isRecruitmentJob(job) || isRecruitmentJob(app)) {
                        return (
                          <div className="w-full space-y-2 pt-1">
                            <div className="px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black">
                              ✓ Accepted - Chat to discuss joining
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenWorkerChat(app)}
                                className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1 shadow-sm"
                              >
                                <MessageSquare size={14} /> Chat with Worker
                              </button>
                              {app.workerPhone && (
                                <a
                                  href={`tel:${app.workerPhone}`}
                                  className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200 rounded-xl text-xs font-black flex items-center justify-center gap-1"
                                >
                                  <Phone size={14} /> Call Worker
                                </a>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleStatusChange(app, 'Hired')}
                                className="flex-1 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1 shadow-sm"
                              >
                                <CheckCircle2 size={14} /> Mark as Hired / Joined
                              </button>
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() => handleStatusChange(app, 'Not Selected')}
                                className="flex-1 py-2.5 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-black flex items-center justify-center gap-1"
                              >
                                <XCircle size={14} /> Mark as Not Selected
                              </button>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="w-full space-y-2 pt-1">
                          <div className="flex items-center gap-2">
                            <span className="px-3 py-2 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black flex items-center gap-1">
                              <CheckCircle2 size={14} /> ACCEPTED
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenWorkerChat(app)}
                              className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1 shadow-sm"
                            >
                              <MessageSquare size={14} /> Chat
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenOtpVerifyModal(app)}
                            className="w-full py-2.5 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-sm"
                          >
                            <KeyRound size={14} /> Verify Worker Arrival / Enter OTP
                          </button>
                        </div>
                      );
                    }

                    if (stLower === 'rejected') {
                      return (
                        <span className="px-3 py-2 bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-black flex items-center gap-1">
                          <XCircle size={14} /> REJECTED
                        </span>
                      );
                    }

                    return (
                      <>
                        {app.status === 'Applied' && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleStatusChange(app, 'Under Review')}
                            className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center gap-1"
                          >
                            <Clock size={14} /> Review
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleStatusChange(app, 'Accepted')}
                          className="flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                        >
                          <CheckCircle2 size={14} /> Accept
                        </button>

                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleStatusChange(app, 'Rejected')}
                          className="flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1 bg-red-600 hover:bg-red-700 text-white shadow-sm"
                        >
                          <XCircle size={14} /> Reject
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Worker Profile Modal (users + WorkerProfiles + workerStats) */}
      {ratePromptInfo && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-2xl border border-slate-200">
            <h3 className="font-black text-base text-slate-900">{ratePromptInfo.title}</h3>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">{ratePromptInfo.message}</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = ratePromptInfo.application;
                  setRatePromptInfo(null);
                  setPerfRating(5);
                  setBehavRating(5);
                  setQualRating(5);
                  setRatingComment('');
                  setRateModalApp(target);
                }}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl text-xs shadow-sm"
              >
                ⭐ Rate Worker Now
              </button>
              <button
                type="button"
                onClick={() => setRatePromptInfo(null)}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
              >
                Rate Later
              </button>
            </div>
          </div>
        </div>
      )}

      {rateModalApp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-3.5 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-slate-900">
                Rate {rateModalApp.workerName || 'Worker'}
              </h3>
              <button
                type="button"
                onClick={() => setRateModalApp(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X size={16} />
              </button>
            </div>

            {[
              { label: 'Performance', value: perfRating, setter: setPerfRating },
              { label: 'Behaviour', value: behavRating, setter: setBehavRating },
              { label: 'Work Quality', value: qualRating, setter: setQualRating }
            ].map((cat) => (
              <div key={cat.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>{cat.label}</span>
                  <span className="text-amber-600">{cat.value} ★</span>
                </div>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => cat.setter(n)}
                      className={`flex-1 py-1.5 rounded-lg border flex items-center justify-center ${
                        cat.value >= n
                          ? 'bg-amber-100 border-amber-400 text-amber-600'
                          : 'bg-white border-slate-200 text-slate-400'
                      }`}
                    >
                      <Star size={15} fill={cat.value >= n ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <textarea
              rows={2}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder="Optional comment about the worker..."
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs outline-none focus:border-amber-500"
            />

            <button
              type="button"
              disabled={submittingRating}
              onClick={() => handleRateWorker(rateModalApp, true)}
              className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl text-xs shadow-sm disabled:opacity-60"
            >
              {submittingRating ? 'Submitting...' : 'Submit Rating'}
            </button>
          </div>
        </div>
      )}

      {selectedApplicant && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-3 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-black text-base text-slate-900">Worker Complete Profile</h3>
              <button
                onClick={() => setSelectedApplicantId(null)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            {(() => {
              const u = selectedApplicant.userProfile || {};
              const wp = selectedApplicant.workerProfile || {};
              const st = selectedApplicant.workerStats || {};
              const skills = Array.isArray(wp.skills) ? wp.skills.join(', ') : wp.skills || 'Not specified';
              const reliabilityPct = computeReliabilityPct(st);
              const photo = u.profilePhoto || u.photoUrl || wp.profilePhoto || wp.photoUrl || selectedApplicant.workerPhoto || '';
              const displayName = wp.name || wp.fullName || u.fullName || u.name || selectedApplicant.workerName || 'Worker';
              const appId = selectedApplicant.applicationId || selectedApplicant.id;
              const isBusy = updatingId === appId;

              return (
                <div className="space-y-3 text-xs">
                  {/* Top: Photo, Name, Phone, Location, Gender */}
                  <div className="p-3 bg-slate-50 rounded-2xl flex items-center gap-3">
                    {photo ? (
                      <img
                        src={photo}
                        alt={displayName}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-slate-200 text-slate-700 font-black text-xl flex items-center justify-center shrink-0">
                        {displayName.trim().charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-black text-sm text-slate-900 truncate">{displayName}</p>
                        <NewUserBadge completedCount={Number(st.totalCompleted || 0)} isNewUser={selectedApplicant.isNewUser} compact />
                      </div>
                      <p className="text-slate-600">
                        Phone: +91 {wp.mobile || wp.phone || u.phone || u.mobileNumber || selectedApplicant.workerPhone || 'N/A'}
                      </p>
                      <p className="text-slate-600">Gender: {u.gender || 'Not specified'}</p>
                      <p className="text-slate-600 truncate">
                        Location: {wp.preferredLocation || u.currentLocation?.address || 'Not specified'}
                      </p>
                    </div>
                  </div>

                  {/* TRUST SCORE SECTION */}
                  <div className="p-3.5 bg-emerald-50/70 rounded-2xl border-2 border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-emerald-900 text-[11px] uppercase flex items-center gap-1">
                        <ShieldCheck size={14} className="text-emerald-600" />
                        Trust Score
                      </span>
                      <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-emerald-600 text-white">
                        Reliability Score: {reliabilityPct}%
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <div className="bg-white p-2 rounded-xl border border-emerald-100 font-bold text-amber-800">
                        ⭐ Rating: {st.ratingCount > 0 ? Number(st.ratingAvg || 0).toFixed(1) : 'New'} ({st.ratingCount || 0} reviews)
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-emerald-100 font-bold text-emerald-800">
                        ✅ Completed: {st.totalCompleted || 0}
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-emerald-100 font-bold text-blue-800">
                        ✅ Accepted: {st.totalAccepted || 0}
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-red-100 font-bold text-red-700">
                        ❌ Rejected: {st.totalRejected || 0}
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-red-100 font-bold text-red-700">
                        ❌ Cancelled: {st.totalCancelled || 0}
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-amber-100 font-bold text-amber-800">
                        ⚠️ No-Show: {st.totalNoShow || 0}
                      </div>
                      <div className="bg-white p-2 rounded-xl border border-slate-200 font-bold text-slate-800 col-span-2">
                        📝 Total Applied: {st.totalApplied || 0}
                      </div>
                    </div>
                  </div>

                  {/* JOB-SEEKER DETAILS */}
                  <div className="p-3 bg-blue-50/70 rounded-2xl border border-blue-100 space-y-1.5">
                    <p className="font-black text-blue-900 text-[11px] uppercase">Job-Seeker Details</p>
                    <p><span className="font-bold">Education:</span> {wp.education || 'Not specified'}</p>
                    <p><span className="font-bold">Experience:</span> {wp.experience || 'Not specified'}</p>
                    <p><span className="font-bold">Skills:</span> {skills}</p>
                    <p><span className="font-bold">Preferred Job Type:</span> {wp.preferred_work_type || wp.preferredJobType || 'Any'}</p>
                    <p><span className="font-bold">Expected Salary:</span> {wp.expectedSalary ? `₹${wp.expectedSalary}` : 'Not specified'}</p>
                    <p>
                      <span className="font-bold">Availability:</span> {formatAvailabilityLabel(wp.availability)}
                      {job && !doesWorkerMatchJobSchedule(wp.availability, job) && (
                        <span className="ml-1.5 text-[10px] font-black text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                          Weekend Only (Weekday Mismatch)
                        </span>
                      )}
                    </p>
                  </div>

                  {/* EMPLOYER ACTIONS IN POPUP */}
                  {selectedApplicant.status !== 'Withdrawn' && (
                    <div className="space-y-2 pt-1">
                      {(selectedApplicant.status === 'Applied' || selectedApplicant.status === 'Under Review') && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(selectedApplicant, 'Accepted')}
                            className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black flex items-center justify-center gap-1"
                          >
                            <CheckCircle2 size={14} /> Accept
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(selectedApplicant, 'Rejected')}
                            className="py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black flex items-center justify-center gap-1"
                          >
                            <XCircle size={14} /> Reject
                          </button>
                        </div>
                      )}

                      {String(selectedApplicant.status || '').toLowerCase() === 'accepted' && (
                        isRecruitmentJob(job) || isRecruitmentJob(selectedApplicant) ? (
                          <div className="space-y-2">
                            <div className="px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black">
                              ✓ Accepted - Chat to discuss joining
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedApplicantId(null);
                                  handleOpenWorkerChat(selectedApplicant);
                                }}
                                className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1"
                              >
                                <MessageSquare size={14} /> Chat with Worker
                              </button>
                              {selectedApplicant.workerPhone && (
                                <a
                                  href={`tel:${selectedApplicant.workerPhone}`}
                                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200 rounded-xl font-black text-xs flex items-center justify-center gap-1"
                                >
                                  <Phone size={14} /> Call Worker
                                </a>
                              )}
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  const target = selectedApplicant;
                                  setSelectedApplicantId(null);
                                  handleStatusChange(target, 'Hired');
                                }}
                                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1"
                              >
                                <CheckCircle2 size={14} /> Mark as Hired / Joined
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  const target = selectedApplicant;
                                  setSelectedApplicantId(null);
                                  handleStatusChange(target, 'Not Selected');
                                }}
                                className="flex-1 py-2.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-black text-xs flex items-center justify-center gap-1"
                              >
                                <XCircle size={14} /> Mark as Not Selected
                              </button>
                            </div>
                          </div>
                        ) : (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-3 py-1.5 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black flex items-center gap-1">
                              <CheckCircle2 size={14} /> ACCEPTED
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedApplicantId(null);
                                handleOpenWorkerChat(selectedApplicant);
                              }}
                              className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1"
                            >
                              <MessageSquare size={14} /> Chat
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const target = selectedApplicant;
                              setSelectedApplicantId(null);
                              handleOpenOtpVerifyModal(target);
                            }}
                            className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1"
                          >
                            <KeyRound size={14} /> Verify Worker Arrival / Enter OTP
                          </button>
                        </div>
                        )
                      )}

                      {(String(selectedApplicant.status || '').toLowerCase() === 'started' ||
                        String(selectedApplicant.status || '').toLowerCase() === 'verified') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            const target = selectedApplicant;
                            setSelectedApplicantId(null);
                            handleOpenCompleteModal(target);
                          }}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 size={14} /> Mark Work Completed
                        </button>
                      )}

                      {selectedApplicant.status === 'Completed' && !selectedApplicant.employerRated && (
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl space-y-2">
                          <p className="font-black text-amber-900">Rate Worker (1–5 Stars)</p>
                          <div className="flex gap-1.5 justify-center">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setRatingValue(n)}
                                className={`p-1.5 rounded-lg border ${
                                  ratingValue >= n
                                    ? 'bg-amber-100 border-amber-400 text-amber-600'
                                    : 'bg-white border-slate-200 text-slate-400'
                                }`}
                              >
                                <Star size={16} fill={ratingValue >= n ? 'currentColor' : 'none'} />
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={ratingComment}
                            onChange={(e) => setRatingComment(e.target.value)}
                            placeholder="Optional feedback..."
                            className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-xl outline-none"
                          />
                          <button
                            type="button"
                            disabled={submittingRating}
                            onClick={() => handleRateWorker(selectedApplicant)}
                            className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white font-black rounded-xl"
                          >
                            {submittingRating ? 'Submitting...' : 'Submit Rating'}
                          </button>
                        </div>
                      )}

                      {selectedApplicant.employerRated && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-center font-bold text-emerald-800">
                          ✓ You rated this worker {selectedApplicant.employerRating} ★
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {/* 4-Box Work-Day OTP Verification Modal (Employer enters OTP told by Worker) */}
      {otpTargetApp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmVerifyOtp}
            className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-amber-600" />
                <h3 className="font-black text-base text-slate-900">Verify Worker Arrival</h3>
              </div>
              <button
                type="button"
                onClick={() => setOtpTargetApp(null)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-slate-600 font-medium text-center">
              Ask <strong>{otpTargetApp.workerName || 'the worker'}</strong> for their 4-digit Work OTP and enter it below.
            </p>

            <div className="flex justify-center gap-3" onPaste={handleOtpBoxPaste}>
              {otpBoxes.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => (otpInputRefs.current[idx] = el)}
                  type="tel"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpBoxInput(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpBoxKeyDown(idx, e)}
                  className="w-12 h-14 text-center text-2xl font-black bg-slate-50 text-slate-900 border-2 border-slate-300 focus:border-amber-500 rounded-2xl outline-none transition-all"
                />
              ))}
            </div>

            {otpVerifyError && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold text-center">
                {otpVerifyError}
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingOtp || otpBoxes.join('').length !== 4}
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-black rounded-xl text-sm shadow-md transition-all"
            >
              {verifyingOtp ? 'Verifying...' : 'Verify OTP & Start Work'}
            </button>
          </form>
        </div>
      )}

      {/* Stage 2: Work Completed Confirmation Modal */}
      {completeModalApp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-black text-base text-slate-900">Work Completed?</h3>
              <button
                type="button"
                onClick={() => setCompleteModalApp(null)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-slate-700 font-medium leading-relaxed">
              Has <strong>{completeModalApp.workerName || 'the worker'}</strong> completed full work for{' '}
              <strong>{job?.title || completeModalApp.jobTitle || 'this job'}</strong> today?
            </p>

            {!showIncompletePicker ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={completingWork}
                  onClick={handleConfirmWorkCompleted}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs shadow-sm"
                >
                  {completingWork ? 'Saving...' : 'Yes, Completed'}
                </button>
                <button
                  type="button"
                  disabled={completingWork}
                  onClick={() => setCompleteModalApp(null)}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs"
                >
                  No, Not Yet
                </button>
                <button
                  type="button"
                  disabled={completingWork}
                  onClick={() => setShowIncompletePicker(true)}
                  className="w-full py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold rounded-xl text-xs"
                >
                  Mark as No-Show / Left Early
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 pt-1 border-t border-slate-100">
                <p className="text-xs font-black text-slate-800">Select Reason:</p>
                <div className="grid grid-cols-1 gap-1.5">
                  {['Left Early', 'Did Not Work Properly', 'Other'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={completingWork}
                      onClick={() => handleConfirmIncomplete(r)}
                      className="w-full py-2.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-black text-left"
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowIncompletePicker(false)}
                  className="w-full py-2 text-xs font-bold text-slate-500"
                >
                  Back
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Payment Modal */}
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
          onPaymentSuccess={() => {
            setPaymentModalData(null);
            setSuccessMsg('Payment completed successfully!');
          }}
        />
      )}
    </div>
  );
}
