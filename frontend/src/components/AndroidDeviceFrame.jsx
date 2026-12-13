import React, { useState } from 'react';
import { Smartphone, Monitor, Wifi, Signal, Battery, ChevronLeft, Circle, Square } from 'lucide-react';

export function AndroidDeviceFrame({ children, onBack }) {
  const [isPhoneFrame, setIsPhoneFrame] = useState(true);
  const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-start p-0 md:p-6 font-sans">
      {/* Top Device Switcher Controls */}
      <div className="w-full max-w-md hidden md:flex items-center justify-between py-2 px-4 mb-3 bg-slate-800 text-slate-200 rounded-xl shadow-lg border border-slate-700 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse"></span>
          <span className="font-semibold text-white">LocalConnect Android Engine</span>
        </div>
        <button
          onClick={() => setIsPhoneFrame(!isPhoneFrame)}
          className="flex items-center gap-1.5 px-3 py-1 bg-slate-700 hover:bg-slate-600 text-slate-100 rounded-lg transition-all font-medium"
        >
          {isPhoneFrame ? (
            <>
              <Monitor size={14} /> Fullscreen Mode
            </>
          ) : (
            <>
              <Smartphone size={14} /> Android Phone Frame
            </>
          )}
        </button>
      </div>

      {/* Main Container */}
      <div
        className={`w-full transition-all duration-300 ${
          isPhoneFrame
            ? 'max-w-[430px] h-[910px] bg-white rounded-[44px] shadow-2xl border-[10px] border-slate-800 flex flex-col overflow-hidden relative'
            : 'max-w-2xl min-h-screen bg-white rounded-2xl shadow-xl flex flex-col'
        }`}
      >
        {/* Android Punch-hole Camera & Status Bar */}
        {isPhoneFrame && (
          <div className="w-full bg-slate-900 text-white px-7 pt-3 pb-2 flex items-center justify-between text-xs select-none z-50">
            <span className="font-semibold text-xs tracking-wider">{currentTime}</span>
            {/* Camera hole */}
            <div className="w-4 h-4 bg-black rounded-full border border-slate-700"></div>
            <div className="flex items-center gap-1.5 opacity-90">
              <Signal size={12} />
              <span className="text-[10px] font-bold">5G</span>
              <Wifi size={12} />
              <Battery size={13} className="text-green-400" />
            </div>
          </div>
        )}

        {/* Screen Content */}
        <div className="flex-1 flex flex-col overflow-y-auto bg-slate-50 relative">
          {children}
        </div>

        {/* Android 3-Button Navigation Bar */}
        {isPhoneFrame && (
          <div className="w-full bg-slate-900 py-2.5 flex items-center justify-around text-slate-400 select-none z-50">
            <button
              onClick={onBack}
              title="Back"
              className="p-1 hover:text-white transition-colors active:scale-90"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              onClick={onBack}
              title="Home"
              className="p-1 hover:text-white transition-colors active:scale-90"
            >
              <Circle size={15} />
            </button>
            <button
              title="Recent Apps"
              className="p-1 hover:text-white transition-colors active:scale-90"
            >
              <Square size={13} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

