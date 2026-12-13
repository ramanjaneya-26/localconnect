import React from 'react';
import { Clock } from 'lucide-react';

const HOURS_12 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

function parseValue(val) {
  if (!val) return { hour: '', minute: '', period: 'AM' };
  const raw = String(val).trim();
  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    const h = String(parseInt(ampmMatch[1], 10) || 12);
    return { hour: h, minute: ampmMatch[2], period: ampmMatch[3].toUpperCase() };
  }
  const match24 = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h24 = parseInt(match24[1], 10);
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = String(h24 % 12 === 0 ? 12 : h24 % 12);
    return { hour: h12, minute: match24[2], period };
  }
  return { hour: '', minute: '', period: 'AM' };
}

export function TimePicker12h({ value, onChange }) {
  const { hour, minute, period } = parseValue(value);

  const emit = (nextH, nextM, nextP) => {
    const h = nextH || '9';
    const m = nextM || '00';
    const p = nextP || 'AM';
    onChange(`${h}:${m} ${p}`);
  };

  return (
    <div className="flex items-center gap-1 border-2 border-slate-200 rounded-xl px-2 py-2 bg-white focus-within:border-blue-600">
      <Clock size={14} className="text-slate-400 shrink-0" />
      <select
        value={hour}
        onChange={(e) => emit(e.target.value, minute || '00', period)}
        aria-label="Hour"
        className="text-xs font-bold text-slate-900 bg-transparent outline-none cursor-pointer"
      >
        <option value="">Hr</option>
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="text-xs font-bold text-slate-400">:</span>
      <select
        value={minute}
        onChange={(e) => emit(hour || '9', e.target.value, period)}
        aria-label="Minute"
        className="text-xs font-bold text-slate-900 bg-transparent outline-none cursor-pointer"
      >
        <option value="">Min</option>
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <select
        value={period}
        onChange={(e) => emit(hour || '9', minute || '00', e.target.value)}
        aria-label="AM or PM"
        className="text-xs font-extrabold text-blue-700 bg-blue-50 rounded-lg px-1.5 py-0.5 outline-none cursor-pointer ml-auto"
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}
