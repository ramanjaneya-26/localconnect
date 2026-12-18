import React, { useState, useEffect, useMemo } from 'react';
import { ClipboardList, KeyRound, CheckCircle2, MapPin, CreditCard, Clock, RefreshCw, ArrowLeft, History, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ClickableMapLocation, GetDirectionsButton } from '../../components/ClickableMapLocation';
import { api } from '../../services/api';
import {
  subscribeWorkerApplications,
  subscribeJobPosts,
  subscribeEmployerJobApplications
} from '../../services/firestoreService';
import { MeetingOtpModal } from '../../components/MeetingOtpModal';
import { PaymentModal } from '../../components/PaymentModal';

function formatWorkType(job) {
  const wt = String(job?.workType || job?.jobType || job?.type || '').toLowerCase().trim();
  if (wt === 'part_time' || wt === 'parttime') return 'Part time';
  if (wt === 'full_time' || wt === 'fulltime') return 'Full time';
  if (wt === 'part_full_time' || wt === 'part_full') return 'Part / Full time';
  if (wt === 'gig' || wt === 'gig_work') return 'Gig Work';
  return job?.workCategory || '-';
}

function formatHistoryDate(raw) {
  if (!raw) return '-';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-GB');
}

function getEnglishLocation(job) {
  const raw = String(job?.workplaceAddress || job?.location || job?.area || '').trim();
  if (!raw) return '-';
  const englishOnly = raw.replace(/[\u0C80-\u0CFF]+/g, '').replace(/\s*,\s*,+/g, ',').replace(/^[\s,]+|[\s,]+$/g, '').trim();
  return englishOnly || '-';
}

