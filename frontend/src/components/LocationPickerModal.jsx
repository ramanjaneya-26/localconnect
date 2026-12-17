import React from 'react';
import { MapPin, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ExactLocationPicker } from './ExactLocationPicker';
import { saveUserProfileToFirestore } from '../firebase';
import { upsertLocalDemoUser } from '../services/api';

export function LocationPickerModal({ isOpen, onClose }) {
  const { currentGps, currentUser, setManualGpsLocation } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';

  if (!isOpen) return null;

  const handleSelectLocation = (loc) => {
    setManualGpsLocation(loc);
    if (currentUser?.id) {
      upsertLocalDemoUser({
        ...currentUser,
        currentLocation: loc
      });
      const uid = currentUser.firebaseUid || currentUser.uid || currentUser.id;
      saveUserProfileToFirestore(uid, { currentLocation: loc }).catch(() => {});
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-slate-200">
        <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-red-400" />
            <div>
              <h3 className="font-extrabold text-sm">
                {isKn ? 'ಸ್ಥಳ ಆಯ್ಕೆಮಾಡಿ (Exact Location)' : 'Set Exact Location'}
              </h3>
              <p className="text-[10px] text-slate-400">GPS or Map Pin Only</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-slate-800 rounded-full"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4">
          <ExactLocationPicker
            value={currentGps}
            onChange={handleSelectLocation}
            label={isKn ? 'ನಿಖರ ಸ್ಥಳ (Exact Pin)' : 'Your Current Location'}
            helperText="Use GPS or pick an exact pin on Maps."
            mapTitle="Set Your Current Location"
          />
        </div>
      </div>
    </div>
  );
}
