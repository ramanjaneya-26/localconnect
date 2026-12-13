import React, { useState } from 'react';
import { ArrowRight, ArrowLeft, RefreshCw, AlertCircle, MapPin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { RegistrationSuccessScreen } from '../../components/RegistrationSuccessScreen';

const DEFAULT_SERVICES = ['Painter', 'Electrician', 'Plumber'];

export function ProviderRegisterScreen({ onComplete, onViewJobs, onGoHome, onBack }) {
  const { registerRole, currentUser, currentGps } = useAuth();
  const { t } = useLanguage();

  // Section 1: Type of service (Single-select radio)
  const [serviceType, setServiceType] = useState('');
  const [customServices, setCustomServices] = useState([]);
  const [customServiceInput, setCustomServiceInput] = useState('');

  // Section 2: Experience (Dropdown)
  const [experience, setExperience] = useState('');

  // Section 3: Location (Auto GPS + Change button)
  const autoLocation = currentUser?.currentLocation?.address || currentGps?.address || 'Bengaluru, Karnataka';
  const [locationText, setLocationText] = useState(autoLocation);
  const [isEditingLocation, setIsEditingLocation] = useState(false);
  const [isManualLocation, setIsManualLocation] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const handleAddCustomService = () => {
    const trimmed = customServiceInput.trim();
    if (!trimmed) return;
    if (!customServices.includes(trimmed) && !DEFAULT_SERVICES.includes(trimmed)) {
      setCustomServices([...customServices, trimmed]);
    }
    setServiceType(trimmed); // Single-select: automatically select the added service
    setCustomServiceInput('');
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validation: Only Service type and Experience required
    if (!serviceType) {
      setErrorMsg('Please select your type of service');
      return;
    }
    if (!experience) {
      setErrorMsg('Please select your experience');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg('');

      // Save fields to localStorage for client-side persistence
      localStorage.setItem('provider_serviceType', serviceType);
      localStorage.setItem('provider_experience', experience);
      localStorage.removeItem('provider_availableDates');

      // Save to Firestore profile under service provider profile (Do NOT save freeSlots)
      await registerRole('SERVICE_PROVIDER', {
        workerType: 'service_provider',
        serviceType,
        category: serviceType,
        typeOfService: serviceType,
        services: [serviceType],
        servicesOffered: [serviceType],
        skills: [serviceType],
        experience,
        experienceYears: experience === 'Fresher' ? 0 : parseInt(experience, 10) || 1,
        location: locationText.trim() || autoLocation,
        locationText: locationText.trim() || autoLocation,
        isManualLocation,
        minVisitingCharge: 250,
        serviceCoverageRadiusKm: 20,
        availabilityStatus: 'AVAILABLE',
        workPhotos: [
          'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=400&fit=crop&q=80'
        ]
      });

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
        workerType="service_provider"
        onViewJobs={() => {
          if (onViewJobs) onViewJobs('service_provider');
          else if (onComplete) onComplete('jobs', 'service_provider');
        }}
        onGoHome={() => {
          if (onGoHome) onGoHome();
          else if (onComplete) onComplete('home', 'service_provider');
        }}
      />
    );
  }

  const allServices = [...DEFAULT_SERVICES, ...customServices];

  return (
    <div className="flex-1 flex flex-col p-5 bg-white overflow-y-auto">
      {/* Back Button */}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-emerald-700 text-sm font-medium mb-3 self-start hover:underline"
        >
          <ArrowLeft size={16} />
          <span>{t('forms.back') || t('backBtn') || 'Back'}</span>
        </button>
      )}

      {/* Screen Title */}
      <div className="mb-5">
        <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full uppercase tracking-wider">
          Service Provider
        </span>
        <h2 className="text-2xl font-black text-slate-900 mt-2">
          Service Provider Details
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Select your service and experience
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 flex-1 flex flex-col justify-between">
        <div className="space-y-5">
          {/* ================= 1. Type of service - SINGLE-SELECT ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-2">
              1. Type of service (Select only 1) *
            </label>
            <div className="space-y-2">
              {allServices.map((service) => {
                const isSelected = serviceType === service;
                return (
                  <button
                    key={service}
                    type="button"
                    onClick={() => {
                      setServiceType(service);
                      setErrorMsg('');
                    }}
                    className={`w-full p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between text-left active:scale-[0.99] ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Radio Circle */}
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-all ${
                          isSelected ? 'border-emerald-600' : 'border-slate-300'
                        }`}
                      >
                        {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-emerald-600" />}
                      </div>
                      <span className="text-xs font-bold text-slate-900">{service}</span>
                    </div>
                    <span className="text-xl shrink-0">
                      {service === 'Painter'
                        ? '🎨'
                        : service === 'Electrician'
                        ? '⚡'
                        : service === 'Plumber'
                        ? '🔧'
                        : '🛠️'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Input "Or type your service" to add custom service */}
            <div className="pt-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customServiceInput}
                  onChange={(e) => setCustomServiceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomService();
                    }
                  }}
                  placeholder="Or type your service"
                  className="flex-1 px-3.5 py-2.5 border-2 border-slate-200 rounded-xl focus:border-emerald-600 focus:outline-none text-xs font-semibold bg-white text-slate-800"
                />
                <button
                  type="button"
                  onClick={handleAddCustomService}
                  disabled={!customServiceInput.trim()}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-xl transition-all active:scale-95 shrink-0"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* ================= 2. Experience - DROPDOWN ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              2. Experience *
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

          {/* ================= 3. Location (Auto GPS + Change button) ================= */}
          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              3. Service Location
            </label>
            <div className="p-3 rounded-2xl border-2 border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5 truncate">
                  <MapPin size={14} className="text-red-500 shrink-0" />
                  <span className="truncate">Location: {locationText}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsEditingLocation(!isEditingLocation)}
                  className="px-3 py-1 bg-white hover:bg-slate-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-extrabold shrink-0"
                >
                  {isEditingLocation ? 'Done' : 'Change'}
                </button>
              </div>

              {isEditingLocation && (
                <input
                  type="text"
                  value={locationText}
                  onChange={(e) => {
                    setLocationText(e.target.value);
                    setIsManualLocation(true);
                  }}
                  placeholder="Type area: Hessarghatta, Doddaballapura, Chikkaballapura, Rajanukunte, Yelahanka..."
                  className="w-full px-3 py-2 border-2 border-blue-300 focus:border-blue-600 rounded-xl text-xs font-semibold bg-white text-slate-900 outline-none"
                />
              )}
            </div>
          </div>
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
