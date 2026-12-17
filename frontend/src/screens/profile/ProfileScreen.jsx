import React, { useState, useEffect } from 'react';
import { User, ShieldCheck, Star, MapPin, Globe, PlusCircle, Check, LogOut, ArrowRightLeft, Briefcase, Award, Wallet, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { api, upsertLocalDemoUser } from '../../services/api';
import { getWorkerProfile, getEmployerProfile, getWorkerStats, subscribeWorkerApplications, getReviewsForUser, saveWorkerProfile } from '../../services/firestoreService';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { SmartAddRoleModal } from '../../components/SmartAddRoleModal';
import { NewUserBadge } from '../../components/NewUserBadge';
import { ExactLocationPicker } from '../../components/ExactLocationPicker';
import { ClickableMapLocation } from '../../components/ClickableMapLocation';
import { AVAILABILITY_OPTIONS, normalizeAvailability, formatAvailabilityLabel } from '../../utils/availabilityUtils';

export function ProfileScreen({ onBack, onAddRole, onOpenLanguageModal, onOpenDemoSwitcher }) {
  const { currentUser, activeRole, switchRole, registerRole, currentGps, setManualGpsLocation, roleProfiles, logout } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';
  const [reviews, setReviews] = useState([]);
  const [workerProfile, setWorkerProfile] = useState(null);
  const [employerProfile, setEmployerProfile] = useState(null);
  const [workerStats, setWorkerStats] = useState(null);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [addRoleTarget, setAddRoleTarget] = useState(null);
  const [hasWhatsApp, setHasWhatsApp] = useState(
    currentUser?.hasWhatsApp !== undefined ? Boolean(currentUser.hasWhatsApp) : true
  );
  const [savingWhatsApp, setSavingWhatsApp] = useState(false);
  const [editingLocation, setEditingLocation] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);
  const [locationSavedMsg, setLocationSavedMsg] = useState('');

  const userId = currentUser?.uid || currentUser?.firebaseUid || currentUser?.id;
  const avatarPhoto = currentUser?.profilePhoto || currentUser?.photoUrl || workerProfile?.profilePhoto || '';
  const displayName = currentUser?.fullName || currentUser?.name || 'User';
  const avatarInitial = displayName.trim().charAt(0).toUpperCase();
  const unifiedCompletedCount = Math.max(
    0,
    Number(currentUser?.completedCount || 0),
    Number(workerStats?.totalCompleted || 0)
  );

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarPhoto]);

  useEffect(() => {
    if (!userId) return;
    loadReviews();
    getWorkerProfile(userId).then((wp) => {
      setWorkerProfile(wp);
      if (wp && typeof wp.hasWhatsApp === 'boolean') {
        setHasWhatsApp(wp.hasWhatsApp);
      }
    }).catch(() => { });
    getEmployerProfile(userId).then((ep) => setEmployerProfile(ep)).catch(() => { });
    getWorkerStats(userId).then((st) => setWorkerStats(st)).catch(() => { });
    const unsub = subscribeWorkerApplications(userId, (apps) => {
      const earned = (apps || [])
        .filter((a) => a.status === 'Completed')
        .reduce((sum, a) => sum + Number(a.salary || a.dailyWage || 0), 0);
      setTotalEarnings(earned);
    });
    const handleSaveProfileLocation = async (loc) => {
    setManualGpsLocation(loc);
    setLocationSavedMsg('');
    if (!userId) return;
    try {
      setSavingLocation(true);
      upsertLocalDemoUser({
        ...currentUser,
        currentLocation: loc
      });
      await Promise.all([
        setDoc(doc(db, 'users', String(userId)), { currentLocation: loc, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {}),
        workerProfile
          ? saveWorkerProfile(userId, {
              ...workerProfile,
              preferredLocation: loc.fullAddress || loc.address,
              location: loc.address,
              latitude: loc.latitude,
              longitude: loc.longitude,
              locationDetails: loc
            }).catch(() => {})
          : Promise.resolve()
      ]);
      setEditingLocation(false);
      setLocationSavedMsg('Exact location updated!');
      setTimeout(() => setLocationSavedMsg(''), 3000);
    } finally {
      setSavingLocation(false);
    }
  };

  return () => unsub();
  }, [userId]);

  const loadReviews = async () => {
    try {
      const firestoreRevs = await getReviewsForUser(userId).catch(() => []);
      if (Array.isArray(firestoreRevs) && firestoreRevs.length > 0) {
        setReviews(firestoreRevs);
        return;
      }
      const res = await api.getUserReviews(userId || currentUser?.id);
      setReviews(res.reviews || []);
    } catch (e) {
      console.warn(e.message);
    }
  };

  const handleToggleWhatsApp = async (nextVal) => {
    setHasWhatsApp(nextVal);
    if (!userId) return;
    try {
      setSavingWhatsApp(true);
      await Promise.all([
        setDoc(doc(db, 'users', String(userId)), { hasWhatsApp: nextVal, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {}),
        saveWorkerProfile(userId, { ...(workerProfile || {}), hasWhatsApp: nextVal }).catch(() => {})
      ]);
      setWorkerProfile((prev) => (prev ? { ...prev, hasWhatsApp: nextVal } : prev));
    } finally {
      setSavingWhatsApp(false);
    }
  };

  const allAvailableRoles = ['WORKER', 'EMPLOYER', 'CUSTOMER', 'SERVICE_PROVIDER'];

  const handleSaveProfileLocation = async (loc) => {
    setManualGpsLocation(loc);
    setLocationSavedMsg('');
    if (!userId) return;
    try {
      setSavingLocation(true);
      upsertLocalDemoUser({
        ...currentUser,
        currentLocation: loc
      });
      await Promise.all([
        setDoc(doc(db, 'users', String(userId)), { currentLocation: loc, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {}),
        workerProfile
          ? saveWorkerProfile(userId, {
              ...workerProfile,
              preferredLocation: loc.fullAddress || loc.address,
              location: loc.address,
              latitude: loc.latitude,
              longitude: loc.longitude,
              locationDetails: loc
            }).catch(() => {})
          : Promise.resolve()
      ]);
      setEditingLocation(false);
      setLocationSavedMsg('Exact location updated!');
      setTimeout(() => setLocationSavedMsg(''), 3000);
    } finally {
      setSavingLocation(false);
    }
  };

  return (
    <div className="p-4 space-y-4 overflow-y-auto">
      {onBack && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-900 rounded-xl text-xs font-black shadow-xs"
          >
            <ArrowLeft size={15} /> Back
          </button>
        </div>
      )}
      {/* Profile Card */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col items-center text-center relative">
        {avatarPhoto && !avatarLoadError ? (
          <img
            src={avatarPhoto}
            alt={displayName}
            onError={() => setAvatarLoadError(true)}
            className="w-24 h-24 rounded-full object-cover border-4 border-green-500 shadow-md"
          />
        ) : (
          <div className="w-24 h-24 rounded-full bg-slate-200 text-slate-700 font-black text-3xl flex items-center justify-center border-4 border-green-500 shadow-md">
            {avatarInitial}
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 flex-wrap mt-3">
          <h3 className="font-black text-lg text-slate-900">
            {displayName}
          </h3>
          <NewUserBadge completedCount={unifiedCompletedCount} />
        </div>

        <span className="text-xs text-slate-500 font-medium">
          +91 {currentUser?.mobileNumber || currentUser?.phone || 'N/A'}
        </span>

        <div className="mt-1 flex flex-col items-center gap-1">
          <ClickableMapLocation
            location={currentUser?.currentLocation?.fullAddress || currentUser?.currentLocation?.address || workerProfile?.preferredLocation || 'Bengaluru'}
            latitude={currentUser?.currentLocation?.latitude ?? workerProfile?.latitude}
            longitude={currentUser?.currentLocation?.longitude ?? workerProfile?.longitude}
            className="text-xs font-semibold justify-center"
          />
          <button
            type="button"
            onClick={() => setEditingLocation((v) => !v)}
            className="text-[11px] font-black text-blue-600 hover:text-blue-800 underline"
          >
            {editingLocation ? 'Cancel Edit Location' : 'Edit Location (GPS / Maps)'}
          </button>
          {locationSavedMsg && (
            <span className="text-[11px] font-bold text-emerald-700">{locationSavedMsg}</span>
          )}
        </div>

        {editingLocation && (
          <div className="w-full mt-3 pt-3 border-t border-slate-200 text-left">
            <ExactLocationPicker
              value={currentUser?.currentLocation || currentGps}
              onChange={handleSaveProfileLocation}
              label="Update Your Location"
              helperText="Pick exact location using GPS or Maps."
              mapTitle="Update Profile Location"
            />
            {savingLocation && (
              <p className="text-[11px] font-bold text-blue-600 mt-1">Saving location...</p>
            )}
          </div>
        )}

        <span className="text-[11px] text-slate-500 mt-1 font-medium">
          Gender: <strong className="text-slate-700">{currentUser?.gender || 'Not specified'}</strong>
        </span>

        {/* Current Active Role Badge */}
        <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 bg-green-50 text-green-800 rounded-full text-xs font-black border border-green-200">
          <ShieldCheck size={14} className="text-green-600" />
          <span>
            {isKn ? 'ಸಕ್ರಿಯ ಪಾತ್ರ:' : 'Active Role:'}{' '}
            {activeRole || currentUser?.roles?.[0] || 'WORKER'}
          </span>
        </div>
      </div>

      {/* Education, Experience, Skills */}
      {workerProfile && (
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-black text-slate-800">
            <Briefcase size={14} className="text-blue-600" />
            <span>Profile Details</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 text-slate-700">
            <p><span className="font-bold text-slate-900">Education:</span> {workerProfile.education || 'Not specified'}</p>
            <p><span className="font-bold text-slate-900">Experience:</span> {workerProfile.experience || 'Not specified'}</p>
            <p>
              <span className="font-bold text-slate-900">Skills:</span>{' '}
              {Array.isArray(workerProfile.skills) && workerProfile.skills.length > 0
                ? workerProfile.skills.join(', ')
                : workerProfile.skills || 'Not specified'}
            </p>
            <div className="pt-1 flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">Availability:</span>
              <select
                value={normalizeAvailability(workerProfile.availability)}
                onChange={async (e) => {
                  const nextAvail = normalizeAvailability(e.target.value);
                  setWorkerProfile((prev) => ({ ...prev, availability: nextAvail }));
                  await saveWorkerProfile(userId, { ...workerProfile, availability: nextAvail }).catch(() => {});
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 outline-none"
                aria-label="Worker Availability"
              >
                {AVAILABILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp OTP Delivery Preference */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-black text-slate-900">
            Is WhatsApp on this same number? / WhatsApp ಇದೆಯೇ?
          </span>
          {savingWhatsApp && <span className="text-[10px] text-slate-400">Saving...</span>}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleToggleWhatsApp(true)}
            className={`py-2 px-3 rounded-xl border-2 font-black transition-all ${
              hasWhatsApp
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            Yes (ಹೌದು)
          </button>
          <button
            type="button"
            onClick={() => handleToggleWhatsApp(false)}
            className={`py-2 px-3 rounded-xl border-2 font-black transition-all ${
              !hasWhatsApp
                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            No (ಇಲ್ಲ)
          </button>
        </div>
        <p className="text-[11px] font-bold text-slate-600">
          {hasWhatsApp
            ? 'If Yes, you will get: WhatsApp + Call'
            : 'If No, you will get: SMS + Call'}
        </p>
      </div>

      {/* Employer Profile Details */}
      {employerProfile && (
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-black text-slate-800">
            <Briefcase size={14} className="text-indigo-600" />
            <span>Employer Profile</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 text-slate-700">
            <p><span className="font-bold text-slate-900">Business / Name:</span> {employerProfile.companyName || employerProfile.organisationName || displayName}</p>
            {Array.isArray(employerProfile.hiringWorkTypes) && employerProfile.hiringWorkTypes.length > 0 && (
              <p><span className="font-bold text-slate-900">Hiring For:</span> {employerProfile.hiringWorkTypes.join(', ')}</p>
            )}
            {employerProfile.typicalWorkersNeeded && (
              <p><span className="font-bold text-slate-900">Typical Workers Needed:</span> {employerProfile.typicalWorkersNeeded}</p>
            )}
            <p><span className="font-bold text-slate-900">Hiring Location:</span> {employerProfile.hiringLocation || employerProfile.location || 'Not specified'}</p>
          </div>
        </div>
      )}

      {/* Reliability Stats & Total Earnings */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
            <Award size={14} className="text-emerald-600" />
            Reliability Stats & Earnings
          </span>
          <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
            <Wallet size={12} /> ₹{totalEarnings}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
            <span className="text-[10px] text-slate-500 block">Jobs Applied / Shown</span>
            <span className="font-black text-sm text-slate-900">{workerStats?.totalApplied || 0}</span>
          </div>
          <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-200">
            <span className="text-[10px] text-blue-700 font-bold block">Accepted</span>
            <span className="font-black text-sm text-blue-800">{workerStats?.totalAccepted || 0}</span>
          </div>
          <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200">
            <span className="text-[10px] text-emerald-700 font-bold block">Completed</span>
            <span className="font-black text-sm text-emerald-800">{unifiedCompletedCount}</span>
          </div>
          <div className="p-2.5 bg-red-50 rounded-xl border border-red-200">
            <span className="text-[10px] text-red-700 font-bold block">Cancellations</span>
            <span className="font-black text-sm text-red-700">{workerStats?.totalCancelled || 0}</span>
          </div>
        </div>
      </div>

      {/* Role Switching & Adding Additional Roles (Section 3 Requirement) */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
            <ArrowRightLeft size={14} className="text-green-600" />
            {isKn ? 'ಪಾತ್ರಗಳ ನಿರ್ವಹಣೆ (Roles on this Account)' : 'Roles on this Account'}
          </span>
          <span className="text-[10px] text-slate-500 font-bold">{isKn ? 'ಒಂದೇ ಖಾತೆ' : 'Single Account'}</span>
        </div>

        <p className="text-[11px] text-slate-500">
          {isKn
            ? 'ನೀವು ಒಂದೇ ಖಾತೆಯಲ್ಲಿ 2ನೇ ಪಾತ್ರವನ್ನು ಸೇರಿಸಬಹುದು ಅಥವಾ ಬದಲಾಯಿಸಬಹುದು:'
            : 'Switch roles or add an additional role on this account:'}
        </p>

        <div className="grid grid-cols-2 gap-2">
          {allAvailableRoles.map((role) => {
            const isUnlocked = currentUser?.roles?.includes(role);
            const isActive = activeRole === role;

            const handleSaveProfileLocation = async (loc) => {
    setManualGpsLocation(loc);
    setLocationSavedMsg('');
    if (!userId) return;
    try {
      setSavingLocation(true);
      upsertLocalDemoUser({
        ...currentUser,
        currentLocation: loc
      });
      await Promise.all([
        setDoc(doc(db, 'users', String(userId)), { currentLocation: loc, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {}),
        workerProfile
          ? saveWorkerProfile(userId, {
              ...workerProfile,
              preferredLocation: loc.fullAddress || loc.address,
              location: loc.address,
              latitude: loc.latitude,
              longitude: loc.longitude,
              locationDetails: loc
            }).catch(() => {})
          : Promise.resolve()
      ]);
      setEditingLocation(false);
      setLocationSavedMsg('Exact location updated!');
      setTimeout(() => setLocationSavedMsg(''), 3000);
    } finally {
      setSavingLocation(false);
    }
  };

  return (
              <button
                key={role}
                onClick={() => {
                  if (isUnlocked) {
                    switchRole(role);
                  } else {
                    setAddRoleTarget(role);
                  }
                }}
                className={`p-2.5 rounded-xl border text-left text-xs font-bold transition-all flex items-center justify-between ${isActive
                  ? 'border-green-600 bg-green-50 text-green-900 ring-2 ring-green-600/20'
                  : isUnlocked
                    ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    : 'border-dashed border-slate-300 text-slate-400 hover:border-slate-400'
                  }`}
              >
                <div>
                  <span className="block truncate text-[11px]">{role}</span>
                  <span className="text-[9px] font-normal text-slate-500">
                    {isActive ? (isKn ? 'ಸಕ್ರಿಯ' : 'Active') : isUnlocked ? (isKn ? 'ನೋಂದಾಯಿತ' : 'Registered') : (isKn ? '+ ಸೇರಿಸಿ' : '+ Add')}
                  </span>
                </div>
                {isActive && <Check size={16} className="text-green-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ratings and Reviews (Section 9 Compliance) */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
            <Star size={14} className="text-amber-500 fill-amber-500" />
            {isKn ? 'ದೃಢಪಟ್ಟ ಗ್ರಾಹಕರ ವಿಮರ್ಶೆಗಳು (Reviews)' : 'Verified Reviews'}
          </span>
          <span className="text-xs font-black text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
            {reviews.length} {isKn ? 'ವಿಮರ್ಶೆಗಳು' : 'Reviews'}
          </span>
        </div>

        {reviews.length === 0 ? (
          <div className="text-center py-4 text-xs text-slate-400">
            {isKn ? 'ಇನ್ನೂ ಯಾವುದೇ ವಿಮರ್ಶೆಗಳಿಲ್ಲ.' : 'No reviews yet.'}
          </div>
        ) : (
          <div className="space-y-2">
            {reviews.map((rev) => (
              <div key={rev.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-800">{rev.authorName || rev.fromUserName || 'Customer'}</span>
                  <div className="flex text-amber-500">
                    {'★'.repeat(Math.min(5, Math.max(1, Number(rev.rating || 5))))}
                  </div>
                </div>
                {(rev.reviewText || rev.comment) && (
                  <p className="text-[11px] text-slate-600 italic">"{rev.reviewText || rev.comment}"</p>
                )}
                <span className="text-[9px] text-slate-400 block mt-1">
                  {new Date(rev.createdAtIso || rev.createdAt || Date.now()).toLocaleDateString()} (Transaction Verified ✓)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Settings / Actions */}
      <div className="bg-white rounded-2xl p-3 border border-slate-200 shadow-sm space-y-1">
        <button
          onClick={onOpenLanguageModal}
          className="w-full p-2.5 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-700 flex items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <Globe size={16} className="text-green-600" />
            {isKn ? 'ಅಪ್ಲಿಕೇಶನ್ ಭಾಷೆ (Language)' : 'App Language'}
          </span>
          <span className="text-xs text-slate-400">{currentLang.toUpperCase()} &gt;</span>
        </button>

        <button
          onClick={onOpenDemoSwitcher}
          className="w-full p-2.5 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-700 flex items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <ArrowRightLeft size={16} className="text-blue-600" />
            {isKn ? 'ಡೆಮೊ ಖಾತೆ ಬದಲಾಯಿಸಿ (Switch Demo Persona)' : 'Switch Demo Persona'}
          </span>
          <span className="text-xs text-slate-400">&gt;</span>
        </button>

        <button
          onClick={logout}
          className="w-full p-2.5 hover:bg-red-50 rounded-xl text-xs font-bold text-red-600 flex items-center gap-2"
        >
          <LogOut size={16} /> {isKn ? 'ಲಾಗ್‌ಔಟ್ (Logout)' : 'Logout'}
        </button>
      </div>
      {/* Smart Role Switch Modal (Ask ONLY missing role-specific fields) */}
      <SmartAddRoleModal
        isOpen={Boolean(addRoleTarget)}
        targetRole={addRoleTarget}
        currentUser={currentUser}
        currentGps={currentGps}
        onClose={() => setAddRoleTarget(null)}
        onSaveRole={async (role, details) => {
          await registerRole(role, details);
          if (role === 'EMPLOYER') {
            setEmployerProfile(details);
          } else if (role === 'WORKER') {
            setWorkerProfile(details);
          }
        }}
      />
    </div>
  );
}

