import React from 'react';
import { ExternalLink, Navigation } from 'lucide-react';
import {
  openGoogleMapsAtCoords,
  openGoogleMapsDirections,
  hasValidCoords
} from '../utils/locationUtils';

export function openInGoogleMaps(locationText, latitude = null, longitude = null) {
  openGoogleMapsAtCoords(latitude, longitude, locationText);
}

export function ClickableMapLocation({
  location,
  latitude = null,
  longitude = null,
  fallback = '',
  className = '',
  truncate = false
}) {
  const raw = String(location || '').trim();
  const display = raw || fallback;
  const hasCoords = hasValidCoords({ latitude, longitude });

  if (!raw && !hasCoords) {
    return (
      <span className={`inline-flex items-center gap-1 text-slate-600 ${className}`}>
        <span>📍</span>
        <span className={truncate ? 'truncate' : ''}>{display}</span>
      </span>
    );
  }

  const handleOpen = (e) => {
    e.preventDefault();
    e.stopPropagation();
    openGoogleMapsAtCoords(latitude, longitude, raw);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      handleOpen(e);
    }
  };

  return (
    <span
      role="link"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={handleKeyDown}
      title={hasCoords ? `Open exact pin (${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)}) in Google Maps` : 'Open in Google Maps'}
      className={`group inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 hover:underline cursor-pointer ${
        truncate ? 'min-w-0 max-w-full' : 'flex-wrap'
      } ${className}`}
    >
      <span className="shrink-0">📍</span>
      <span className={truncate ? 'truncate' : ''}>{display || 'View Pin on Maps'}</span>
      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-500 opacity-80 group-hover:opacity-100 transition-opacity shrink-0">
        <ExternalLink size={10} />
        <span>Open in Maps</span>
      </span>
    </span>
  );
}

export function GetDirectionsButton({
  latitude,
  longitude,
  fallbackLocation = '',
  label = 'Get Directions',
  className = ''
}) {
  const hasCoords = hasValidCoords({ latitude, longitude });
  if (!hasCoords && !String(fallbackLocation || '').trim()) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openGoogleMapsDirections(latitude, longitude, fallbackLocation);
      }}
      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-black text-xs transition-all active:scale-95 ${className}`}
      title="Open turn-by-turn directions in Google Maps"
    >
      <Navigation size={13} className="shrink-0" />
      <span>{label}</span>
    </button>
  );
}
