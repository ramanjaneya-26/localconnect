import React, { useState, useEffect } from 'react';
import { ClipboardList, KeyRound, CheckCircle2, MapPin, CreditCard, Clock, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ClickableMapLocation, GetDirectionsButton } from '../../components/ClickableMapLocation';
import { api } from '../../services/api';
import { MeetingOtpModal } from '../../components/MeetingOtpModal';
import { PaymentModal } from '../../components/PaymentModal';

export function ActivityScreen({ onOpenChat }) {
  const { currentUser, activeRole } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [otpModalData, setOtpModalData] = useState(null);
  const [paymentModalData, setPaymentModalData] = useState(null);

  useEffect(() => {
    loadActivityData();
  }, [currentUser, activeRole]);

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
        <button onClick={loadActivityData} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500">
          <RefreshCw size={16} />
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">
          {isKn ? 'ಚಟುವಟಿಕೆ ವಿವರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...' : 'Loading activity details...'}
        </div>
      ) : (
        /* ROLE-SPECIFIC ACTIVITY LIST */
        <div className="space-y-3">
          {/* WORKER VIEW */}
          {activeRole === 'WORKER' && data && (
            <>
              {/* Confirmed / In Progress */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 block">
                  {isKn ? 'ದೃಢಪಟ್ಟ ಮತ್ತು ನಡೆಯುತ್ತಿರುವ ಕೆಲಸಗಳು' : 'Confirmed & Active Jobs'} ({data.confirmed?.length + data.inProgress?.length || 0}):
                </span>

                {[...(data.confirmed || []), ...(data.inProgress || [])].map((job) => {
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
                  {isKn ? 'ಪೂರ್ಣಗೊಂಡ ಕೆಲಸಗಳು' : 'Completed Jobs'} ({data.completed?.length || 0}):
                </span>
                {data.completed?.map((job) => (
                  <div key={job.id} className="bg-white p-3 rounded-2xl border border-slate-200 flex justify-between items-center text-xs">
                    <div>
                      <h4 className="font-bold text-slate-800">{job.title}</h4>
                      <span className="text-[11px] text-slate-500">{isKn ? 'ಗಳಿಕೆ:' : 'Earned:'} ₹{job.wagePerWorker}</span>
                    </div>
                    <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2 py-1 rounded-full border border-green-200">
                      ✓ {isKn ? 'ಪೂರ್ಣಗೊಂಡಿದೆ' : 'Completed'}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* EMPLOYER VIEW */}
          {activeRole === 'EMPLOYER' && data?.jobs && (
            <div className="space-y-3">
              {data.jobs.map((job) => (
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

