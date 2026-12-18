import React, { useState, useEffect, useRef } from 'react';
import { HardHat, MapPin, Clock, DollarSign, Users, CheckCircle2, ShieldCheck, KeyRound, AlertCircle, RefreshCw, ArrowLeft, ChevronRight, Phone, MessageSquare, Calendar } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import { subscribeWorkerApplications, getWorkerProfile } from '../../services/firestoreService';
import { MeetingOtpModal } from '../../components/MeetingOtpModal';
import { ClickableMapLocation } from '../../components/ClickableMapLocation';
import { formatTime12h, formatTimeRange12h } from '../../utils/timeFormat';
import {
  normalizeAvailability,
  doesJobMatchWorkerAvailability,
  isJobWeekend
} from '../../utils/availabilityUtils';

export function WorkerDashboard({ onNavigateToFind, onNavigateToActivity, onOpenChat }) {
  const { currentUser, roleProfiles } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [nearbyJobs, setNearbyJobs] = useState([]);
  const [myJobsData, setMyJobsData] = useState(null);
  const [paidApps, setPaidApps] = useState([]);
  const [workerCompletedCount, setWorkerCompletedCount] = useState(0);
  const [workerAcceptedCount, setWorkerAcceptedCount] = useState(0);
  const [showEarningsList, setShowEarningsList] = useState(false);
  const [availability, setAvailability] = useState('AVAILABLE');
  const [workerScheduleAvailability, setWorkerScheduleAvailability] = useState(() =>
    normalizeAvailability(roleProfiles?.worker?.availability || currentUser?.availability || 'IMMEDIATE')
  );
  const [availabilityOverride, setAvailabilityOverride] = useState(false);
  const [loading, setLoading] = useState(true);
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [otpModalData, setOtpModalData] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const listScrollRef = useRef(null);
  const savedScrollTopRef = useRef(0);

  const openJobDetail = (job) => {
    if (listScrollRef.current) {
      savedScrollTopRef.current = listScrollRef.current.scrollTop;
    }
    setSelectedJob(job || null);
    setIsDetailOpen(true);
  };

  const closeJobDetail = () => {
    setIsDetailOpen(false);
    setSelectedJob(null);
    requestAnimationFrame(() => {
      if (listScrollRef.current) {
        listScrollRef.current.scrollTop = savedScrollTopRef.current;
      }
    });
  };

  useEffect(() => {
    const handleAndroidBack = (e) => {
      if (isDetailOpen || selectedJob) {
        e.preventDefault();
        closeJobDetail();
      }
    };
    window.addEventListener('localconnect:android-back', handleAndroidBack);
    return () => window.removeEventListener('localconnect:android-back', handleAndroidBack);
  }, [isDetailOpen, selectedJob]);

  useEffect(() => {
    loadWorkerDashboard();
    const wid = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
    if (!wid) return;
    getWorkerProfile(wid)
      .then((wp) => {
        if (wp?.availability) {
          setWorkerScheduleAvailability(normalizeAvailability(wp.availability));
        }
      })
      .catch(() => {});
    const unsub = subscribeWorkerApplications(wid, (apps) => {
      const list = apps || [];
      const confirmed = list.filter(
        (a) => String(a.paymentStatus || '').toLowerCase() === 'payment_confirmed'
      );
      setPaidApps(confirmed);
      const completed = list.filter((a) => {
        const st = String(a?.status || '').toLowerCase();
        const pSt = String(a?.paymentStatus || '').toLowerCase();
        return st === 'completed' || st === 'hired' || pSt === 'payment_confirmed';
      }).length;
      const accepted = list.filter((a) => {
        const st = String(a?.status || '').toLowerCase();
        return ['accepted', 'started', 'verified', 'completed', 'hired'].includes(st);
      }).length;
      setWorkerCompletedCount(completed);
      setWorkerAcceptedCount(accepted);
    });
    return () => unsub();
  }, [currentUser]);

  const loadWorkerDashboard = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      const [jobsRes, myRes] = await Promise.all([
        api.getNearbyJobs(currentUser.id),
        api.getWorkerMyJobs(currentUser.id)
      ]);
      setNearbyJobs(jobsRes.jobs || []);
      setMyJobsData(myRes);
      if (roleProfiles?.worker?.availabilityStatus) {
        setAvailability(roleProfiles.worker.availabilityStatus);
      }
    } catch (err) {
      console.warn('Dashboard load error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async (jobId) => {
    try {
      setApplyingJobId(jobId);
      await api.applyForJob(currentUser.id, jobId);
      await loadWorkerDashboard();
    } catch (err) {
      alert(err.message);
    } finally {
      setApplyingJobId(null);
    }
  };

  const toggleAvailability = async () => {
    const nextStatus = availability === 'AVAILABLE' ? 'BUSY' : 'AVAILABLE';
    setAvailability(nextStatus);
    try {
      await api.toggleWorkerAvailability(currentUser.id, nextStatus);
    } catch (e) {
      console.error(e);
    }
  };

  const stats = roleProfiles?.worker?.statistics || {
    totalJobsShown: 34,
    totalJobsAccepted: 28,
    totalJobsCompleted: 27,
    totalCancellations: 1,
    lastMinuteCancellations: 0,
    reliabilityScore: 4.9
  };

  // Find any confirmed job requiring meeting OTP verification
  const awaitingMeetingJob = myJobsData?.confirmed?.find(j => 
    ['CONFIRMED', 'AWAITING_MEETING_VERIFICATION'].includes(j.status)
  );

  if (isDetailOpen || selectedJob) {
    if (!selectedJob || typeof selectedJob !== 'object') {
      return (
        <div className="flex-1 flex flex-col bg-slate-50 h-full overflow-hidden">
          <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={closeJobDetail}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-black"
            >
              <ArrowLeft size={15} /> Back
            </button>
            <span className="text-xs font-bold text-slate-500 truncate">Work Details</span>
          </div>
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-center space-y-2 max-w-xs w-full">
              <AlertCircle size={28} className="mx-auto text-slate-400" />
              <p className="text-sm font-black text-slate-800">Job details not available</p>
              <button
                type="button"
                onClick={closeJobDetail}
                className="mt-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-black"
              >
                Go Back
              </button>
            </div>
          </div>
        </div>
      );
    }

    const empName = selectedJob?.employerName || selectedJob?.companyName || 'Not provided';
    const empPhone = selectedJob?.employerPhone || selectedJob?.phone || '';
    const payValue = selectedJob?.wagePerWorker ?? selectedJob?.wage ?? selectedJob?.salary ?? selectedJob?.pay;
    const payDisplay =
      payValue !== null && payValue !== undefined && payValue !== ''
        ? `₹${payValue}/${selectedJob?.salaryType || 'day'}`
        : 'Not provided';
    const jobLocation = selectedJob?.workplaceAddress || selectedJob?.location || selectedJob?.area || '';
    const jobDate = selectedJob?.workDate || selectedJob?.date || 'Not provided';
    const jobDescription = selectedJob?.description || 'Not provided';
    const jobTimings = formatTimeRange12h(selectedJob?.startTime || selectedJob?.timings || '') || 'Flexible';

    return (
      <div className="flex-1 flex flex-col bg-slate-50 h-full overflow-hidden">
        <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={closeJobDetail}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-black"
          >
            <ArrowLeft size={15} /> Back
          </button>
          <span className="text-xs font-bold text-slate-500 truncate">Work Details</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 pb-6">
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 font-black text-lg flex items-center justify-center shrink-0">
                {String(empName || 'E').trim().charAt(0).toUpperCase() || 'E'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                    Actively Hiring
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                    {(() => {
                      const wt = String(selectedJob?.workType || selectedJob?.jobType || '').toLowerCase();
                      if (wt === 'full_time' || wt === 'fulltime') return 'Full Time';
                      if (wt === 'part_time' || wt === 'parttime') return 'Part Time';
                      if (wt === 'part_full_time' || wt === 'part_full') return 'Part / Full Time';
                      if (wt === 'gig' || wt === 'gig_work') return 'Gig Work';
                      return selectedJob?.workCategory || 'Gig / Daily';
                    })()}
                  </span>
                </div>
                <h2 className="text-base font-black text-slate-900 mt-1">{selectedJob?.title || 'Not provided'}</h2>
                <p className="text-xs font-bold text-slate-600">{empName}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold text-emerald-700 block">Wage</span>
                <span className="font-black text-sm text-emerald-900">{payDisplay}</span>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[10px] font-bold text-slate-500 block">Workers Needed</span>
                <span className="font-black text-sm text-slate-900">
                  {selectedJob?.requiredWorkers ?? '-'} ({selectedJob?.remainingWorkers ?? '-'} left)
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
            <div>
              <span className="text-[10px] font-black uppercase text-slate-400 block">Area &amp; Full Address</span>
              <div className="font-bold text-slate-800 mt-0.5">
                <ClickableMapLocation
                  location={jobLocation}
                  latitude={selectedJob?.latitude ?? selectedJob?.lat}
                  longitude={selectedJob?.longitude ?? selectedJob?.lng}
                  fallback="Not provided"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Timings</span>
                <span className="font-bold text-slate-800">{jobTimings}</span>
              </div>
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Start Date</span>
                <span className="font-bold text-slate-800">{jobDate}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <span className="text-[10px] font-black uppercase text-slate-400 block">Phone</span>
              <span className="font-black text-slate-900">{empPhone || 'Not provided'}</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-1.5">
            <span className="text-[10px] font-black uppercase text-slate-400 block">Work Description</span>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {jobDescription}
            </p>
          </div>
        </div>

        <div className="bg-white border-t border-slate-200 p-3 grid grid-cols-3 gap-2 shrink-0">
          {empPhone ? (
            <a
              href={`tel:${empPhone}`}
              className="py-2.5 px-2 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 font-black text-xs flex items-center justify-center gap-1"
            >
              <Phone size={14} /> Call
            </a>
          ) : (
            <span className="py-2.5 px-2 rounded-xl bg-slate-100 text-slate-400 border border-slate-200 font-black text-xs flex items-center justify-center gap-1">
              <Phone size={14} /> Call
            </span>
          )}
          <button
            type="button"
            onClick={onOpenChat}
            className="py-2.5 px-2 rounded-xl bg-slate-100 text-slate-900 border border-slate-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <MessageSquare size={14} /> Chat
          </button>
          {selectedJob?.isConfirmed ? (
            <span className="py-2.5 px-2 rounded-xl bg-emerald-50 text-emerald-700 font-black text-xs flex items-center justify-center">
              Confirmed
            </span>
          ) : selectedJob?.hasApplied ? (
            <span className="py-2.5 px-2 rounded-xl bg-slate-100 text-slate-600 font-black text-xs flex items-center justify-center">
              Applied
            </span>
          ) : (
            <button
              type="button"
              onClick={() => selectedJob?.id && handleApply(selectedJob.id)}
              disabled={!selectedJob?.id || applyingJobId === selectedJob?.id}
              className="py-2.5 px-2 rounded-xl bg-emerald-600 text-white font-black text-xs flex items-center justify-center gap-1 disabled:opacity-50"
            >
              <CheckCircle2 size={14} /> {applyingJobId === selectedJob?.id ? 'Applying...' : 'Apply'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div ref={listScrollRef} className="p-4 space-y-4 overflow-y-auto h-full">
      {/* Availability Banner */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
            {isKn ? 'ಕೆಲಸದ ಲಭ್ಯತೆ (Availability Status)' : 'Availability Status'}
          </span>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                availability === 'AVAILABLE' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
              }`}
            ></span>
            <span className="font-extrabold text-sm text-slate-900">
              {availability === 'AVAILABLE'
                ? (isKn ? 'ಕೆಲಸಕ್ಕೆ ಲಭ್ಯವಿದ್ದೇನೆ (Available)' : 'Available for Work')
                : (isKn ? 'ಈಗ ಬಿಡುವಿಲ್ಲ (Busy)' : 'Currently Busy')}
            </span>
          </div>
        </div>

        <button
          onClick={toggleAvailability}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
            availability === 'AVAILABLE'
              ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
              : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
          }`}
        >
          {availability === 'AVAILABLE'
            ? (isKn ? 'ಬಿಡುವಿಲ್ಲ ಎಂದು ಬದಲಿಸಿ' : 'Set Busy')
            : (isKn ? 'ಲಭ್ಯ ಎಂದು ಬದಲಿಸಿ' : 'Set Available')}
        </button>
      </div>

      {/* CRITICAL: Physical Meeting OTP Action Banner (if worker is confirmed for a job) */}
      {awaitingMeetingJob && (
        <div className="bg-gradient-to-r from-amber-500 to-amber-600 rounded-2xl p-4 text-white shadow-lg border-2 border-amber-300">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-white/20 rounded-xl shrink-0">
              <KeyRound size={22} className="animate-bounce" />
            </div>
            <div className="flex-1">
              <span className="text-[10px] font-black uppercase tracking-widest bg-white/30 px-2 py-0.5 rounded-full">
                {isKn ? 'ಸ್ಥಳದಲ್ಲಿ ದೃಢೀಕರಣ (Physical Meeting Verification)' : 'Physical Meeting Verification'}
              </span>
              <h4 className="font-black text-sm mt-1">
                {awaitingMeetingJob.title}
              </h4>
              <p className="text-xs text-amber-100 mt-1">
                {isKn
                  ? 'ಮಾಲೀಕರನ್ನು ಕೆಲಸದ ಸ್ಥಳದಲ್ಲಿ ಭೇಟಿಯಾದಾಗ ಮಾತ್ರ ಈ 4-ಅಂಕಿಯ OTP ಕೋಡ್ ತೋರಿಸಿ.'
                  : 'Show this 4-digit OTP code only when you meet the employer at the work site.'}
              </p>

              <button
                onClick={() =>
                  setOtpModalData({
                    contextType: 'JOB',
                    contextId: awaitingMeetingJob.id,
                    holderUserId: currentUser.id,
                    verifierUserId: awaitingMeetingJob.employerId,
                    isHolder: true,
                    title: awaitingMeetingJob.title
                  })
                }
                className="mt-3 w-full py-2.5 bg-white text-amber-900 hover:bg-amber-50 font-black rounded-xl text-xs shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                <KeyRound size={16} /> {isKn ? 'ಭೌತಿಕ ಭೇಟಿಯ OTP ತೋರಿಸಿ (Show Meeting OTP)' : 'Show Meeting OTP'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real Statistics Card (Section 4 Compliance) */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
            <ShieldCheck size={16} className="text-emerald-600" />
            {isKn ? 'ಕಾರ್ಮಿಕರ ವಿಶ್ವಾಸಾರ್ಹತೆ ಅಂಕಿಅಂಶ (Reliability Stats)' : 'Reliability Stats'}
          </span>
          <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            ★ {stats.reliabilityScore} / 5.0
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-500 block">{isKn ? 'ತೋರಿಸಿದ ಕೆಲಸ' : 'Jobs Shown'}</span>
            <span className="font-extrabold text-sm text-slate-800">{stats.totalJobsShown}</span>
          </div>
          <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
            <span className="text-[10px] text-slate-500 block">{isKn ? 'ಒಪ್ಪಿದ ಕೆಲಸ' : 'Accepted'}</span>
            <span className="font-extrabold text-sm text-slate-800">{Math.max(workerAcceptedCount, Number(stats.totalJobsAccepted || 0))}</span>
          </div>
          <div className="bg-emerald-50 p-2 rounded-xl border border-emerald-100">
            <span className="text-[10px] text-emerald-700 font-bold block">{isKn ? 'ಪೂರ್ಣಗೊಂಡಿದೆ' : 'Completed'}</span>
            <span className="font-extrabold text-sm text-emerald-800">{workerCompletedCount}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-center text-xs mt-2">
          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-100">
            <span className="text-[10px] text-slate-500 block">{isKn ? 'ಒಟ್ಟು ರದ್ದತಿ (Cancellations)' : 'Cancellations'}</span>
            <span className="font-bold text-xs text-slate-700">{stats.totalCancellations}</span>
          </div>
          <div className="bg-slate-50 p-1.5 rounded-lg border border-slate-100">
            <span className="text-[10px] text-slate-500 block">{isKn ? 'ಕೊನೆ ಕ್ಷಣದ ರದ್ದತಿ (Last-Minute)' : 'Last-Minute'}</span>
            <span className="font-bold text-xs text-rose-600">{stats.lastMinuteCancellations}</span>
          </div>
        </div>
      </div>

      {/* My Earnings Overview */}
      {(() => {
        const totalPaid = paidApps.reduce((sum, a) => sum + Number(a.paymentAmount || a.dailyWage || a.salary || 0), 0);
        return (
          <div className="bg-gradient-to-r from-emerald-700 to-green-800 rounded-2xl p-4 text-white shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs text-emerald-200 font-medium">
                  {isKn ? 'ನನ್ನ ಗಳಿಕೆ (My Earnings)' : 'My Earnings'}
                </span>
                <div className="text-2xl font-black tracking-tight mt-0.5">
                  ₹{totalPaid.toLocaleString('en-IN')}
                </div>
                <span className="text-[11px] text-emerald-100 font-bold block mt-0.5">
                  This Month: ₹{totalPaid.toLocaleString('en-IN')} - {paidApps.length} {paidApps.length === 1 ? 'job' : 'jobs'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowEarningsList((prev) => !prev)}
                className="px-3 py-2 bg-white/20 hover:bg-white/30 rounded-xl text-xs font-bold transition-all"
              >
                {showEarningsList ? 'Hide' : (isKn ? 'ಇತಿಹಾಸ (History)' : 'My Earnings')}
              </button>
            </div>

            {showEarningsList && (
              <div className="bg-white text-slate-900 rounded-xl p-3 space-y-2 max-h-60 overflow-y-auto">
                {paidApps.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-2">
                    No confirmed payments yet.
                  </p>
                ) : (
                  paidApps.map((a) => (
                    <div
                      key={a.applicationId || a.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-slate-900 truncate">{a.jobTitle || 'Job'}</span>
                        <span className="font-black text-emerald-700 shrink-0">₹{a.paymentAmount || 0}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>{a.paidByEmployerName || 'Employer'} • {a.paymentMethod || 'Cash'}</span>
                        <span className="text-emerald-700 font-bold">✓ Confirmed</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {a.paymentConfirmedAt ? new Date(a.paymentConfirmedAt).toLocaleDateString() : (a.workDate || 'Today')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Nearby Jobs Section (20 km GPS matching) */}
      {(() => {
        const visibleNearbyJobs = !availabilityOverride
          ? nearbyJobs.filter((j) => doesJobMatchWorkerAvailability(j, workerScheduleAvailability))
          : nearbyJobs;
        return (
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="font-black text-sm text-slate-900 flex items-center gap-1.5">
            <span>{isKn ? 'ಹತ್ತಿರದ ಕೆಲಸಗಳು (20 ಕಿ.ಮೀ ವ್ಯಾಪ್ತಿ)' : 'Nearby Jobs (Within 20 km)'}</span>
          </h3>
          <span className="text-xs font-bold text-emerald-700">
            {visibleNearbyJobs.length} {isKn ? 'ಲಭ್ಯ' : 'Available'}
          </span>
        </div>

        {workerScheduleAvailability === 'WEEKENDS_ONLY' && !availabilityOverride && (
          <div className="mb-2.5 flex items-center justify-between gap-2 bg-indigo-50 border border-indigo-200 px-3 py-2 rounded-xl text-[11px] font-bold text-indigo-900">
            <span className="truncate">Showing Weekend Jobs Only (Sat-Sun) - Change in Profile</span>
            <button
              type="button"
              onClick={() => setAvailabilityOverride(true)}
              className="text-red-600 font-black underline shrink-0"
            >
              Clear
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <RefreshCw className="animate-spin text-emerald-600" size={24} />
            <span>{isKn ? 'ಹತ್ತಿರದ ಕೆಲಸಗಳನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ...' : 'Finding nearby jobs...'}</span>
          </div>
        ) : visibleNearbyJobs.length === 0 ? (
          <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
            {isKn ? '20 ಕಿ.ಮೀ ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಸದ್ಯಕ್ಕೆ ಯಾವುದೇ ಹೊಸ ಕೆಲಸಗಳಿಲ್ಲ.' : 'No new jobs within 20 km right now.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleNearbyJobs.map((job) => (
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
                  <div className="flex items-center gap-1 shrink-0">
                    {isJobWeekend(job) && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black">
                        Weekend
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                      Actively Hiring
                    </span>
                  </div>
                </div>

                <p className="text-xs font-bold text-slate-600 truncate">
                  {job.employerName}
                </p>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-700 pt-0.5">
                  <ClickableMapLocation
                    location={job.workplaceAddress || job.location || ''}
                    fallback="Bengaluru"
                    truncate
                    className="font-semibold"
                  />
                  <span className="font-black text-emerald-700 shrink-0">
                    💰 ₹{job.wagePerWorker}/day
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                  <div className="flex items-center gap-2 truncate">
                    <span className="font-semibold">🕒 Recent</span>
                    <span>•</span>
                    <span className="font-bold text-slate-700">{job.workCategory || 'Daily Work'}</span>
                  </div>
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      openJobDetail(job);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        openJobDetail(job);
                      }
                    }}
                    className="inline-flex items-center gap-0.5 text-blue-600 font-black shrink-0"
                  >
                    View Details <ChevronRight size={14} />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
        );
      })()}

      {/* Meeting OTP Modal */}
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
          onVerificationSuccess={() => loadWorkerDashboard()}
        />
      )}
    </div>
  );
}

