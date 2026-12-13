import React from 'react';
import { MapPin, Navigation, Check, X } from 'lucide-react';
import { useAuth, BENGALURU_LOCATIONS } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export function LocationPickerModal({ isOpen, onClose }) {
  const { currentGps, setManualGpsLocation, detectDeviceGps } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-slate-200">
        <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-red-400" />
            <div>
              <h3 className="font-extrabold text-sm">{isKn ? 'ಸ್ಥಳ ಆಯ್ಕೆಮಾಡಿ (GPS Location)' : 'Select GPS Location'}</h3>
              <p className="text-[10px] text-slate-400">Bengaluru 20 km Match Engine</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded-full">
            <X size={18} />
          </button>
        </div>

        <div className="p-4">
          <button
            onClick={() => {
              detectDeviceGps();
              onClose();
            }}
            className="w-full mb-3 py-2.5 px-3 bg-green-50 hover:bg-green-100 text-green-800 border border-green-300 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all"
          >
            <Navigation size={15} /> {isKn ? 'ನನ್ನ ಫೋನಿನ ನೈಜ GPS ಬಳಸಿ (Use Device GPS)' : 'Use Device GPS'}
          </button>

          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
            {isKn ? 'ಬೆಂಗಳೂರಿನ ಪ್ರಮುಖ ಸ್ಥಳಗಳು (Select Bengaluru Area):' : 'Select Bengaluru Area:'}
          </span>

          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {BENGALURU_LOCATIONS.map((loc) => {
              const isSelected = currentGps?.address === loc.name;
              return (
                <button
                  key={loc.name}
                  onClick={() => {
                    setManualGpsLocation({
                      address: loc.name,
                      latitude: loc.latitude,
                      longitude: loc.longitude
                    });
                    onClose();
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between transition-all text-xs font-semibold ${
                    isSelected
                      ? 'border-green-600 bg-green-50 text-green-900 font-bold'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <MapPin size={13} className={isSelected ? 'text-green-600' : 'text-slate-400'} />
                    <span className="truncate">{loc.name}</span>
                  </div>
                  {isSelected && <Check size={16} className="text-green-600 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

