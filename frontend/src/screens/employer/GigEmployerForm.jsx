import React, { useState, useEffect } from 'react';
import { Users, Calendar, Clock, MapPin, ArrowRight, ArrowLeft, RefreshCw, AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import { saveDocumentToFirestore } from '../../firebase';
import { createJobPost, updateJobPost, hasAcceptedWorkerForJob } from '../../services/firestoreService';
import { TimePicker12h } from '../../components/TimePicker12h';
import { formatTimeRange12h } from '../../utils/timeFormat';
import { ExactLocationPicker } from '../../components/ExactLocationPicker';
import { hasValidCoords } from '../../utils/locationUtils';
import {
  WORK_SCHEDULE_OPTIONS,
  isWeekendDate,
  getDayName,
  getNextWeekendDates
} from '../../utils/availabilityUtils';

const DEFAULT_GIG_WORKS = [
  { name: 'Event helpers', emoji: '🎪' },
  { name: 'Hospital helpers', emoji: '🏥' },
  { name: 'Loading/Unloading/Moving', emoji: '📦' },
  { name: 'Last min delivery', emoji: '🛵' },
  { name: 'Retail and warehouse picking', emoji: '🛒' },
  { name: 'Cleaning utensils', emoji: '🍽️' },
];

function parseTimingsPair(timingsStr) {
  const parts = String(timingsStr || '').split(/\s*(?:-|to)\s*/i).map((s) => s.trim()).filter(Boolean);
  return { start: parts[0] || '', end: parts[1] || '' };
}

export function GigEmployerForm({ editingJob = null, onComplete, onDone, onBack }) {
  const { currentUser, currentGps, registerRole } = useAuth();
  const { t } = useLanguage();
  const isEditMode = Boolean(editingJob);
  const parsedTimings = parseTimingsPair(editingJob?.timings || editingJob?.workingHours || editingJob?.duration);

  // 1. Work - SINGLE-SELECT
  const initialWork = editingJob?.category || editingJob?.title || '';
  const [selectedWork, setSelectedWork] = useState(initialWork);
  const [customWorks, setCustomWorks] = useState(
    initialWork && !DEFAULT_GIG_WORKS.some((w) => w.name.toLowerCase() === initialWork.toLowerCase())
      ? [initialWork]
      : []
  );
  const [customWorkInput, setCustomWorkInput] = useState('');
  const [jobDescription, setJobDescription] = useState(editingJob?.description || '');
  const [requiredSkills, setRequiredSkills] = useState(editingJob?.requiredSkills || '');

  // 2. No of workers - number input
  const [noOfWorkers, setNoOfWorkers] = useState(
    editingJob ? String(editingJob.requiredWorkers || editingJob.workersRequired || 1) : ''
  );

  // 3. Work Days / Schedule & Date - date picker with weekend auto-detection
  const today = new Date().toISOString().split('T')[0];
  const [workSchedule, setWorkSchedule] = useState(editingJob?.workSchedule || 'SPECIFIC_DATE');
  const [workDate, setWorkDate] = useState(editingJob?.date || editingJob?.workDate || '');
  const autoDetectedWeekend =
    workSchedule === 'WEEKENDS_ONLY' || workSchedule === 'FULL_WEEK'
      ? true
      : workSchedule === 'WEEKDAYS_ONLY'
      ? false
      : isWeekendDate(workDate) === true;

  // 4. Timings - Start Time + End Time pickers
  const [startTime, setStartTime] = useState(editingJob?.startTime && !String(editingJob.startTime).includes('-') ? editingJob.startTime : parsedTimings.start);
  const [endTime, setEndTime] = useState(editingJob?.endTime || parsedTimings.end);

  // 5. Payment - radio Per Day OR Per Job + Amount input
  const [paymentType, setPaymentType] = useState(editingJob?.salaryType || ''); // 'Per Day' or 'Per Job'
  const [amount, setAmount] = useState(
    editingJob ? String(editingJob.payment || editingJob.salary || editingJob.wagePerWorker || '') : ''
  );

  // 6. Exact Job Location (GPS or Map Pin ONLY - No Manual Typing)
  const initialLocationData = hasValidCoords(editingJob)
    ? {
        latitude: Number(editingJob.latitude ?? editingJob.lat),
        longitude: Number(editingJob.longitude ?? editingJob.lng),
        fullAddress: editingJob.workplaceAddress || editingJob.fullAddress || editingJob.location || '',
        address: editingJob.location || editingJob.workplaceAddress || '',
        area: editingJob.area || '',
        city: editingJob.city || 'Bengaluru',
        pincode: editingJob.pincode || ''
      }
    : hasValidCoords(currentUser?.currentLocation)
    ? currentUser.currentLocation
    : hasValidCoords(currentGps)
    ? currentGps
    : null;
  const [locationData, setLocationData] = useState(initialLocationData);
  const location = locationData?.fullAddress || locationData?.address || '';

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isEditLocked, setIsEditLocked] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [savedGig, setSavedGig] = useState(null);

  useEffect(() => {
    if (!editingJob) return;
    const jid = editingJob.postId || editingJob.id;
    hasAcceptedWorkerForJob(jid, editingJob)
      .then((locked) => {
        if (locked) {
          setIsEditLocked(true);
          setErrorMsg('Cannot edit - You have already accepted a worker for this job. Salary and details are locked to protect the worker.');
        }
      })
      .catch(() => {});
  }, [editingJob]);

  const handleBack = onBack || onDone || onComplete;

  const handleAddCustomWork = () => {
    const trimmed = customWorkInput.trim();
    if (!trimmed) return;
    if (!DEFAULT_GIG_WORKS.some((w) => w.name.toLowerCase() === trimmed.toLowerCase()) && !customWorks.includes(trimmed)) {
      setCustomWorks([...customWorks, trimmed]);
    }
    setSelectedWork(trimmed); // auto-select newly added work
    setCustomWorkInput('');
    setErrorMsg('');
  };

  // STEP 1: Validate form and show SUMMARY PREVIEW FIRST (Do NOT save yet)
  const handleSubmit = (e) => {
    e.preventDefault();
    if (isEditLocked) {
      setErrorMsg('Cannot edit - You have already accepted a worker for this job. Salary and details are locked to protect the worker.');
      return;
    }

    // Validation: ALL 6 required
    if (!selectedWork) {
      setErrorMsg('1. Work is required. Please select a work type.');
      return;
    }
    if (!noOfWorkers || parseInt(noOfWorkers, 10) < 1) {
      setErrorMsg('2. No of workers is required (minimum 1).');
      return;
    }
    if (!workDate) {
      setErrorMsg('3. Date is required. Please choose a date.');
      return;
    }
    if (!startTime || !endTime) {
      setErrorMsg('4. Timings are required. Please select both Start Time and End Time.');
      return;
    }
    if (!paymentType) {
      setErrorMsg('5. Payment type is required. Choose Per Day or Per Job.');
      return;
    }
    if (!amount || parseFloat(amount) <= 0) {
      setErrorMsg('5. Payment amount is required. Enter a valid amount.');
      return;
    }
    if (!hasValidCoords(locationData)) {
      setErrorMsg('Please select exact location from Maps');
      return;
    }

    // All valid - Show summary preview FIRST (do not save to Firestore yet)
    setErrorMsg('');
    setShowSummary(true);
  };

  // STEP 2: ONLY NOW save to Firestore when user clicks "Confirm & Post"
  const handleConfirmPost = async () => {
    try {
      setLoading(true);
      setErrorMsg('');

      const gigData = {
        id: `gig_${Date.now()}`,
        work: selectedWork,
        noOfWorkers: parseInt(noOfWorkers, 10),
        date: workDate,
        timings: {
          startTime,
          endTime,
        },
        payment: {
          type: paymentType,
          amount: parseFloat(amount),
        },
        paymentType,
        amount: parseFloat(amount),
        location: locationData.address || locationData.fullAddress,
        workplaceAddress: locationData.fullAddress || locationData.address,
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        area: locationData.area || '',
        city: locationData.city || 'Bengaluru',
        pincode: locationData.pincode || '',
        workSchedule,
        isWeekend: autoDetectedWeekend,
        status: 'pending', // REQUIRED: status=pending
        employerId: currentUser?.id || 'usr_employer_demo',
        employerName: currentUser?.fullName || 'Employer',
        createdAt: new Date().toISOString(),
      };

      // 1. Save or Update in Firestore collection "JobPosts"
      const employerUid = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      if (isEditMode) {
        const jid = editingJob.postId || editingJob.id;
        await updateJobPost(jid, {
          title: selectedWork,
          category: selectedWork,
          description: jobDescription.trim() || `Gig: ${selectedWork} - ${paymentType}: ₹${amount}. Timings: ${startTime} to ${endTime}`,
          requiredSkills: requiredSkills.trim(),
          location: locationData.address || locationData.fullAddress,
          workplaceAddress: locationData.fullAddress || locationData.address,
          latitude: locationData.latitude,
          longitude: locationData.longitude,
          area: locationData.area || '',
          city: locationData.city || 'Bengaluru',
          pincode: locationData.pincode || '',
          date: workDate,
          workSchedule,
          isWeekend: autoDetectedWeekend,
          timings: `${startTime} - ${endTime}`,
          duration: `${startTime} to ${endTime}`,
          workingHours: `${startTime} - ${endTime}`,
          payment: parseFloat(amount),
          salary: parseFloat(amount),
          salaryType: paymentType,
          workersRequired: parseInt(noOfWorkers, 10),
          requiredWorkers: parseInt(noOfWorkers, 10)
        });
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('employer_toast', 'Job updated successfully');
        }
        setShowSummary(false);
        if (onDone) onDone();
        else if (onComplete) onComplete();
        return;
      }

      await createJobPost({
        employerId: employerUid,
        employerName: currentUser?.fullName || 'Employer',
        employerPhone: currentUser?.mobileNumber || currentUser?.phone || '',
        type: 'gig',
        title: selectedWork,
        category: selectedWork,
        description: `Gig: ${selectedWork} - ${paymentType}: ₹${amount}. Timings: ${startTime} to ${endTime}`,
        location: locationData.address || locationData.fullAddress,
        workplaceAddress: locationData.fullAddress || locationData.address,
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        area: locationData.area || '',
        city: locationData.city || 'Bengaluru',
        pincode: locationData.pincode || '',
        date: workDate,
        workSchedule,
        isWeekend: autoDetectedWeekend,
        timings: `${startTime} - ${endTime}`,
        duration: `${startTime} to ${endTime}`,
        payment: parseFloat(amount),
        salaryType: paymentType,
        workersRequired: parseInt(noOfWorkers, 10)
      });
      await saveDocumentToFirestore('gigs', gigData.id, { ...gigData, jobType: 'gig', employerId: employerUid });

      // 2. Sync with backend API
      try {
        await api.postJob({
          employerId: currentUser?.id,
          workCategory: selectedWork,
          title: `${selectedWork} (${noOfWorkers} workers)`,
          description: `Gig: ${selectedWork} - ${paymentType}: ₹${amount}. Timings: ${startTime} to ${endTime}`,
          workplaceAddress: locationData.fullAddress || locationData.address,
          latitude: locationData.latitude,
          longitude: locationData.longitude,
          requiredWorkers: parseInt(noOfWorkers, 10),
          wagePerWorker: parseFloat(amount),
          workDate,
          date: workDate,
          workSchedule,
          isWeekend: autoDetectedWeekend,
          startTime,
          endTime,
          paymentType,
          status: 'pending',
          collection: 'gigs',
        });
      } catch (apiErr) {
        console.warn('Backend sync warning:', apiErr?.message || apiErr);
      }

      // 3. Register role if in onboarding flow
      try {
        await registerRole('EMPLOYER', {
          businessName: currentUser?.fullName ? `${currentUser.fullName}'s Gigs` : 'Gig Employer',
          businessType: 'Gig Employer',
          businessLocation: locationData.fullAddress || locationData.address,
          gigDetails: gigData,
          verifiedBusiness: true,
        });
      } catch (roleErr) {
        console.warn('Role registration warning:', roleErr?.message || roleErr);
      }

      setSavedGig(gigData);
      setShowSummary(false);
      setIsSuccess(true);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to post gig');
    } finally {
      setLoading(false);
    }
  };

  // SUCCESS SCREEN
  if (isSuccess && savedGig) {
    return (
      <div className="flex-1 flex flex-col p-6 bg-white justify-between overflow-y-auto animate-fadeIn">
        <div className="text-center pt-6">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 shadow-lg shadow-emerald-100">
            <CheckCircle2 size={36} />
          </div>
          <h2 className="text-2xl font-black text-slate-900">
            Posted Successfully!
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {t('forms.postLiveSuccess') || 'Your post is now live and open for applicants.'}
          </p>

          {/* Details Summary Card */}
          <div className="mt-5 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">1. Work:</span>
              <span className="font-extrabold text-slate-900">{savedGig.work}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">2. No of workers:</span>
              <span className="font-extrabold text-slate-900">{savedGig.noOfWorkers}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">3. Date:</span>
              <span className="font-extrabold text-slate-900">{savedGig.date}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">4. Timings:</span>
              <span className="font-extrabold text-slate-900">
                {formatTimeRange12h(savedGig.timings.startTime, savedGig.timings.endTime)}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">5. Payment:</span>
              <span className="font-extrabold text-blue-700">
                ₹{savedGig.amount} ({savedGig.paymentType})
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">6. Location:</span>
              <span className="font-extrabold text-slate-900 truncate max-w-[180px]">
                {savedGig.location}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-6 space-y-2.5">
          {/* Button 1: View My Posts (primary blue) */}
          <button
            type="button"
            onClick={() => {
              if (onComplete) onComplete();
              else if (onDone) onDone();
            }}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl text-sm shadow-xl shadow-blue-600/20 transition-all active:scale-95"
          >
            {t('forms.viewMyPosts') || 'View My Posts'}
          </button>

          {/* Button 2: Post Another Gig (secondary outline) */}
          <button
            type="button"
            onClick={() => {
              setIsSuccess(false);
              setShowSummary(false);
              setSavedGig(null);
              setSelectedWork('');
              setNoOfWorkers('');
              setWorkDate('');
              setStartTime('');
              setEndTime('');
              setPaymentType('');
              setAmount('');
            }}
            className="w-full py-3.5 bg-white hover:bg-slate-50 text-slate-800 font-extrabold border-2 border-slate-300 rounded-2xl text-xs transition-all shadow-sm active:scale-95"
          >
            {t('forms.postAnotherGig') || 'Post Another Gig'}
          </button>
        </div>
      </div>
    );
  }

  // SUMMARY PREVIEW SCREEN (BEFORE POSTING)
  if (showSummary) {
    return (
      <div className="flex-1 flex flex-col p-5 bg-white justify-between overflow-y-auto animate-fadeIn">
        <div>
          {/* Top Back Button (same as Edit Details) */}
          <button
            type="button"
            onClick={() => setShowSummary(false)}
            className="flex items-center gap-1 text-blue-600 text-sm font-medium mb-3 self-start hover:underline"
          >
            <ArrowLeft size={16} />
            <span>{t('forms.back') || t('backBtn') || 'Back'}</span>
          </button>

          {/* Screen Title */}
          <div className="mb-4">
            <span className="text-[11px] font-extrabold text-blue-800 bg-blue-100 px-3 py-1 rounded-full uppercase tracking-wider">
              Gig Employer
            </span>
            <h2 className="text-2xl font-black text-slate-900 mt-2">
              {t('forms.checkDetails') || 'Check your details before posting'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Please review all details before confirming and posting your gig.
            </p>
          </div>

          {/* Details Summary Card - ALL filled fields in list format */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">1. Work:</span>
              <span className="font-extrabold text-slate-900">{selectedWork}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">2. No of workers:</span>
              <span className="font-extrabold text-slate-900">{noOfWorkers}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">3. Date:</span>
              <span className="font-extrabold text-slate-900">{workDate}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">4. Timings:</span>
              <span className="font-extrabold text-slate-900">
                {formatTimeRange12h(startTime, endTime)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">5. Payment:</span>
              <span className="font-extrabold text-blue-700">
                ₹{amount} ({paymentType})
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500 font-semibold">6. Location:</span>
              <span className="font-extrabold text-slate-900 truncate max-w-[180px]">
                {location}
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} className="text-red-500 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* 2 Buttons: Edit Details & Confirm & Post */}
        <div className="pt-6 space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirmPost}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl text-sm shadow-xl shadow-blue-600/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-slate-200 disabled:text-slate-400"
          >
            {loading ? (
              <RefreshCw size={20} className="animate-spin" />
            ) : (
              <>
                <span>{isEditMode ? 'Update Job' : (t('forms.confirmAndPost') || 'Confirm & Post')}</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => setShowSummary(false)}
            className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs transition-all active:scale-95"
          >
            {t('forms.editDetails') || 'Edit Details'}
          </button>
        </div>
      </div>
    );
  }

  const allWorkItems = [
    ...DEFAULT_GIG_WORKS,
    ...customWorks.map((w) => ({ name: w, emoji: '🛠️' })),
  ];

  return (
    <div className="flex-1 flex flex-col p-5 bg-white overflow-y-auto">
      {/* Top Header / Back Button */}
      {handleBack && (
        <button
          type="button"
          onClick={handleBack}
          className="flex items-center gap-1 text-blue-600 text-sm font-medium mb-3 self-start hover:underline"
        >
          <ArrowLeft size={16} />
          <span>{t('forms.back') || t('backBtn') || 'Back'}</span>
        </button>
      )}

      {/* Screen Title */}
      <div className="mb-5">
        <span className="text-[11px] font-extrabold text-blue-800 bg-blue-100 px-3 py-1 rounded-full uppercase tracking-wider">
          Gig Employer
        </span>
        <h2 className="text-2xl font-black text-slate-900 mt-2">
          {isEditMode ? 'Edit Gig Job' : 'Post a Gig'}
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          {isEditMode ? 'Update job details before accepting any worker' : 'Fill in the 6 details to hire gig workers directly'}
        </p>
      </div>

      {isEditLocked && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
          <Lock size={16} className="shrink-0" />
          <span>Cannot edit - You have already accepted a worker for this job. Salary and details are locked to protect the worker.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5 flex-1 flex flex-col justify-between">
        <div className="space-y-5">
          {/* ================= 1. Work - SINGLE-SELECT ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-2">
              1. Work (Select only 1) *
            </label>
            <div className="space-y-2">
              {allWorkItems.map((item) => {
                const isSelected = selectedWork === item.name;
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => {
                      setSelectedWork(item.name);
                      setErrorMsg('');
                    }}
                    className={`w-full p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between text-left active:scale-[0.99] ${isSelected
                      ? 'border-blue-600 bg-blue-50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Radio Circle */}
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-all ${isSelected ? 'border-blue-600' : 'border-slate-300'
                          }`}
                      >
                        {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />}
                      </div>
                      <span className="text-xs font-bold text-slate-900">{item.name}</span>
                    </div>
                    <span className="text-xl shrink-0">{item.emoji}</span>
                  </button>
                );
              })}
            </div>

            {/* Input: Or type your work */}
            <div className="pt-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customWorkInput}
                  onChange={(e) => setCustomWorkInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomWork();
                    }
                  }}
                  placeholder="Or type your work"
                  className="flex-1 px-3.5 py-2.5 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-800"
                />
                <button
                  type="button"
                  onClick={handleAddCustomWork}
                  disabled={!customWorkInput.trim()}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl transition-all active:scale-95 shrink-0"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* ================= 2. No of workers - number input ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              2. No of workers *
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <Users size={16} />
              </span>
              <input
                type="number"
                min="1"
                max="500"
                value={noOfWorkers}
                onChange={(e) => {
                  setNoOfWorkers(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Enter number of workers required"
                className="w-full pl-10 pr-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              />
            </div>
          </div>

          {/* ================= 3. Work Schedule & Date (Auto-detects Weekend) ================= */}
          <div className="space-y-2.5">
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                3. Work Days / Schedule *
              </label>
              <div className="grid grid-cols-2 gap-2">
                {WORK_SCHEDULE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setWorkSchedule(opt.value);
                      if (opt.value === 'WEEKENDS_ONLY' && !isWeekendDate(workDate)) {
                        const nextWeekends = getNextWeekendDates(1);
                        if (nextWeekends[0]) setWorkDate(nextWeekends[0].date);
                      }
                      setErrorMsg('');
                    }}
                    className={`py-2 px-2.5 rounded-xl border-2 text-[11px] font-black text-left transition-all ${
                      workSchedule === opt.value
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {workSchedule === 'WEEKENDS_ONLY' && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-2.5 space-y-1.5">
                <span className="text-[11px] font-black text-indigo-900 block">
                  Suggested Weekend Dates (Sat / Sun):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {getNextWeekendDates(4).map((w) => (
                    <button
                      key={w.date}
                      type="button"
                      onClick={() => setWorkDate(w.date)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                        workDate === w.date
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                Work Date *
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                  <Calendar size={16} />
                </span>
                <input
                  type="date"
                  min={today}
                  value={workDate}
                  onChange={(e) => {
                    setWorkDate(e.target.value);
                    setErrorMsg('');
                  }}
                  className="w-full pl-10 pr-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                  required
                />
              </div>
              {workDate && (
                <p className={`text-[11px] font-bold mt-1 ${isWeekendDate(workDate) ? 'text-indigo-700' : 'text-slate-600'}`}>
                  Auto-detected: {getDayName(workDate)} ({isWeekendDate(workDate) ? 'Weekend (Sat-Sun)' : 'Weekday (Mon-Fri)'})
                </p>
              )}
            </div>
          </div>

          {/* ================= 4. Timings - Start Time + End Time pickers ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              4. Timings (Start Time + End Time) *
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-1">Start Time</span>
                <TimePicker12h
                  value={startTime}
                  onChange={(val) => {
                    setStartTime(val);
                    setErrorMsg('');
                  }}
                />
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-1">End Time</span>
                <TimePicker12h
                  value={endTime}
                  onChange={(val) => {
                    setEndTime(val);
                    setErrorMsg('');
                  }}
                />
              </div>
            </div>
          </div>

          {/* ================= 5. Payment - radio Per Day OR Per Job + Amount input ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              5. Payment *
            </label>
            {/* Radio: Per Day OR Per Job */}
            <div className="grid grid-cols-2 gap-3 mb-2.5">
              {['Per Day', 'Per Job'].map((type) => {
                const isSelected = paymentType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setPaymentType(type);
                      setErrorMsg('');
                    }}
                    className={`p-3 rounded-xl border-2 transition-all flex items-center gap-2.5 text-left active:scale-[0.98] ${isSelected
                      ? 'border-blue-600 bg-blue-50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-all ${isSelected ? 'border-blue-600' : 'border-slate-300'
                        }`}
                    >
                      {isSelected && <div className="w-2 h-2 rounded-full bg-blue-600" />}
                    </div>
                    <span className="text-xs font-bold text-slate-900">{type}</span>
                  </button>
                );
              })}
            </div>

            {/* Amount input */}
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-500 font-bold text-sm pointer-events-none">
                ₹
              </span>
              <input
                type="number"
                min="50"
                step="50"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setErrorMsg('');
                }}
                placeholder={paymentType ? `Amount in ₹ (${paymentType})` : 'Enter payment amount in ₹'}
                className="w-full pl-8 pr-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              />
            </div>
          </div>

          {/* ================= 6. Exact Job Location (GPS / Map Pin Only) ================= */}
          <ExactLocationPicker
            value={locationData}
            onChange={(loc) => {
              setLocationData(loc);
              setErrorMsg('');
            }}
            label="6. Job Location *"
            helperText="Required: Choose Use My Current Location or Set from Maps."
            mapTitle="Set Exact Job Location"
          />
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
            <AlertCircle size={16} className="text-red-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Submit Button */}
        <div className="pt-4">
          <button
            type="submit"
            disabled={loading || isEditLocked}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl text-sm shadow-xl shadow-blue-600/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            {loading ? (
              <RefreshCw size={20} className="animate-spin" />
            ) : (
              <>
                <span>{isEditMode ? 'Update Job' : 'Post Gig'}</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
