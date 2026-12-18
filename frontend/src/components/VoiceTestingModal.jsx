import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { speakFemale, stopSpeaking } from '../utils/voiceAssistant';

export const JUDGES_VOICE_TESTING_MESSAGE = `Dear Judges,

Our AI Voice Assistant, which enables voice-based form registration, is currently undergoing testing and improvements.

We sincerely apologize for the inconvenience. In the meantime, kindly proceed with the Manual Typing option to complete the registration process.

Thank you for your understanding and cooperation!`;

export function VoiceTestingModal({ isOpen, onManualTyping, onTryVoiceBeta, onClose }) {
  useEffect(() => {
    if (!isOpen) return;
    speakFemale(JUDGES_VOICE_TESTING_MESSAGE, 'en');
    return () => {
      stopSpeaking();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-2xl border border-slate-200">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-black text-base text-slate-900">
            AI Voice Assistant - Under Testing
          </h3>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              if (onClose) onClose();
            }}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line font-medium">
          {JUDGES_VOICE_TESTING_MESSAGE}
        </p>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              if (onManualTyping) onManualTyping();
            }}
            className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs shadow-sm"
          >
            Continue with Manual Typing
          </button>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              if (onTryVoiceBeta) onTryVoiceBeta();
            }}
            className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl text-[11px]"
          >
            Try Voice Beta Anyway
          </button>
        </div>
      </div>
    </div>
  );
}