export function ActivityScreen({ onOpenChat, onBack }) {
  const { currentUser, activeRole } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [data, setData] = useState(null);
  const [workerApps, setWorkerApps] = useState([]);
  const [employerJobs, setEmployerJobs] = useState([]);
  const [employerApps, setEmployerApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [otpModalData, setOtpModalData] = useState(null);
  const [paymentModalData, setPaymentModalData] = useState(null);
  const [showHistoryPage, setShowHistoryPage] = useState(false);
  const [selectedHistoryJob, setSelectedHistoryJob] = useState(null);

  useEffect(() => {
    loadActivityData();
  }, [currentUser, activeRole]);

  useEffect(() => {
    const uid = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
    if (!uid) {
      setWorkerApps([]);
      setEmployerJobs([]);
      setEmployerApps([]);
      return;
    }
    if (activeRole === 'WORKER') {
      const unsub = subscribeWorkerApplications(uid, (apps) => {
        setWorkerApps(Array.isArray(apps) ? apps : []);
      });
      return () => {
        if (typeof unsub === 'function') unsub();
      };
    }
    if (activeRole === 'EMPLOYER') {
      const unsubJobs = subscribeJobPosts({ employerId: uid }, (posts) => {
        setEmployerJobs(Array.isArray(posts) ? posts : []);
      });
      const unsubApps = subscribeEmployerJobApplications(uid, (apps) => {
        setEmployerApps(Array.isArray(apps) ? apps : []);
      });
      return () => {
        if (typeof unsubJobs === 'function') unsubJobs();
        if (typeof unsubApps === 'function') unsubApps();
      };
    }
  }, [currentUser, activeRole]);

  const employerCompletedJobs = useMemo(() => {
    if (activeRole !== 'EMPLOYER') return [];
    const appsByJob = new Map();
    employerApps.forEach((a) => {
      const jid = String(a?.jobPostId || a?.jobId || '');
      if (!jid) return;
      if (!appsByJob.has(jid)) appsByJob.set(jid, []);
      appsByJob.get(jid).push(a);
    });
    return employerJobs.filter((job) => {
      const statusUpper = String(job?.status || '').toUpperCase();
      if (['COMPLETED', 'PAID', 'HIRED', 'CANCELLED', 'EXPIRED', 'CLOSED'].includes(statusUpper)) {
        return true;
      }
      const jid = String(job?.postId || job?.id || '');
      const apps = appsByJob.get(jid) || [];
      if (apps.length === 0) return false;
      const hasActive = apps.some((a) => {
        const st = String(a?.status || '').toLowerCase();
        return st === 'accepted' || st === 'started' || st === 'verified';
      });
      if (hasActive) return false;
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
    });
  }, [activeRole, employerJobs, employerApps]);

  const historyItems = useMemo(() => {
    const byKey = new Map();
    const completedFromApi = Array.isArray(data?.completed) ? data.completed : [];
    completedFromApi.forEach((job) => {
      if (!job) return;
      const key = String(job.id || job.jobPostId || job.title || Math.random());
      byKey.set(key, {
        id: key,
        title: job.title || job.jobTitle || '-',
        employerName: job.employerName || job.paidByEmployerName || job.organisationName || '-',
        location: getEnglishLocation(job),
        rawDate: job.paymentConfirmedAt || job.completedAt || job.workDate || job.date || job.createdAt || '',
        dateDisplay: formatHistoryDate(job.paymentConfirmedAt || job.completedAt || job.workDate || job.date),
        pay: job.paymentAmount ?? job.wagePerWorker ?? job.dailyWage ?? job.salary ?? job.payment ?? null,
        paymentMethod: job.paymentMethod || '-',
        status: String(job.paymentStatus || '').toLowerCase() === 'payment_confirmed' ? 'Confirmed' : (job.status || 'Completed'),
        workType: formatWorkType(job),
        duration: job.duration || job.workingHours || job.timings || '-'
      });
    });

    workerApps.forEach((app) => {
      if (!app) return;
      const st = String(app.status || '').toLowerCase();
      const pSt = String(app.paymentStatus || '').toLowerCase();
      if (st !== 'completed' && st !== 'hired' && pSt !== 'payment_confirmed') return;
      const key = String(app.jobPostId || app.applicationId || app.id || app.jobTitle || Math.random());
      const existing = byKey.get(key) || {};
      const rawDate = app.paymentConfirmedAt || app.hiredAt || app.completedAt || app.workDate || app.updatedAt || app.createdAt || existing.rawDate || '';
      const jobTitleText = app.jobTitle || app.title || existing.title || '-';
      byKey.set(key, {
        id: key,
        title: st === 'hired' ? `Hired for ${jobTitleText}` : jobTitleText,
        employerName: app.paidByEmployerName || app.employerName || existing.employerName || '-',
        location: getEnglishLocation(app) !== '-' ? getEnglishLocation(app) : (existing.location || '-'),
        rawDate,
        dateDisplay: formatHistoryDate(rawDate) !== '-' ? formatHistoryDate(rawDate) : (existing.dateDisplay || '-'),
        pay: app.paymentAmount ?? app.dailyWage ?? app.salary ?? existing.pay ?? null,
        paymentMethod: app.paymentMethod || existing.paymentMethod || '-',
        status: st === 'hired' ? 'Hired' : pSt === 'payment_confirmed' ? 'Confirmed' : (app.status || existing.status || 'Completed'),
        workType: formatWorkType(app) !== '-' ? formatWorkType(app) : (existing.workType || '-'),
        duration: app.duration || app.workingHours || app.timings || existing.duration || '-'
      });
    });

    return Array.from(byKey.values()).sort((a, b) => {
      const ta = a.rawDate ? new Date(a.rawDate).getTime() : 0;
      const tb = b.rawDate ? new Date(b.rawDate).getTime() : 0;
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });
  }, [data, workerApps]);

  const loadActivityData = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      if (activeRole === 'WORKER') {
        const res = await api.getWorkerMyJobs(currentUser.id);
        setData(res);
      } else if (activeRole === 'EMPLOYER') {
        const res = await api.getEmployerMyJobs(currentUser.id);
        setData(res);
      } else if (activeRole === 'CUSTOMER') {
        const res = await api.getCustomerMyRequests(currentUser.id);
        setData(res);
      } else if (activeRole === 'SERVICE_PROVIDER') {
        const res = await api.getProviderMyServices(currentUser.id);
        setData(res);
      }
    } catch (err) {
      console.warn('Activity load error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteJob = async (jobId) => {
    if (!confirm(isKn ? 'ಈ ಕೆಲಸ ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಲು ಖಚಿತಪಡಿಸಿ?' : 'Confirm marking this job as completed?')) return;
    try {
      await api.completeJob(jobId, currentUser.id, 'Job finished.');
      await loadActivityData();
    } catch (e) {
      alert(e.message);
    }
  };

  const handleCompleteService = async (serviceId) => {
    if (!confirm(isKn ? 'ಈ ಸೇವೆ ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಲು ಖಚಿತಪಡಿಸಿ?' : 'Confirm marking this service as completed?')) return;
    try {
      await api.completeService(serviceId, currentUser.id, 'Service finished.');
      await loadActivityData();
    } catch (e) {
      alert(e.message);
    }
  };

  if (selectedHistoryJob) {
    const job = selectedHistoryJob || {};
    const payText =
      job?.pay !== null && job?.pay !== undefined && job?.pay !== ''
        ? `₹${Number(job.pay).toLocaleString('en-IN')}`
        : '-';
    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedHistoryJob(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-900 rounded-xl text-xs font-black shadow-xs"
          >
            <ArrowLeft size={15} /> Back
          </button>
          <h2 className="font-black text-sm text-slate-900">Work History Details</h2>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3 text-xs">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <h3 className="font-black text-base text-slate-900">{job?.title || '-'}</h3>
              <p className="text-slate-600 font-bold mt-0.5">{job?.employerName || '-'}</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-black shrink-0">
              ✓ {job?.status || 'Completed'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 text-slate-700">
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Job Title:</span>
              <span className="font-black text-slate-900 text-right">{job?.title || '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Employer Name:</span>
              <span className="font-bold text-slate-900 text-right">{job?.employerName || '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Location:</span>
              <span className="font-bold text-slate-900 text-right">{job?.location || '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Date / Work Date:</span>
              <span className="font-bold text-slate-900 text-right">{job?.dateDisplay || '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Pay:</span>
              <span className="font-black text-emerald-700 text-right">{payText}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Payment Method:</span>
              <span className="font-bold text-slate-900 text-right">{job?.paymentMethod || '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Status:</span>
              <span className="font-bold text-emerald-700 text-right">{job?.status || '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Work Type:</span>
              <span className="font-bold text-slate-900 text-right">{job?.workType || '-'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="font-bold text-slate-500">Duration / Hours:</span>
              <span className="font-bold text-slate-900 text-right">{job?.duration || '-'}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedHistoryJob(null)}
            className="w-full mt-2 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-xl text-xs"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  if (showHistoryPage) {
    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => (onBack ? onBack() : setShowHistoryPage(false))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-900 rounded-xl text-xs font-black shadow-xs"
            >
              <ArrowLeft size={15} /> Back
            </button>
            <h2 className="font-black text-sm text-slate-900">History ({historyItems.length})</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowHistoryPage(false)}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
          >
            Active Jobs
          </button>
        </div>

        {historyItems.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-xs font-bold text-slate-500">
            No completed works yet
          </div>
        ) : (
          <div className="space-y-2.5">
            {historyItems.map((item) => {
              const payLabel =
                item?.pay !== null && item?.pay !== undefined && item?.pay !== ''
                  ? `₹${item.pay}`
                  : '-';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedHistoryJob(item)}
                  className="w-full text-left bg-white p-3.5 rounded-2xl border border-slate-200 hover:border-blue-300 shadow-xs transition-all space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-xs text-slate-900 truncate">
                      {item?.title || '-'} - {item?.workType || '-'}
                    </span>
                    <ChevronRight size={14} className="text-slate-400 shrink-0" />
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 flex flex-wrap items-center gap-1.5">
                    <span>{item?.employerName || '-'}</span>
                    <span>|</span>
                    <span className="font-black text-emerald-700">{payLabel}</span>
                    <span>|</span>
                    <span>{item?.dateDisplay || '-'}</span>
                    <span>|</span>
                    <span className="text-emerald-700 font-bold">✓ {item?.status || 'Completed'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4">
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="font-extrabold text-sm text-slate-900">
            {isKn ? 'ನನ್ನ ಚಟುವಟಿಕೆ ಮತ್ತು ಪ್ರಗತಿ (My Activity)' : 'My Activity & Progress'}
          </h2>
          <span className="text-xs text-slate-500">
            {isKn ? 'ಪಾತ್ರ:' : 'Role:'} <strong>{activeRole}</strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {activeRole === 'WORKER' && (
            <button
              type="button"
              onClick={() => setShowHistoryPage(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-black"
            >
              <History size={14} /> History ({historyItems.length})
            </button>
          )}
          <button onClick={loadActivityData} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">
          {isKn ? 'ಚಟುವಟಿಕೆ ವಿವರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading activity details...'}
        </div>
      ) : (
        /* ROLE-SPECIFIC ACTIVITY LIST */
        <div className="space-y-3">
          {/* WORKER VIEW */}
          {activeRole === 'WORKER' && data && (() => {
            const completedIds = new Set(historyItems.map((h) => String(h.id)));
            const activeWorkerJobs = [...(data.confirmed || []), ...(data.inProgress || [])].filter((job) => {
              const st = String(job?.status || '').toUpperCase();
              if (['COMPLETED', 'PAID', 'HIRED', 'CANCELLED', 'EXPIRED'].includes(st)) return false;
              if (completedIds.has(String(job?.id || job?.jobPostId || ''))) return false;
              return true;
            });
            return (
            <>
              {/* Confirmed / In Progress */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 block">
                  {isKn ? 'ದೃಢಪಟ್ಟ ಮತ್ತು ನಡೆಯುತ್ತಿರುವ ಕೆಲಸಗಳು' : 'Confirmed & Active Jobs'} ({activeWorkerJobs.length}):
                </span>

                {activeWorkerJobs.map((job) => {
                  const isAwaitingMeeting = ['CONFIRMED', 'AWAITING_MEETING_VERIFICATION'].includes(job.status);
                  const isStarted = job.status === 'VERIFIED_WORK_STARTED';

                  return (
                    <div key={job.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-extrabold text-sm text-slate-900">{job.title}</h4>
                          <span className="text-xs text-slate-500 block">{isKn ? 'ಉದ್ಯೋಗದಾತರು:' : 'Employer:'} {job.employerName}</span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 uppercase">
                          {job.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex justify-between bg-slate-50 p-2 rounded-xl">
                        <span>{isKn ? 'ದಿನಾಂಕ:' : 'Date:'} {job.workDate}</span>
                        <span className="font-bold text-green-700">{isKn ? 'ದಿನಗೂಲಿ:' : 'Daily Wage:'} ₹{job.wagePerWorker}</span>
                      </div>

                      {(job.workplaceAddress || job.location || job.latitude) && (
                        <div className="flex items-center justify-between gap-2 text-xs pt-1">
                          <ClickableMapLocation
                            location={job.workplaceAddress || job.location || ''}
                            latitude={job.latitude ?? job.lat}
                            longitude={job.longitude ?? job.lng}
                            fallback="Exact Pin"
                            truncate
                            className="font-semibold"
                          />
                          <GetDirectionsButton
                            latitude={job.latitude ?? job.lat}
                            longitude={job.longitude ?? job.lng}
                            fallbackLocation={job.workplaceAddress || job.location || ''}
                            label="Get Directions"
                            className="shrink-0"
                          />
                        </div>
                      )}

                      {/* PHYSICAL MEETING OTP BUTTON FOR WORKER (Section 5.A) */}
                      {isAwaitingMeeting && (
                        <button
                          onClick={() =>
                            setOtpModalData({
                              contextType: 'JOB',
                              contextId: job.id,
                              holderUserId: currentUser.id,
                              verifierUserId: job.employerId,
                              isHolder: true,
                              title: `${isKn ? 'ಭೇಟಿ ಪರಿಶೀಲನೆ:' : 'Meeting Verification:'} ${job.title}`
                            })
                          }
                          className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <KeyRound size={15} /> {isKn ? 'ಮಾಲೀಕರಿಗೆ ತೋರಿಸಲು OTP (Meeting Code)' : 'Show Meeting OTP to Employer'}
                        </button>
                      )}

                      {isStarted && (
                        <div className="p-2 bg-green-50 text-green-800 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-green-200">
                          <CheckCircle2 size={16} /> {isKn ? 'ಕೆಲಸ ಅಧಿಕೃತವಾಗಿ ಪ್ರಾರಂಭವಾಗಿದೆ ✓' : 'Work Officially Started ✓'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Completed Jobs */}
              <div className="space-y-2 pt-2">
                <span className="text-xs font-bold text-slate-800 block">
                  {isKn ? 'ಪೂರ್ಣಗೊಂಡ ಕೆಲಸಗಳು' : 'Completed Jobs'} ({historyItems.length}):
                </span>
                {historyItems.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => setSelectedHistoryJob(job)}
                    className="w-full text-left bg-white p-3 rounded-2xl border border-slate-200 hover:border-blue-300 flex justify-between items-center text-xs"
                  >
                    <div>
                      <h4 className="font-bold text-slate-800">{job.title}</h4>
                      <span className="text-[11px] text-slate-500">
                        {isKn ? 'ಗಳಿಕೆ:' : 'Pay:'} {job.pay !== null && job.pay !== undefined ? `₹${job.pay}` : '-'}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2 py-1 rounded-full border border-green-200">
                      ✓ {job.status || (isKn ? 'ಪೂರ್ಣಗೊಂಡಿದೆ' : 'Completed')}
                    </span>
                  </button>
                ))}
              </div>
            </>
            );
          })()}

          {/* EMPLOYER VIEW */}
          {activeRole === 'EMPLOYER' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 block">
                  {isKn ? 'ಪೂರ್ಣಗೊಂಡ ಕೆಲಸಗಳು' : 'Completed Jobs'} ({employerCompletedJobs.length}):
                </span>
                {employerCompletedJobs.length === 0 ? (
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 text-xs text-slate-500 text-center">
                    No completed jobs yet.
                  </div>
                ) : (
                  employerCompletedJobs.map((job) => (
                    <div key={job.postId || job.id} className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex justify-between items-center text-xs">
                      <div className="min-w-0">
                        <h4 className="font-extrabold text-sm text-slate-900 truncate">{job.title || '-'}</h4>
                        <span className="text-[11px] text-slate-500">
                          ₹{job.payment ?? job.salary ?? job.wagePerWorker ?? 0} • {job.date || job.workDate || '-'}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2.5 py-1 rounded-full border border-green-200 shrink-0">
                        ✓ {job.status === 'COMPLETED' ? 'Completed' : job.status || 'Completed'}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {data?.jobs?.map((job) => (
                <div key={job.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">{job.title}</h4>
                      <span className="text-xs text-slate-500">{job.workCategory}</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 uppercase">
                      {job.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="text-xs bg-slate-50 p-2 rounded-xl flex justify-between">
                    <span>{isKn ? 'ಕಾರ್ಮಿಕರು:' : 'Workers:'} <strong>{job.confirmedWorkers} / {job.requiredWorkers}</strong></span>
                    <span>{isKn ? 'ಉಳಿದಿರುವುದು:' : 'Remaining:'} <strong className="text-blue-700">{job.remainingWorkers}</strong></span>
                  </div>

                  {job.status === 'VERIFIED_WORK_STARTED' && (
                    <button
                      onClick={() => handleCompleteJob(job.id)}
                      className="w-full py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1 shadow-sm"
                    >
                      <CheckCircle2 size={15} /> {isKn ? 'ಕೆಲಸ ಮುಕ್ತಾಯ ಎಂದು ಗುರುತಿಸಿ' : 'Mark Job Completed'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* CUSTOMER VIEW */}
          {activeRole === 'CUSTOMER' && data?.requests && (
            <div className="space-y-3">
              {data.requests.map((req) => (
                <div key={req.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">{req.title}</h4>
                      <span className="text-xs text-slate-500">{req.serviceCategory}</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 uppercase">
                      {req.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {req.status === 'VERIFIED_SERVICE_STARTED' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleCompleteService(req.id)}
                        className="flex-1 py-2 bg-green-600 text-white font-bold rounded-xl text-xs"
                      >
                        {isKn ? 'ಸೇವೆ ಮುಕ್ತಾಯಗೊಳಿಸಿ' : 'Complete Service'}
                      </button>
                      <button
                        onClick={() =>
                          setPaymentModalData({
                            amount: req.confirmedQuotation?.estimatedTotal || 500,
                            purpose: 'SERVICE_PAYMENT',
                            contextType: 'SERVICE',
                            contextId: req.id,
                            payeeUserId: req.confirmedProviderId,
                            title: `${isKn ? 'ಸೇವಾ ಶುಲ್ಕ:' : 'Service Fee:'} ${req.title}`
                          })
                        }
                        className="py-2 px-3 bg-slate-900 text-white font-bold rounded-xl text-xs"
                      >
                        {isKn ? 'ಪಾವತಿಸಿ' : 'Pay'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* SERVICE PROVIDER VIEW */}
          {activeRole === 'SERVICE_PROVIDER' && data && (
            <div className="space-y-3">
              {[...(data.confirmed || []), ...(data.active || [])].map((srv) => (
                <div key={srv.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">{srv.title}</h4>
                      <span className="text-xs text-slate-500">{isKn ? 'ಗ್ರಾಹಕರು:' : 'Customer:'} {srv.customerName}</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 uppercase">
                      {srv.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {srv.status === 'AWAITING_MEETING_VERIFICATION' && (
                    <button
                      onClick={() =>
                        setOtpModalData({
                          contextType: 'SERVICE',
                          contextId: srv.id,
                          holderUserId: currentUser.id,
                          verifierUserId: srv.customerId,
                          isHolder: true,
                          title: `${isKn ? 'ಭೇಟಿ ಪರಿಶೀಲನೆ:' : 'Meeting Verification:'} ${srv.title}`
                        })
                      }
                      className="w-full py-2.5 bg-amber-500 text-white font-extrabold rounded-xl text-xs flex items-center justify-center gap-1.5"
                    >
                      <KeyRound size={15} /> {isKn ? 'ಗ್ರಾಹಕರಿಗೆ ತೋರಿಸಲು OTP' : 'Show Meeting OTP to Customer'}
                    </button>
                  )}
                </div>
              ))}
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
          onVerificationSuccess={() => loadActivityData()}
        />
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
          onPaymentSuccess={() => loadActivityData()}
        />
      )}
    </div>
  );
}

