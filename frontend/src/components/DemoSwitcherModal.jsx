import React from 'react';
import { Users, Check, PlusCircle, X, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export function DemoSwitcherModal({ isOpen, onClose, onStartNewRegistration }) {
  const { currentUser, demoUsers, switchDemoUser } = useAuth();
  const { currentLang } = useLanguage();
  const isKn = currentLang === 'kn';

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-slate-200">
        <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-green-400" />
            <div>
              <h3 className="font-extrabold text-sm">{isKn ? 'ಪಾತ್ರ ಬದಲಾಯಿಸಿ (Switch Demo Persona)' : 'Switch Demo Persona'}</h3>
              <p className="text-[10px] text-slate-400">Instant Role Testing</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded-full">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-2">
          {demoUsers.map((user) => {
            const isSelected = currentUser?.id === user.id;
            const primaryRole = user.activeRole || user.roles[0];
            return (
              <button
                key={user.id}
                onClick={() => {
                  switchDemoUser(user.id);
                  onClose();
                }}
                className={`w-full text-left p-3 rounded-2xl border flex items-center gap-3 transition-all ${
                  isSelected
                    ? 'border-green-600 bg-green-50 shadow-sm'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                {user.profilePhoto ? (
                  <img
                    src={user.profilePhoto}
                    alt={user.fullName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 font-black text-sm flex items-center justify-center border border-slate-300 shrink-0">
                    {(user.fullName || 'U').trim().charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900 truncate">
                      {user.fullName}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 uppercase">
                      {primaryRole}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 truncate block mt-0.5">
                    📍 {user.currentLocation?.address || 'Bengaluru'}
                  </span>
                </div>
                {isSelected && <Check size={18} className="text-green-600 shrink-0" />}
              </button>
            );
          })}

          <div className="pt-2 border-t border-slate-200">
            <button
              onClick={() => {
                onClose();
                if (onStartNewRegistration) onStartNewRegistration();
              }}
              className="w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all border border-slate-300"
            >
              <PlusCircle size={15} /> {isKn ? 'ಹೊಸ ಬಳಕೆದಾರರ ನೋಂದಣಿ (New Common Reg)' : 'New User Registration'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

