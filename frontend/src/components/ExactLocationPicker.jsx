import React, { useState } from 'react';
import { MapPin, Navigation, Map, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { MapPinModal } from './MapPinModal';
import { useLanguage } from '../context/LanguageContext';
import {
  hasValidCoords,
  isOnline,
  getDeviceCurrentPosition,
  reverseGeocodeCoords,
  formatCoords
} from '../utils/locationUtils';

export function ExactLocationPicker({
  value = null,
  onChange,
  label = 'Exact Location *',
  helperText = 'Only exact GPS or Map Pin locations are allowed.',
  error = '',
  compact = false,
  mapTitle = 'Set Exact Location on Maps',
  hideAddressDetails = false
}) {
  const { currentLang } = useLanguage();
  const geoLang = currentLang === 'kn' ? 'kn' : 'en';
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  const isSelected = hasValidCoords(value);

  const handleUseCurrentLocation = async () => {
    setLocalError('');
    if (!isOnline()) {
      setLocalError('No internet connection. Please connect to the internet to set location.');
      return;
    }

    setGpsLoading(true);
    try {
      const coords = await getDeviceCurrentPosition();
      const resolved = await reverseGeocodeCoords(coords.latitude, coords.longitude, geoLang);
      onChange({
        ...resolved,
        source: 'gps'
      });
    } catch (err) {
      setLocalError(
        err?.message || 'GPS unavailable. Please tap "Set from Maps" to pick your exact location.'
      );
    } finally {
      setGpsLoading(false);
    }
  };

  const handleOpenMaps = () => {
    setLocalError('');
    if (!isOnline()) {
      setLocalError('No internet connection. Please connect to the internet to open Maps.');
      return;
    }
    setIsMapOpen(true);
  };

  const handleMapConfirm = (loc) => {
    setIsMapOpen(false);
    setLocalError('');
    onChange(loc);
  };

  const displayError = localError || error;

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-1.5">
            <MapPin size={15} className="text-red-500 shrink-0" />
            <span>{label}</span>
          </label>
          {isSelected && (
            <span className="text-emerald-700 bg-emerald-100 text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
              <Check size={11} strokeWidth={3} /> Pin Set
            </span>
          )}
        </div>
      )}

      {/* ONLY 2 Exact Location Options (No Manual Typing) */}
      <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2'} gap-2`}>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={gpsLoading}
          className="py-2.5 px-3 rounded-xl border-2 border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-black text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-60"
          data-testid="use-current-location-btn"
        >
          {gpsLoading ? (
            <RefreshCw size={15} className="animate-spin text-emerald-700 shrink-0" />
          ) : (
            <Navigation size={15} className="text-emerald-700 shrink-0" />
          )}
          <span>{gpsLoading ? 'Detecting GPS...' : 'Use My Current Location'}</span>
        </button>

        <button
          type="button"
          onClick={handleOpenMaps}
          className="py-2.5 px-3 rounded-xl border-2 border-blue-600 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98]"
          data-testid="set-from-maps-btn"
        >
          <Map size={15} className="shrink-0" />
          <span>Set from Maps</span>
        </button>
      </div>

      {/* Selected Pin Details Card */}
      {isSelected ? (
        hideAddressDetails ? (
          <div
            className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-xs font-bold text-emerald-800 flex items-center gap-1.5"
            data-testid="selected-location-address"
          >
            <Check size={14} strokeWidth={3} className="shrink-0" />
            <span>Current location set</span>
          </div>
        ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1 text-xs">
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-slate-900 leading-snug" data-testid="selected-location-address">
              {value.fullAddress || value.address}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600 font-semibold">
            {value.area && (
              <span>
                Area: <strong className="text-slate-800">{value.area}</strong>
              </span>
            )}
            {value.city && (
              <span>
                City: <strong className="text-slate-800">{value.city}</strong>
              </span>
            )}
            {value.pincode && (
              <span>
                Pincode: <strong className="text-slate-800">{value.pincode}</strong>
              </span>
            )}
          </div>
          <p className="text-[10px] font-mono text-slate-500">
            Lat/Lng: {formatCoords(value.latitude ?? value.lat, value.longitude ?? value.lng)}
          </p>
        </div>
        )
      ) : (
        helperText && (
          <p className="text-[11px] font-medium text-slate-500">{helperText}</p>
        )
      )}

      {displayError && (
        <div className="p-2 bg-red-50 border border-red-200 rounded-xl flex items-center gap-1.5 text-[11px] font-bold text-red-700">
          <AlertCircle size={14} className="shrink-0" />
          <span>{displayError}</span>
        </div>
      )}

      <MapPinModal
        isOpen={isMapOpen}
        onClose={() => setIsMapOpen(false)}
        onConfirm={handleMapConfirm}
        initialLocation={isSelected ? value : null}
        title={mapTitle}
      />
    </div>
  );
}
