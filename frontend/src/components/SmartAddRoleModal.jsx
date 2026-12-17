import React, { useState } from 'react';
import { X, Briefcase, Users, MapPin, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { AVAILABILITY_OPTIONS, normalizeAvailability } from '../utils/availabilityUtils';

const EMPLOYER_WORK_TYPES = [
  'Event Workers',
  'Catering',
  'Construction',
  'Cleaning',
  'Delivery',
  'Security',
  'Warehouse / Loading',
  'Hospital Helpers',
  'Retail / Office'
];

const WORKER_SKILL_OPTIONS = [
  'Event Helpers',
  'Catering',
  'Construction',
  'Cleaning',
  'Delivery',
  'Loading / Unloading',
  'Painter',
  'Plumber',
  'Electrician',
  'Security',
  'Warehouse',
  'Driver'
];

const EDUCATION_OPTIONS = [
  'No formal education',
  'Below 10th',
  '10th Pass',
  '12th Pass',
  'ITI / Diploma',
  'Graduate'
];

const EXPERIENCE_OPTIONS = [
  'Fresher',
  'Less than 1 Year',
  '1-2 Years',
  '3-5 Years',
  '5+ Years'
];

const PROVIDER_SERVICE_OPTIONS = [
  'Electrical Work',
  'Plumbing',
  'House cleaning',
  'Painter',
  'Carpenter',
  'Appliance Repair',
  'AC Repair'
];

export function SmartAddRoleModal({
  isOpen,
  targetRole,
  currentUser,
  currentGps,
  onClose,
  onSaveRole
}) {
  const defaultLocation =
    currentUser?.currentLocation?.address || currentGps?.address || 'Bengaluru, Karnataka';
  const displayName = currentUser?.fullName || currentUser?.name || 'User';
  const avatarPhoto = currentUser?.profilePhoto || currentUser?.photoUrl || '';

  // Employer-only fields
  const [companyName, setCompanyName] = useState('');
  const [hiringWorkTypes, setHiringWorkTypes] = useState([]);
  const [customHireType, setCustomHireType] = useState('');
  const [typicalWorkersNeeded, setTypicalWorkersNeeded] = useState('5');
  const [hiringLocation, setHiringLocation] = useState(defaultLocation);
  const [businessAddress, setBusinessAddress] = useState('');
  const [gstProof, setGstProof] = useState('');

  // Worker-only fields
  const [education, setEducation] = useState('');
  const [experience, setExperience] = useState('');
  const [skills, setSkills] = useState([]);
  const [customSkill, setCustomSkill] = useState('');
  const [preferredJobType, setPreferredJobType] = useState('gig');
  const [expectedSalary, setExpectedSalary] = useState('');
  const [availability, setAvailability] = useState('IMMEDIATE');

  // Service Provider-only fields
  const [serviceType, setServiceType] = useState('Electrical Work');
  const [providerExperience, setProviderExperience] = useState('1-2 Years');
  const [serviceLocation, setServiceLocation] = useState(defaultLocation);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !targetRole) return null;

  const toggleItem = (list, setList, item) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const handleAddCustomHireType = () => {
    const trimmed = customHireType.trim();
    if (!trimmed) return;
    if (!hiringWorkTypes.includes(trimmed)) {
      setHiringWorkTypes([...hiringWorkTypes, trimmed]);
    }
    setCustomHireType('');
  };

  const handleAddCustomSkill = () => {
    const trimmed = customSkill.trim();
    if (!trimmed) return;
    if (!skills.includes(trimmed)) {
      setSkills([...skills, trimmed]);
    }
    setCustomSkill('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    try {
      setSaving(true);
      if (targetRole === 'EMPLOYER') {
        if (hiringWorkTypes.length === 0) {
          setErrorMsg('Please select at least one type of work you hire for.');
          setSaving(false);
          return;
        }
        const workersCount = Math.max(1, parseInt(typicalWorkersNeeded || '1', 10) || 1);
        const resolvedLocation = hiringLocation.trim() || defaultLocation;
        const resolvedCompany = companyName.trim() || displayName;

        await onSaveRole('EMPLOYER', {
          organisationName: resolvedCompany,
          companyName: resolvedCompany,
          hiringWorkTypes,
          typicalWorkersNeeded: workersCount,
          hiringLocation: resolvedLocation,
          location: resolvedLocation,
          businessAddress: businessAddress.trim(),
          gstProof: gstProof.trim()
        });
      } else if (targetRole === 'WORKER') {
        if (skills.length === 0) {
          setErrorMsg('Please select at least one skill.');
          setSaving(false);
          return;
        }
        await onSaveRole('WORKER', {
          education: education || 'Not specified',
          experience: experience || 'Fresher',
          skills,
          preferred_skills: skills,
          preferredJobType,
          preferred_work_type: preferredJobType,
          workerType: preferredJobType === 'gig' ? 'gig' : 'part_full_time',
          expectedSalary: expectedSalary.trim(),
          availability: normalizeAvailability(availability),
          preferredLocation: defaultLocation
        });
      } else if (targetRole === 'SERVICE_PROVIDER') {
        await onSaveRole('SERVICE_PROVIDER', {
          serviceType,
          category: serviceType,
          services: [serviceType],
          experience: providerExperience,
          locationText: serviceLocation.trim() || defaultLocation,
          location: serviceLocation.trim() || defaultLocation,
          workerType: 'service_provider'
        });
      } else {
        await onSaveRole(targetRole, {
          location: defaultLocation
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not save role details.');
    } finally {
      setSaving(false);
    }
  };

  const titleText =
    targetRole === 'EMPLOYER'
      ? 'Add Employer Profile - Only 4 More Details'
      : targetRole === 'WORKER'
      ? 'Add Worker Profile - Only Missing Details'
      : targetRole === 'SERVICE_PROVIDER'
      ? 'Add Service Provider Profile'
      : `Add ${targetRole} Role`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-black text-base text-slate-900">{titleText}</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Common details are reused automatically — no OTP or photo needed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
          >
            <X size={16} />
          </button>
        </div>

        {/* Auto-filled Common Details Summary */}
        <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center gap-3">
          {avatarPhoto ? (
            <img
              src={avatarPhoto}
              alt={displayName}
              className="w-11 h-11 rounded-full object-cover border-2 border-white shadow shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-slate-200 text-slate-700 font-black text-sm flex items-center justify-center shrink-0">
              {displayName.trim().charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 text-xs">
            <div className="flex items-center gap-1 font-black text-slate-900">
              <span className="truncate">{displayName}</span>
              <ShieldCheck size={13} className="text-emerald-600 shrink-0" />
            </div>
            <p className="text-[11px] text-slate-600">
              +91 {currentUser?.mobileNumber || currentUser?.phone || 'N/A'} • {currentUser?.gender || 'User'}
            </p>
            <p className="text-[10px] text-emerald-700 font-bold truncate">
              ✓ Auto-filled from existing profile
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {targetRole === 'EMPLOYER' && (
            <>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  1. Company / Business Name <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder={`If individual, defaults to "${displayName}"`}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">
                  2. What type of work do you hire for? *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EMPLOYER_WORK_TYPES.map((wt) => {
                    const selected = hiringWorkTypes.includes(wt);
                    return (
                      <button
                        key={wt}
                        type="button"
                        onClick={() => toggleItem(hiringWorkTypes, setHiringWorkTypes, wt)}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all ${
                          selected
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {wt}
                      </button>
                    );
                  })}
                  {hiringWorkTypes
                    .filter((wt) => !EMPLOYER_WORK_TYPES.includes(wt))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleItem(hiringWorkTypes, setHiringWorkTypes, custom)}
                        className="px-2.5 py-1.5 rounded-xl border text-[11px] font-bold bg-blue-600 text-white border-blue-600"
                      >
                        {custom} ×
                      </button>
                    ))}
                </div>
                <div className="flex gap-1.5 mt-2">
                  <input
                    type="text"
                    value={customHireType}
                    onChange={(e) => setCustomHireType(e.target.value)}
                    placeholder="Other work type..."
                    className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomHireType}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 text-white font-bold text-[11px]"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  3. How many workers do you usually need per job? *
                </label>
                <div className="relative">
                  <Users size={14} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={typicalWorkersNeeded}
                    onChange={(e) => setTypicalWorkersNeeded(e.target.value)}
                    placeholder="e.g. 5"
                    className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  4. Hiring Location / Work Location *
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-3 text-red-500" />
                  <input
                    type="text"
                    value={hiringLocation}
                    onChange={(e) => setHiringLocation(e.target.value)}
                    placeholder="Enter hiring location"
                    className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 pt-1 border-t border-slate-100">
                <div>
                  <label className="font-bold text-slate-600 block mb-1">
                    Business / Shop Address <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    placeholder="Shop / Office address"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 block mb-1">
                    GST / Business Proof <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={gstProof}
                    onChange={(e) => setGstProof(e.target.value)}
                    placeholder="GSTIN or Trade License No."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {targetRole === 'WORKER' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Education</label>
                  <select
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  >
                    <option value="">Select</option>
                    {EDUCATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Experience</label>
                  <select
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  >
                    <option value="">Select</option>
                    {EXPERIENCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">Skills *</label>
                <div className="flex flex-wrap gap-1.5">
                  {WORKER_SKILL_OPTIONS.map((sk) => {
                    const selected = skills.includes(sk);
                    return (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => toggleItem(skills, setSkills, sk)}
                        className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all ${
                          selected
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {sk}
                      </button>
                    );
                  })}
                  {skills
                    .filter((sk) => !WORKER_SKILL_OPTIONS.includes(sk))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleItem(skills, setSkills, custom)}
                        className="px-2.5 py-1.5 rounded-xl border text-[11px] font-bold bg-emerald-600 text-white border-emerald-600"
                      >
                        {custom} ×
                      </button>
                    ))}
                </div>
                <div className="flex gap-1.5 mt-2">
                  <input
                    type="text"
                    value={customSkill}
                    onChange={(e) => setCustomSkill(e.target.value)}
                    placeholder="Add custom skill..."
                    className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSkill}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 text-white font-bold text-[11px]"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Preferred Job Type</label>
                  <select
                    value={preferredJobType}
                    onChange={(e) => setPreferredJobType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  >
                    <option value="gig">Gig / Daily Work</option>
                    <option value="part_full_time">Part-time / Full-time</option>
                    <option value="any">Any</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Availability</label>
                  <select
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  >
                    {AVAILABILITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Expected Daily/Monthly Pay (₹) <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="number"
                  value={expectedSalary}
                  onChange={(e) => setExpectedSalary(e.target.value)}
                  placeholder="e.g. 800"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                />
              </div>
            </>
          )}

          {targetRole === 'SERVICE_PROVIDER' && (
            <>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Service Type *</label>
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                >
                  {PROVIDER_SERVICE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Experience</label>
                <select
                  value={providerExperience}
                  onChange={(e) => setProviderExperience(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                >
                  {EXPERIENCE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Service Location</label>
                <input
                  type="text"
                  value={serviceLocation}
                  onChange={(e) => setServiceLocation(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                />
              </div>
            </>
          )}

          {targetRole === 'CUSTOMER' && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
              Your existing Name, Phone, Photo, and Location ({defaultLocation}) will be used for Customer bookings.
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-2xl bg-green-600 hover:bg-green-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-60"
          >
            {saving ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} />
                <span>
                  Save & Switch to{' '}
                  {targetRole === 'SERVICE_PROVIDER'
                    ? 'Service Provider'
                    : targetRole.charAt(0) + targetRole.slice(1).toLowerCase()}
                </span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
