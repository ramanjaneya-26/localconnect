import React, { useState } from 'react';
import { Check, X, ArrowRight, ArrowLeft, RefreshCw, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ProviderRegisterScreen } from '../provider/ProviderRegisterScreen';
import { RegistrationSuccessScreen } from '../../components/RegistrationSuccessScreen';

const GIG_SKILLS = [
  { id: 'event_helpers', name: 'Event helpers', emoji: '🎪' },
  { id: 'hospital_helpers', name: 'Hospital helpers', emoji: '🏥' },
  { id: 'loading_unloading', name: 'Loading / Unloading / Moving', emoji: '📦' },
  { id: 'last_min_delivery', name: 'Last min delivery', emoji: '🛵', hasBikeNote: true },
  { id: 'retail_warehouse', name: 'Retail and warehouse picking', emoji: '🛒' },
  { id: 'cleaning_utensils', name: 'Cleaning utensils', emoji: '🍽️' },
];

const PART_TIME_SKILL_OPTIONS = [
  'Painter',
  'Plumber',
  'Electrician',
  'Carpenter',
  'Cleaning',
  'Delivery',
  'Helper',
  'Driver',
  'Cook',
  'Security'
];

export function WorkerRegisterScreen({ onComplete, onViewJobs, onGoHome, onBack }) {
  const { registerRole } = useAuth();
  const { t } = useLanguage();

  const selectedSubOption = typeof window !== 'undefined' ? localStorage.getItem('selectedSubOption') : null;
  const isPartTime = selectedSubOption === 'PART_FULL_TIME';
  const [preferredWorkType, setPreferredWorkType] = useState(isPartTime ? '' : 'gig');
  const resolvedWorkerType = preferredWorkType === 'gig' ? 'gig' : 'part_full_time';

  if (selectedSubOption === 'OFFER_SERVICE') {
    return (
      <ProviderRegisterScreen
        onComplete={onComplete}
        onViewJobs={onViewJobs}
        onGoHome={onGoHome}
        onBack={onBack}
      />
    );
  }

  // Gig Worker state (Unchanged)
  const [willingAnyWork, setWillingAnyWork] = useState(false);
  const [selectedSkills, setSelectedSkills] = useState([]);
  const [customWorkInput, setCustomWorkInput] = useState('');
  const [customWorks, setCustomWorks] = useState([]);

  // Part Time / Full Time Worker state
  const [partTimeSkills, setPartTimeSkills] = useState([]);
  const [customPartTimeSkill, setCustomPartTimeSkill] = useState('');
  const [customPartTimeSkills, setCustomPartTimeSkills] = useState([]);
  const [education, setEducation] = useState('');
  const [experience, setExperience] = useState('');
  const [hasWhatsApp, setHasWhatsApp] = useState(true);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  // Gig Worker functions
  const toggleSkill = (skillName) => {
    if (selectedSkills.includes(skillName)) {
      setSelectedSkills(selectedSkills.filter((s) => s !== skillName));
    } else {
      setSelectedSkills([...selectedSkills, skillName]);
    }
  };

  const handleAddCustomWork = () => {
    const trimmed = customWorkInput.trim();
    if (!trimmed) return;
    if (!customWorks.includes(trimmed)) {
      setCustomWorks([...customWorks, trimmed]);
    }
    if (!selectedSkills.includes(trimmed)) {
      setSelectedSkills([...selectedSkills, trimmed]);
    }
    setCustomWorkInput('');
  };

  const handleRemoveCustomWork = (work) => {
    setCustomWorks(customWorks.filter((w) => w !== work));
    setSelectedSkills(selectedSkills.filter((s) => s !== work));
  };

  // Part Time Worker functions
  const togglePartTimeSkill = (skill) => {
    if (partTimeSkills.includes(skill)) {
      setPartTimeSkills(partTimeSkills.filter((s) => s !== skill));
    } else {
      setPartTimeSkills([...partTimeSkills, skill]);
    }
  };

  const handleAddPartTimeCustomSkill = () => {
    const trimmed = customPartTimeSkill.trim();
    if (!trimmed) return;
    if (!customPartTimeSkills.includes(trimmed)) {
      setCustomPartTimeSkills([...customPartTimeSkills, trimmed]);
    }
    if (!partTimeSkills.includes(trimmed)) {
      setPartTimeSkills([...partTimeSkills, trimmed]);
    }
    setCustomPartTimeSkill('');
  };

  const handleRemovePartTimeCustomSkill = (skill) => {
    setCustomPartTimeSkills(customPartTimeSkills.filter((s) => s !== skill));
    setPartTimeSkills(partTimeSkills.filter((s) => s !== skill));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isPartTime) {
      if (!willingAnyWork && selectedSkills.length === 0) {
        setErrorMsg("Please select 'Willing to do any type of work' or at least one skill");
        return;
      }
    } else {
      // Validation for Part Time / Full Time: all 4 fields required
      if (!partTimeSkills || partTimeSkills.length === 0) {
        setErrorMsg('Please select at least one skill');
        return;
      }
      if (!education) {
        setErrorMsg('Please select educational qualification');
        return;
      }
      if (!experience) {
        setErrorMsg('Please select experience');
        return;
      }
      if (!preferredWorkType) {
        setErrorMsg('Please select employment type');
        return;
      }
    }

    try {
      setLoading(true);
      setErrorMsg('');

      const effectiveWorkType = !isPartTime ? 'gig' : preferredWorkType;
      const workTypeLabel =
        effectiveWorkType === 'gig'
          ? 'Gig Work (Daily)'
          : effectiveWorkType === 'parttime'
          ? 'Part-time'
          : 'Full-time';
      const nextWorkerType = effectiveWorkType === 'gig' ? 'gig' : 'part_full_time';

      if (!isPartTime) {
        const skillsToSave = willingAnyWork
          ? ['Willing to do any type of work']
          : selectedSkills;
        const preferredSkillValue = willingAnyWork ? '' : selectedSkills.join(', ');

        localStorage.setItem('preferred_work_type', effectiveWorkType);
        localStorage.setItem('preferred_skill', preferredSkillValue);
        localStorage.setItem('preferred_skills', JSON.stringify(willingAnyWork ? [] : selectedSkills));

        await registerRole('WORKER', {
          workerType: nextWorkerType,
          workType: 'GIG_WORK',
          preferred_work_type: effectiveWorkType,
          preferred_skill: preferredSkillValue,
          preferred_skills: willingAnyWork ? [] : selectedSkills,
          preferredJobType: effectiveWorkType,
          employmentType: workTypeLabel,
          willingAnyWork,
          skills: skillsToSave,
          workCategories: willingAnyWork ? ['General work'] : (selectedSkills.length > 0 ? selectedSkills : ['General work']),
          experienceYears: 1,
          expectedMinDailyWage: 800,
          availableWorkingHours: '8:00 AM - 6:00 PM',
          availabilityStatus: 'AVAILABLE',
          hasWhatsApp,
          workPhotos: [
            'https://images.unsplash.com/photo-1541888946425-d0fbb186c5f9?w=400&fit=crop&q=80'
          ]
        });
      } else {
        const preferredSkillValue = partTimeSkills.join(', ');

        // Save all fields to localStorage and worker profile
        localStorage.setItem('worker_skills', JSON.stringify(partTimeSkills));
        localStorage.setItem('worker_education', education);
        localStorage.setItem('worker_experience', experience);
        localStorage.setItem('worker_employmentType', workTypeLabel);
        localStorage.setItem('preferred_work_type', preferredWorkType);
        localStorage.setItem('preferred_skill', preferredSkillValue);
        localStorage.setItem('preferred_skills', JSON.stringify(partTimeSkills));

        await registerRole('WORKER', {
          workerType: nextWorkerType,
          workType: preferredWorkType === 'gig' ? 'GIG_WORK' : 'PART_FULL_TIME',
          preferred_work_type: preferredWorkType,
          preferred_skill: preferredSkillValue,
          preferred_skills: partTimeSkills,
          preferredJobType: preferredWorkType,
          skills: partTimeSkills,
          skill: partTimeSkills,
          education,
          educationalQualification: education,
          experience,
          experienceYears: experience === 'Fresher' ? 0 : parseInt(experience, 10) || 1,
          employmentType: workTypeLabel,
          workCategories: partTimeSkills,
          expectedMinDailyWage: 850,
          availableWorkingHours: '8:00 AM - 6:00 PM',
          availabilityStatus: 'AVAILABLE',
          hasWhatsApp,
          workPhotos: [
            'https://images.unsplash.com/photo-1541888946425-d0fbb186c5f9?w=400&fit=crop&q=80'
          ]
        });
      }

      setIsSuccess(true);
    } catch (err) {
      setErrorMsg(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <RegistrationSuccessScreen
        workerType={resolvedWorkerType}
        onViewJobs={() => {
          if (onViewJobs) onViewJobs(resolvedWorkerType);
          else if (onComplete) onComplete('jobs', resolvedWorkerType);
        }}
        onGoHome={() => {
          if (onGoHome) onGoHome();
          else if (onComplete) onComplete('home', resolvedWorkerType);
        }}
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col p-5 bg-white overflow-y-auto">
      {/* Back Button */}
      {(onBack || onComplete) && (
        <button
          type="button"
          onClick={onBack || onComplete}
          className="flex items-center gap-1 text-emerald-700 text-sm font-medium mb-3 self-start hover:underline"
        >
          <ArrowLeft size={16} />
          <span>{t('forms.back') || t('backBtn') || 'Back'}</span>
        </button>
      )}

      {/* Title Section */}
      <div className="mb-5">
        <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full uppercase tracking-wider">
          {isPartTime ? 'Part / Full Time Worker' : 'Gig Worker'}
        </span>
        <h2 className="text-2xl font-black text-slate-900 mt-2">
          {isPartTime ? 'Part / Full Time Details' : 'What work can you do?'}
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          {isPartTime
            ? 'Enter your skills, qualification, experience and employment type'
            : 'Select the skills and work you can perform for daily wage jobs'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 flex-1 flex flex-col justify-between">
        {!isPartTime ? (
          /* ================= GIG WORKER FLOW (UNCHANGED) ================= */
          <div className="space-y-4">
            {/* Top Option: Willing to do any type of work */}
            <div>
              <button
                type="button"
                onClick={() => {
                  setWillingAnyWork(!willingAnyWork);
                  setErrorMsg('');
                }}
                className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 text-left ${
                  willingAnyWork
                    ? 'border-emerald-600 bg-emerald-50 shadow-md shadow-emerald-100'
                    : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                      willingAnyWork
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {willingAnyWork && <Check size={16} strokeWidth={3} className="text-white" />}
                  </div>
                  <div>
                    <span className="text-sm font-extrabold text-slate-900 block leading-tight">
                      Willing to do any type of work
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Open to all daily wage tasks
                    </span>
                  </div>
                </div>
                <span className="text-2xl shrink-0">🤝</span>
              </button>
            </div>

            {/* If NOT selected: show multi-select skills list */}
            {!willingAnyWork && (
              <div className="space-y-3 pt-1">
                <label className="text-xs font-bold text-slate-800 block">
                  Select skills you can do (Multiple allowed)
                </label>
                <div className="space-y-2">
                  {GIG_SKILLS.map((skill) => {
                    const isSelected = selectedSkills.includes(skill.name);
                    return (
                      <div key={skill.name} className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => {
                            toggleSkill(skill.name);
                            setErrorMsg('');
                          }}
                          className={`w-full p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between text-left active:scale-[0.99] ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50 shadow-sm'
                              : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check size={14} strokeWidth={3} className="text-white" />}
                            </div>
                            <span className="text-xs font-bold text-slate-900">
                              {skill.name}
                            </span>
                          </div>
                          <span className="text-xl shrink-0">{skill.emoji}</span>
                        </button>

                        {/* Note for Last min delivery */}
                        {skill.hasBikeNote && isSelected && (
                          <div className="mt-1.5 ml-2 mr-2 p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold flex items-center gap-2">
                            <span>🛵</span>
                            <span>Bike may be required.</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Below list: input "Or type your work" */}
                <div className="pt-2">
                  <label className="text-xs font-bold text-slate-800 block mb-1.5">
                    Or type your work
                  </label>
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
                      className="flex-1 px-3.5 py-2.5 border-2 border-slate-200 rounded-xl focus:border-emerald-600 focus:outline-none text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomWork}
                      disabled={!customWorkInput.trim()}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl transition-all active:scale-95 shrink-0"
                    >
                      Add
                    </button>
                  </div>

                  {customWorks.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2.5">
                      {customWorks.map((work) => (
                        <span
                          key={work}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold"
                        >
                          <span>✓ {work}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomWork(work)}
                            className="text-emerald-700 hover:text-red-600 ml-1"
                          >
                            <X size={14} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ================= PART / FULL TIME WORKER FLOW ================= */
          /* Exact 4 fields in order: Skill, Education, Experience, Employment type */
          <div className="space-y-4">
            {/* 1. Skill - MULTI-SELECT */}
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-2">
                1. Skill (Select one or more) *
              </label>
              <div className="flex flex-wrap gap-2">
                {PART_TIME_SKILL_OPTIONS.map((skill) => {
                  const isSelected = partTimeSkills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => {
                        togglePartTimeSkill(skill);
                        setErrorMsg('');
                      }}
                      className={`text-xs px-3.5 py-2.5 rounded-xl border font-bold transition-all flex items-center gap-1.5 active:scale-95 ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span>{isSelected ? '✓' : '+'}</span>
                      <span>{skill}</span>
                    </button>
                  );
                })}
              </div>

              {/* Input "Or type your work" to add custom skill */}
              <div className="mt-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customPartTimeSkill}
                    onChange={(e) => setCustomPartTimeSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPartTimeCustomSkill();
                      }
                    }}
                    placeholder="Or type your work"
                    className="flex-1 px-3.5 py-2.5 border-2 border-slate-200 rounded-xl focus:border-emerald-600 focus:outline-none text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={handleAddPartTimeCustomSkill}
                    disabled={!customPartTimeSkill.trim()}
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl transition-all active:scale-95 shrink-0"
                  >
                    Add
                  </button>
                </div>

                {customPartTimeSkills.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {customPartTimeSkills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold"
                      >
                        <span>✓ {skill}</span>
                        <button
                          type="button"
                          onClick={() => handleRemovePartTimeCustomSkill(skill)}
                          className="text-emerald-700 hover:text-red-600 ml-1"
                        >
                          <X size={14} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Educational qualification - DROPDOWN (single select) */}
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                2. Educational qualification *
              </label>
              <select
                value={education}
                onChange={(e) => {
                  setEducation(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-emerald-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
              >
                <option value="">Select Educational qualification</option>
                <option value="Below 10th">Below 10th</option>
                <option value="10th Pass">10th Pass</option>
                <option value="12th Pass">12th Pass</option>
                <option value="Diploma">Diploma</option>
                <option value="Graduate">Graduate</option>
                <option value="Post Graduate">Post Graduate</option>
              </select>
            </div>

            {/* 3. Experience - DROPDOWN (single select) */}
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                3. Experience *
              </label>
              <select
                value={experience}
                onChange={(e) => {
                  setExperience(e.target.value);
                  setErrorMsg('');
                }}
                className="w-full px-3.5 py-3 border-2 border-slate-200 rounded-xl focus:border-emerald-600 focus:outline-none text-xs font-semibold bg-white text-slate-900"
              >
                <option value="">Select Experience</option>
                <option value="Fresher">Fresher</option>
                <option value="1 Year">1 Year</option>
                <option value="2 Years">2 Years</option>
                <option value="3+ Years">3+ Years</option>
                <option value="5+ Years">5+ Years</option>
              </select>
            </div>

            {/* 4. Employment type - RADIO (only 1 can be selected) */}
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1.5">
                4. Employment type *
              </label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: 'parttime', label: 'Part-time' },
                  { id: 'fulltime', label: 'Full-time' }
                ].map((opt) => {
                  const isSelected = preferredWorkType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPreferredWorkType(opt.id);
                        setErrorMsg('');
                      }}
                      className={`p-3.5 rounded-2xl border-2 transition-all flex items-center gap-3 text-left active:scale-[0.98] ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Radio Circle */}
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-all ${
                          isSelected ? 'border-emerald-600' : 'border-slate-300'
                        }`}
                      >
                        {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-emerald-600" />}
                      </div>
                      <span className="text-xs font-extrabold text-slate-900">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* WhatsApp Check (OTP Delivery Preference) */}
        <div className="p-3.5 rounded-2xl border-2 border-slate-200 bg-slate-50 space-y-2">
          <label className="text-xs font-black text-slate-900 block">
            Is WhatsApp on this same number? / ಈ ನಂಬರ್‌ನಲ್ಲಿ WhatsApp ಇದೆಯೇ?
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setHasWhatsApp(true)}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-black transition-all ${
                hasWhatsApp
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              Yes (ಹೌದು)
            </button>
            <button
              type="button"
              onClick={() => setHasWhatsApp(false)}
              className={`py-2.5 px-3 rounded-xl border-2 text-xs font-black transition-all ${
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

        {/* Error Message */}
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center gap-2">
            <AlertCircle size={16} className="text-red-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Continue Button */}
        <div className="pt-4">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-2xl text-sm shadow-xl shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            {loading ? (
              <RefreshCw size={20} className="animate-spin" />
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
