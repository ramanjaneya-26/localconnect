import React, { useState, useEffect, useRef } from 'react';
import { Briefcase, Plus, Users, MapPin, Clock, DollarSign, CheckCircle2, KeyRound, ShieldAlert, CreditCard, ArrowLeft, ChevronRight, Phone, MessageSquare, Calendar } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import { subscribeJobPosts, isJobFilled, normalizeJobCounts } from '../../services/firestoreService';
import { MeetingOtpModal } from '../../components/MeetingOtpModal';
import { PaymentModal } from '../../components/PaymentModal';
import { formatTime12h, formatTimeRange12h } from '../../utils/timeFormat';

export function EmployerDashboard({ onNavigateToPostJob, onViewApplicants, onOpenChat }) {
  const { currentUser } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [firestoreJobs, setFirestoreJobs] = useState([]);
  const [backendJobs, setBackendJobs] = useState([]);
  const [jobTab, setJobTab] = useState('active'); // 'active' | 'history'
  const [loading, setLoading] = useState(true);
  const [otpModalData, setOtpModalData] = useState(null);
  const [paymentModalData, setPaymentModalData] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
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
    loadEmployerJobs();
    return () => unsub();
  }, [employerId]);

  const loadEmployerJobs = async () => {
    if (!currentUser?.id) return;
    try {
      const res = await api.getEmployerMyJobs(currentUser.id);
      setBackendJobs(res.jobs || []);
    } catch (err) {
      console.warn('Backend employer jobs skipped:', err.message);
    }
  };

  const allJobs = [...firestoreJobs, ...backendJobs.filter((bj) => !firestoreJobs.some((fj) => fj.title === bj.title))];
  const activeJobs = allJobs.filter((j) => !isJobFilled(j));
  const historyJobs = allJobs.filter((j) => isJobFilled(j));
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

  if (selectedJob) {
    const liveJob = [...firestoreJobs, ...backendJobs].find((j) => j.id === selectedJob.id) || selectedJob;
    const hasConfirmedWorker = liveJob.confirmedWorkerIds?.length > 0;
    const firstWorkerId = liveJob.confirmedWorkerIds?.[0];
    const empName = liveJob.organisationName || liveJob.employerName || currentUser?.fullName || currentUser?.name || 'Employer';
    const empPhone = liveJob.employerPhone || currentUser?.mobileNumber || currentUser?.phone || '9876543210';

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
          <span className="text-xs font-bold text-slate-500 truncate">Post Details</span>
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
                </div>
                <h2 className="font-black text-base text-slate-900 mt-1">{liveJob.title}</h2>
                <p className="text-xs font-bold text-slate-600">{empName}</p>
              </div>
              <span className="font-black text-sm text-emerald-700 shrink-0">
                ₹{liveJob.wagePerWorker}/day
              </span>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                {isKn ? 'ಕಾರ್ಮಿಕರ ಎಣಿಕೆ ನಿರ್ವಹಣೆ (Automatic Worker Counter):' : 'Automatic Worker Counter:'}
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-white p-2 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">{isKn ? 'ಅಗತ್ಯ ಕಾರ್ಮಿಕರು' : 'Required'}</span>
                  <span className="font-black text-sm text-slate-800">{liveJob.requiredWorkers}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-green-200">
                  <span className="text-[10px] text-green-700 font-bold block">{isKn ? 'ದೃಢಪಟ್ಟವರು' : 'Confirmed'}</span>
                  <span className="font-black text-sm text-green-700">{liveJob.confirmedWorkers}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-blue-200">
                  <span className="text-[10px] text-blue-700 font-bold block">{isKn ? 'ಉಳಿದ ಸ್ಥಾನಗಳು' : 'Remaining'}</span>
                  <span className="font-black text-sm text-blue-700">{liveJob.remainingWorkers}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5 text-xs">
            <div>
              <span className="text-[10px] font-black uppercase text-slate-400 block">Area &amp; Full Address</span>
              <p className="font-bold text-slate-800 flex items-start gap-1.5 mt-0.5">
                <MapPin size={14} className="text-red-500 shrink-0 mt-0.5" />
                <span>{liveJob.workplaceAddress || liveJob.location || 'Bengaluru'}</span>
              </p>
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
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Phone</span>
                <span className="font-black text-slate-900">{empPhone}</span>
              </div>
              <a
                href={`tel:${empPhone}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 font-black text-xs"
              >
                <Phone size={13} /> Call
              </a>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-1.5">
            <span className="text-[10px] font-black uppercase text-slate-400 block">Work Description</span>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {liveJob.description || 'Employer job post.'}
            </p>
          </div>

          {/* Extra Employer Actions (OTP / Complete / Pay) */}
          {(hasConfirmedWorker || liveJob.status === 'VERIFIED_WORK_STARTED') && (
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
            onClick={() => onViewApplicants(liveJob.id)}
            className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1 shadow-sm"
          >
            <Users size={14} /> Applicants ({liveJob.applicants?.length || 0})
          </button>
        </div>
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

      {/* Active vs History Tabs */}
      <div className="grid grid-cols-2 gap-2 bg-white p-1 rounded-2xl border border-slate-200">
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
          History / Filled ({historyJobs.length})
        </button>
      </div>

      {/* Postings List with Automatic Requirement Tracker */}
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
          <div className="p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500 space-y-2">
            <p>{isKn ? 'ನೀವು ಇನ್ನೂ ಯಾವುದೇ ಕೆಲಸ ಪ್ರಕಟಿಸಿಲ್ಲ.' : 'You have not posted any jobs yet.'}</p>
            <button
              onClick={onNavigateToPostJob}
              className="px-4 py-2 bg-blue-600 text-white font-bold rounded-xl text-xs"
            >
              {isKn ? '+ ಮೊದಲ ಕೆಲಸ ಪ್ರಕಟಿಸಿ' : '+ Post First Job'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {jobs.map((job) => {
              const empName = job.organisationName || job.employerName || currentUser?.fullName || currentUser?.name || 'Employer';
              const isHiring = !isJobFilled(job) && job.status !== 'COMPLETED';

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
                    {isHiring && (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                        Actively Hiring
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-bold text-slate-600 truncate">
                    {empName}
                  </p>

                  <div className="flex items-center justify-between text-xs text-slate-700 pt-0.5">
                    <span className="font-semibold truncate">
                      📍 {job.workplaceAddress || job.location || 'Bengaluru'}
                    </span>
                    <span className="font-black text-emerald-700 shrink-0">
                      💰 ₹{job.wagePerWorker}/day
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
    </div>
  );
}

