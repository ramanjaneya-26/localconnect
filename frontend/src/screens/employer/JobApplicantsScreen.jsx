import React, { useState, useEffect, useMemo } from 'react';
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
  ShieldCheck
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { NewUserBadge } from '../../components/NewUserBadge';
import {
  subscribeJobApplicationsForPost,
  updateApplicationStatus,
  rateWorkerByEmployer
} from '../../services/firestoreService';

function computeReliabilityPct(stats) {
  const completed = Number(stats?.totalCompleted || 0);
  const cancelled = Number(stats?.totalCancelled || 0);
  const noShow = Number(stats?.totalNoShow || 0);
  const denom = completed + cancelled + noShow;
  if (denom === 0) return 100;
  return Math.round((completed / denom) * 100);
}

export function JobApplicantsScreen({ jobId, onBack, onApplicantConfirmed }) {
  const { currentUser } = useAuth();
  const [job, setJob] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedApplicantId, setSelectedApplicantId] = useState(null);
  const [sortBy, setSortBy] = useState('reliability'); // 'reliability' | 'rating' | 'completed' | 'lowest_noshow'
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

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
      setApplicants(list);
      setLoading(false);
    });

    return () => {
      unsubJob();
      unsubApps();
    };
  }, [jobId]);

  const handleStatusChange = async (application, newStatus) => {
    try {
      setUpdatingId(application.applicationId || application.id);
      setErrorMsg('');
      setSuccessMsg('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      await updateApplicationStatus({ application, newStatus, employerId });
      setSuccessMsg(`Application marked as ${newStatus}.`);
      if (newStatus === 'Accepted' && onApplicantConfirmed) {
        onApplicantConfirmed();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to update application status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRateWorker = async (application) => {
    try {
      setSubmittingRating(true);
      setErrorMsg('');
      const employerId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
      const employerName = currentUser?.fullName || currentUser?.name || 'Employer';
      await rateWorkerByEmployer({
        application,
        employerId,
        employerName,
        rating: ratingValue,
        comment: ratingComment.trim()
      });
      setRatingComment('');
      setSuccessMsg(`Rated worker ${ratingValue} ★ successfully!`);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to submit rating');
    } finally {
      setSubmittingRating(false);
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
  const acceptedWorkers = applicants.filter((a) => a.status === 'Accepted').length;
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

            return (
              <div
                key={appId}
                className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3"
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

                  {app.status !== 'Withdrawn' && (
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
                        disabled={isUpdating || app.status === 'Accepted'}
                        onClick={() => handleStatusChange(app, 'Accepted')}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1 ${
                          app.status === 'Accepted'
                            ? 'bg-emerald-200 text-emerald-900 cursor-default'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                        }`}
                      >
                        <CheckCircle2 size={14} /> Accept
                      </button>

                      <button
                        type="button"
                        disabled={isUpdating || app.status === 'Rejected'}
                        onClick={() => handleStatusChange(app, 'Rejected')}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1 ${
                          app.status === 'Rejected'
                            ? 'bg-red-200 text-red-900 cursor-default'
                            : 'bg-red-600 hover:bg-red-700 text-white shadow-sm'
                        }`}
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Worker Profile Modal (users + WorkerProfiles + workerStats) */}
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
                    <p><span className="font-bold">Availability:</span> {wp.availability || 'Immediate'}</p>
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

                      {selectedApplicant.status === 'Accepted' && (
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(selectedApplicant, 'Completed')}
                            className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-[11px]"
                          >
                            Mark Completed
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(selectedApplicant, 'No Show')}
                            className="py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-black text-[11px]"
                          >
                            Mark No-Show
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(selectedApplicant, 'Cancelled')}
                            className="py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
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
    </div>
  );
}
