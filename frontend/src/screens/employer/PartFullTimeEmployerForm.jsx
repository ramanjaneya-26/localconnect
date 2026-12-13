import React, { useState } from 'react';
import {
  Building2,
  FileText,
  MapPin,
  GraduationCap,
  Briefcase,
  DollarSign,
  Clock,
  Phone,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import { saveDocumentToFirestore } from '../../firebase';
import { createJobPost } from '../../services/firestoreService';
import { TimePicker12h } from '../../components/TimePicker12h';
import { formatTimeRange12h } from '../../utils/timeFormat';

export function PartFullTimeEmployerForm({ onComplete, onDone, onBack }) {
  const { currentUser, currentGps, registerRole } = useAuth();
  const { t } = useLanguage();

  // 1. Org name - text
  const [orgName, setOrgName] = useState('');

  // 2. Job description - textarea
  const [jobDescription, setJobDescription] = useState('');

  // 3. Location - text, pre-filled
  const defaultLocation =
    currentUser?.currentLocation?.address ||
    currentGps?.address ||
    'Indiranagar 100ft Road, Bengaluru';
  const [location, setLocation] = useState(defaultLocation);

  // 4. Education req - dropdown: Below 10th, 10th Pass, 12th Pass, Diploma, Graduate, Post Graduate
  const [educationReq, setEducationReq] = useState('');

  // 5. Experience req - dropdown: Fresher, 1 Year, 2 Years, 3+ Years, 5+ Years
  const [experienceReq, setExperienceReq] = useState('');

  // 6. Employment type - radio Part time OR Full time
  const [employmentType, setEmploymentType] = useState('');

  // 7. Salary - radio Weekly OR Monthly + Amount input
  const [salaryType, setSalaryType] = useState(''); // 'Weekly' or 'Monthly'
  const [salaryAmount, setSalaryAmount] = useState('');

  // 8. Timings - Start + End
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  // 9. Contact - pre-filled from profile, editable
  const defaultContact =
    currentUser?.mobileNumber ||
    currentUser?.phone ||
    '9845012345';
  const [contact, setContact] = useState(defaultContact);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showSummary, setShowSummary] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [savedJob, setSavedJob] = useState(null);

  const handleBack = onBack || onDone || onComplete;

  // STEP 1: Validate form and show SUMMARY PREVIEW FIRST (Do NOT save yet)
  const handleSubmit = (e) => {
    e.preventDefault();

    // Validation: ALL 9 required
    if (!orgName.trim()) {
      setErrorMsg('1. Org name is required.');
      return;
    }
    if (!jobDescription.trim()) {
      setErrorMsg('2. Job description is required.');
      return;
    }
    if (!location.trim()) {
      setErrorMsg('3. Location is required.');
      return;
    }
    if (!educationReq) {
      setErrorMsg('4. Education requirement is required.');
      return;
    }
    if (!experienceReq) {
      setErrorMsg('5. Experience requirement is required.');
      return;
    }
    if (!employmentType) {
      setErrorMsg('6. Employment type is required (Part time or Full time).');
      return;
    }
    if (!salaryType) {
      setErrorMsg('7. Salary frequency is required (Weekly or Monthly).');
      return;
    }
    if (!salaryAmount || parseFloat(salaryAmount) <= 0) {
      setErrorMsg('7. Salary amount is required.');
      return;
    }
    if (!startTime || !endTime) {
      setErrorMsg('8. Timings are required (Start time and End time).');
      return;
    }
    if (!contact.trim()) {
      setErrorMsg('9. Contact information is required.');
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

      const jobRecord = {
        id: `job_${Date.now()}`,
        orgName: orgName.trim(),
        businessName: orgName.trim(),
        title: `${orgName.trim()} - ${employmentType}`,
        jobDescription: jobDescription.trim(),
        description: jobDescription.trim(),
        location: location.trim(),
        workplaceAddress: location.trim(),
        educationReq,
        educationalRequirements: educationReq,
        experienceReq,
        experienceYears: experienceReq === 'Fresher' ? 0 : parseInt(experienceReq, 10) || 1,
        employmentType,
        salaryType,
        salaryAmount: parseFloat(salaryAmount),
        salary: {
          type: salaryType,
          amount: parseFloat(salaryAmount),
        },
        timings: {
          startTime,
          endTime,
        },
        startTime,
        endTime,
        contact: contact.trim(),
        contactPerson: currentUser?.fullName || orgName.trim(),
        contactNumber: contact.trim(),
        status: 'pending', // REQUIRED: status=pending
        employerId: currentUser?.id || 'usr_employer_demo',
        employerName: currentUser?.fullName || orgName.trim(),
        createdAt: new Date().toISOString(),
      };

      // 1. Save to Firestore collection "JobPosts" (and legacy "jobs")
      const employerUid = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const normalizedType = employmentType === 'Part time' ? 'parttime' : 'fulltime';
      await createJobPost({
        employerId: employerUid,
        employerName: currentUser?.fullName || orgName.trim(),
        employerPhone: contact.trim(),
        type: normalizedType,
        title: `${orgName.trim()} - ${employmentType}`,
        organisationName: orgName.trim(),
        description: jobDescription.trim(),
        location: location.trim(),
        requiredEducation: educationReq,
        requiredExperience: experienceReq,
        requiredSkills: '',
        salary: parseFloat(salaryAmount),
        salaryType,
        workingHours: `${startTime} - ${endTime}`,
        timings: `${startTime} - ${endTime}`,
        workersRequired: 1
      });
      await saveDocumentToFirestore('jobs', jobRecord.id, { ...jobRecord, jobType: 'part_full_time', employerId: employerUid });

      // 2. Sync to backend API
      try {
        await api.postJob({
          employerId: currentUser?.id,
          workCategory: 'Full-time / Part-time',
          title: `${orgName.trim()} - ${employmentType}`,
          description: jobDescription.trim(),
          workplaceAddress: location.trim(),
          latitude: currentGps?.latitude || 12.9784,
          longitude: currentGps?.longitude || 77.6408,
          requiredWorkers: 1,
          wagePerWorker: parseFloat(salaryAmount),
          salaryType,
          employmentType,
          educationReq,
          experienceReq,
          startTime,
          endTime,
          contact: contact.trim(),
          status: 'pending',
          collection: 'jobs',
        });
      } catch (apiErr) {
        console.warn('Backend sync warning:', apiErr?.message || apiErr);
      }

      // 3. Register role for employer if in onboarding
      try {
        await registerRole('EMPLOYER', {
          businessName: orgName.trim(),
          businessType: `${employmentType} Employer`,
          businessLocation: location.trim(),
          businessDescription: jobDescription.trim(),
          contactPerson: currentUser?.fullName || contact.trim(),
          jobDetails: jobRecord,
          verifiedBusiness: true,
        });
      } catch (roleErr) {
        console.warn('Role registration warning:', roleErr?.message || roleErr);
      }

      setSavedJob(jobRecord);
      setShowSummary(false);
      setIsSuccess(true);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to post job');
    } finally {
      setLoading(false);
    }
  };

  // SUCCESS SCREEN
  if (isSuccess && savedJob) {
    return (
      <div className="flex-1 flex flex-col p-6 bg-white justify-between overflow-y-auto animate-fadeIn">
        <div className="text-center pt-6">
          <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3 shadow-lg shadow-blue-100">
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
              <span className="text-slate-500">1. Org name:</span>
              <span className="font-extrabold text-slate-900">{savedJob.orgName}</span>
            </div>
            <div className="py-1 border-b border-slate-200/70">
              <span className="text-slate-500 block mb-0.5">2. Job description:</span>
              <span className="font-semibold text-slate-800 line-clamp-2">{savedJob.jobDescription}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">3. Location:</span>
              <span className="font-extrabold text-slate-900 truncate max-w-[180px]">{savedJob.location}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">4. Education req:</span>
              <span className="font-extrabold text-slate-900">{savedJob.educationReq}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">5. Experience req:</span>
              <span className="font-extrabold text-slate-900">{savedJob.experienceReq}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">6. Employment type:</span>
              <span className="font-extrabold text-blue-700">{savedJob.employmentType}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">7. Salary:</span>
              <span className="font-extrabold text-emerald-700">₹{savedJob.salaryAmount} ({savedJob.salaryType})</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-500">8. Timings:</span>
              <span className="font-extrabold text-slate-900">{formatTimeRange12h(savedJob.timings.startTime, savedJob.timings.endTime)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">9. Contact:</span>
              <span className="font-extrabold text-slate-900">{savedJob.contact}</span>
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

          {/* Button 2: Post Another Job (secondary outline) */}
          <button
            type="button"
            onClick={() => {
              setIsSuccess(false);
              setShowSummary(false);
              setSavedJob(null);
              setOrgName('');
              setJobDescription('');
              setEducationReq('');
              setExperienceReq('');
              setEmploymentType('');
              setSalaryType('');
              setSalaryAmount('');
              setStartTime('');
              setEndTime('');
            }}
            className="w-full py-3.5 bg-white hover:bg-slate-50 text-slate-800 font-extrabold border-2 border-slate-300 rounded-2xl text-xs transition-all shadow-sm active:scale-95"
          >
            {t('forms.postAnotherJob') || 'Post Another Job'}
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
              Part / Full Time Employer
            </span>
            <h2 className="text-2xl font-black text-slate-900 mt-2">
              {t('forms.checkDetails') || 'Check your details before posting'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Please review all details before confirming and posting your job.
            </p>
          </div>

          {/* Details Summary Card - ALL filled fields in list format */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">1. Org name:</span>
              <span className="font-extrabold text-slate-900">{orgName}</span>
            </div>
            <div className="py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold block mb-0.5">2. Job description:</span>
              <span className="font-semibold text-slate-800 line-clamp-2">{jobDescription}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">3. Location:</span>
              <span className="font-extrabold text-slate-900 truncate max-w-[180px]">{location}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">4. Education req:</span>
              <span className="font-extrabold text-slate-900">{educationReq}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">5. Experience req:</span>
              <span className="font-extrabold text-slate-900">{experienceReq}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">6. Employment type:</span>
              <span className="font-extrabold text-blue-700">{employmentType}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">7. Salary:</span>
              <span className="font-extrabold text-emerald-700">₹{salaryAmount} ({salaryType})</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200/70">
              <span className="text-slate-500 font-semibold">8. Timings:</span>
              <span className="font-extrabold text-slate-900">{formatTimeRange12h(startTime, endTime)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500 font-semibold">9. Contact:</span>
              <span className="font-extrabold text-slate-900">{contact}</span>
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
                <span>{t('forms.confirmAndPost') || 'Confirm & Post'}</span>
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
          Part / Full Time Employer
        </span>
        <h2 className="text-2xl font-black text-slate-900 mt-2">
          Post Part / Full Time Job
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Fill in the 9 fields to recruit part-time or full-time employees
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 flex-1 flex flex-col justify-between">
        <div className="space-y-4">
          {/* ================= 1. Org name - text ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              1. Org name *
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <Building2 size={16} />
              </span>
              <input
                type="text"
                value={orgName}
                onChange={(e) => {
                  setOrgName(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Enter organization or business name"
                className="w-full pl-10 pr-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              />
            </div>
          </div>

          {/* ================= 2. Job description - textarea ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              2. Job description *
            </label>
            <div className="relative">
              <textarea
                rows={3}
                value={jobDescription}
                onChange={(e) => {
                  setJobDescription(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Describe responsibilities, working conditions, and job tasks"
                className="w-full px-3.5 py-2.5 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              />
            </div>
          </div>

          {/* ================= 3. Location - text, pre-filled ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              3. Location *
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <MapPin size={16} />
              </span>
              <input
                type="text"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Job location / address"
                className="w-full pl-10 pr-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              />
            </div>
          </div>

          {/* ================= 4. Education req - dropdown ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              4. Education req *
            </label>
            <div className="relative">
              <select
                value={educationReq}
                onChange={(e) => {
                  setEducationReq(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              >
                <option value="">Select Education req</option>
                <option value="Below 10th">Below 10th</option>
                <option value="10th Pass">10th Pass</option>
                <option value="12th Pass">12th Pass</option>
                <option value="Diploma">Diploma</option>
                <option value="Graduate">Graduate</option>
                <option value="Post Graduate">Post Graduate</option>
              </select>
            </div>
          </div>

          {/* ================= 5. Experience req - dropdown ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              5. Experience req *
            </label>
            <div className="relative">
              <select
                value={experienceReq}
                onChange={(e) => {
                  setExperienceReq(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              >
                <option value="">Select Experience req</option>
                <option value="Fresher">Fresher</option>
                <option value="1 Year">1 Year</option>
                <option value="2 Years">2 Years</option>
                <option value="3+ Years">3+ Years</option>
                <option value="5+ Years">5+ Years</option>
              </select>
            </div>
          </div>

          {/* ================= 6. Employment type - radio Part time OR Full time ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              6. Employment type *
            </label>
            <div className="grid grid-cols-2 gap-3">
              {['Part time', 'Full time'].map((type) => {
                const isSelected = employmentType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setEmploymentType(type);
                      setErrorMsg('');
                    }}
                    className={`p-3.5 rounded-2xl border-2 transition-all flex items-center gap-3 text-left active:scale-[0.98] ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    {/* Radio Circle */}
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-all ${
                        isSelected ? 'border-blue-600' : 'border-slate-300'
                      }`}
                    >
                      {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />}
                    </div>
                    <span className="text-xs font-extrabold text-slate-900">{type}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ================= 7. Salary - radio Weekly OR Monthly + Amount input ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              7. Salary *
            </label>
            {/* Radio: Weekly OR Monthly */}
            <div className="grid grid-cols-2 gap-3 mb-2.5">
              {['Weekly', 'Monthly'].map((type) => {
                const isSelected = salaryType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setSalaryType(type);
                      setErrorMsg('');
                    }}
                    className={`p-3 rounded-xl border-2 transition-all flex items-center gap-2.5 text-left active:scale-[0.98] ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-all ${
                        isSelected ? 'border-blue-600' : 'border-slate-300'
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
                min="500"
                step="500"
                value={salaryAmount}
                onChange={(e) => {
                  setSalaryAmount(e.target.value);
                  setErrorMsg('');
                }}
                placeholder={salaryType ? `Salary amount in ₹ (${salaryType})` : 'Enter salary amount in ₹'}
                className="w-full pl-8 pr-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              />
            </div>
          </div>

          {/* ================= 8. Timings - Start + End ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              8. Timings (Start + End) *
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

          {/* ================= 9. Contact - pre-filled from profile, editable ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              9. Contact *
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
                <Phone size={16} />
              </span>
              <input
                type="text"
                value={contact}
                onChange={(e) => {
                  setContact(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Contact number / phone"
                className="w-full pl-10 pr-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-blue-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
                required
              />
            </div>
          </div>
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
            disabled={loading}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-2xl text-sm shadow-xl shadow-blue-600/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            {loading ? (
              <RefreshCw size={20} className="animate-spin" />
            ) : (
              <>
                <span>Post Job</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
