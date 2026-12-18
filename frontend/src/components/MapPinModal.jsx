import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Search,
  Navigation,
  X,
  Check,
  RefreshCw,
  AlertCircle,
  WifiOff
} from 'lucide-react';
import {
  BENGALURU_CENTER,
  hasValidCoords,
  isOnline,
  reverseGeocodeCoords,
  searchPlacesAutocomplete,
  getDeviceCurrentPosition
} from '../utils/locationUtils';
import { useLanguage } from '../context/LanguageContext';

export function MapPinModal({
  isOpen,
  onClose,
  onConfirm,
  initialLocation = null,
  title = 'Set Exact Location on Maps'
}) {
  const { currentLang } = useLanguage();
  const geoLang = currentLang === 'kn' ? 'kn' : 'en';
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const reverseTimerRef = useRef(null);
  const searchTimerRef = useRef(null);

  const [online, setOnline] = useState(isOnline());
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [isDragging, setIsDragging] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);

  const [pinData, setPinData] = useState({
    latitude: BENGALURU_CENTER.latitude,
    longitude: BENGALURU_CENTER.longitude,
    fullAddress: '',
    area: '',
    city: 'Bengaluru',
    pincode: '',
    address: ''
  });

  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const performReverseGeocode = useCallback(async (lat, lng) => {
    if (!isOnline()) {
      setOnline(false);
      setGeoError('No internet connection. Please connect to the internet to select your location.');
      return;
    }
    setResolvingAddress(true);
    setGeoError('');
    try {
      const resolved = await reverseGeocodeCoords(lat, lng, geoLang);
      setPinData(resolved);
    } catch (err) {
      setGeoError(err?.message || 'Unable to fetch address for this pin. Check internet connection.');
      setPinData((prev) => ({
        ...prev,
        latitude: Number(lat),
        longitude: Number(lng)
      }));
    } finally {
      setResolvingAddress(false);
    }
  }, [geoLang]);

  // Initialize Leaflet map when modal opens
  useEffect(() => {
    if (!isOpen) return;

    setOnline(isOnline());
    setSearchQuery('');
    setSearchResults([]);
    setSearchError('');
    setGeoError('');

    let startLat = BENGALURU_CENTER.latitude;
    let startLng = BENGALURU_CENTER.longitude;

    if (hasValidCoords(initialLocation)) {
      startLat = Number(initialLocation.latitude ?? initialLocation.lat);
      startLng = Number(initialLocation.longitude ?? initialLocation.lng);
    }

    const container = mapContainerRef.current;
    if (!container) return;

    // Clean up any previous map instance
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(container, {
      center: [startLat, startLng],
      zoom: 16,
      zoomControl: false,
      attributionControl: true
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    map.on('movestart', () => {
      setIsDragging(true);
    });

    map.on('moveend', () => {
      setIsDragging(false);
      const center = map.getCenter();
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      reverseTimerRef.current = setTimeout(() => {
        performReverseGeocode(center.lat, center.lng);
      }, 280);
    });

    map.on('click', (e) => {
      map.panTo(e.latlng, { animate: true });
    });

    mapInstanceRef.current = map;

    // Fix Leaflet tile rendering after modal mount
    setTimeout(() => {
      map.invalidateSize();
    }, 120);

    // If no initialLocation provided, try centering on user's current GPS, else Bengaluru
    if (!hasValidCoords(initialLocation)) {
      getDeviceCurrentPosition()
        .then((coords) => {
          if (mapInstanceRef.current) {
            mapInstanceRef.current.setView([coords.latitude, coords.longitude], 17);
            performReverseGeocode(coords.latitude, coords.longitude);
          }
        })
        .catch(() => {
          // GPS denied or unavailable: stay centered on Bengaluru, India
          performReverseGeocode(startLat, startLng);
        });
    } else {
      performReverseGeocode(startLat, startLng);
    }

    return () => {
      if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [isOpen, initialLocation, performReverseGeocode]);

  // Debounced Places Autocomplete search
  const handleSearchInputChange = (val) => {
    setSearchQuery(val);
    setSearchError('');
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    const trimmed = val.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }

    searchTimerRef.current = setTimeout(async () => {
      if (!isOnline()) {
        setSearchError('No internet connection. Cannot search places.');
        return;
      }
      setSearching(true);
      try {
        const results = await searchPlacesAutocomplete(trimmed, geoLang);
        setSearchResults(results);
        if (results.length === 0) {
          setSearchError('No matching places found. Try a street, landmark, or area name.');
        }
      } catch (err) {
        setSearchError(err?.message || 'Place search failed.');
      } finally {
        setSearching(false);
      }
    }, 380);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    if (!isOnline()) {
      setSearchError('No internet connection. Cannot search places.');
      return;
    }
    setSearching(true);
    setSearchError('');
    try {
      const results = await searchPlacesAutocomplete(trimmed);
      setSearchResults(results);
      if (results.length === 0) {
        setSearchError('No matching places found.');
      } else if (results.length === 1) {
        handleSelectSuggestion(results[0]);
      }
    } catch (err) {
      setSearchError(err?.message || 'Place search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSuggestion = (item) => {
    setSearchResults([]);
    setSearchQuery(item.address || item.displayName || '');
    setSearchError('');
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([item.latitude, item.longitude], 17, { animate: true });
    }
    setPinData({
      latitude: item.latitude,
      longitude: item.longitude,
      fullAddress: item.fullAddress || item.displayName,
      area: item.area || '',
      city: item.city || 'Bengaluru',
      pincode: item.pincode || '',
      address: item.address || item.displayName
    });
  };

  const handleRecenterGps = async () => {
    if (!isOnline()) {
      setGeoError('No internet connection. Please connect to the internet first.');
      return;
    }
    setGpsLoading(true);
    setGeoError('');
    try {
      const coords = await getDeviceCurrentPosition();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.setView([coords.latitude, coords.longitude], 17, { animate: true });
      }
      await performReverseGeocode(coords.latitude, coords.longitude);
    } catch (err) {
      setGeoError(err?.message || 'GPS unavailable. Please drag the map to pick your exact location.');
    } finally {
      setGpsLoading(false);
    }
  };

  const handleConfirm = () => {
    if (!online || !isOnline()) {
      setGeoError('No internet connection. Please connect to the internet to confirm location.');
      return;
    }
    if (!hasValidCoords(pinData)) {
      setGeoError('Please select exact location from Maps.');
      return;
    }
    onConfirm({
      ...pinData,
      source: 'map_pin'
    });
  };

  if (!isOpen) return null;

  const canConfirm = online && !resolvingAddress && !geoError && hasValidCoords(pinData);

  return (
    <div
      className="fixed inset-0 z-[100] bg-white flex flex-col animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Top Bar + Places Search */}
      <div className="bg-slate-900 text-white px-3 pt-3 pb-3 shadow-md z-20 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MapPin size={18} className="text-red-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-black text-sm truncate">{title}</h3>
              <p className="text-[10px] text-slate-300 truncate">
                Drag map or search to pin exact house, shop, site, or gate
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-white shrink-0"
            aria-label="Cancel map selection"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search Bar (Places Autocomplete) */}
        <form onSubmit={handleSearchSubmit} className="relative">
          <div className="flex items-center bg-white rounded-xl overflow-hidden shadow-sm border border-slate-300">
            <Search size={16} className="text-slate-400 ml-3 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchInputChange(e.target.value)}
              placeholder="Search place, landmark, road (e.g. MG Road Bengaluru)..."
              className="w-full px-2.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 outline-none bg-transparent"
              data-testid="map-search-input"
            />
            {searching && <RefreshCw size={15} className="animate-spin text-blue-600 mr-2 shrink-0" />}
            {searchQuery && !searching && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchError('');
                }}
                className="p-2 text-slate-400 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Autocomplete Dropdown */}
          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-2xl border border-slate-200 max-h-56 overflow-y-auto z-50 divide-y divide-slate-100">
              {searchResults.map((item) => (
                <button
                  key={item.placeId}
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className="w-full text-left px-3 py-2.5 hover:bg-blue-50 flex items-start gap-2 transition-colors"
                >
                  <MapPin size={15} className="text-red-500 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{item.address}</p>
                    <p className="text-[11px] text-slate-500 line-clamp-2">{item.displayName}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {searchError && (
            <p className="text-[11px] font-bold text-amber-300 mt-1">{searchError}</p>
          )}
        </form>
      </div>

      {/* Offline Banner */}
      {!online && (
        <div className="bg-red-600 text-white px-4 py-2 text-xs font-bold flex items-center gap-2 z-20">
          <WifiOff size={15} className="shrink-0" />
          <span>No internet connection. Connect to the internet to pick an exact location.</span>
        </div>
      )}

      {/* Full-Screen Map Area with Center Pin */}
      <div className="relative flex-1 bg-slate-200">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Fixed Center Draggable Pin Indicator */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center -mt-9">
            <div
              className={`transition-transform duration-150 ${
                isDragging ? '-translate-y-2 scale-110' : 'translate-y-0 scale-100'
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-red-600 border-4 border-white shadow-xl flex items-center justify-center text-white">
                <MapPin size={20} strokeWidth={2.5} />
              </div>
            </div>
            <div
              className={`w-3 h-1.5 rounded-full bg-black/40 mt-0.5 transition-all ${
                isDragging ? 'scale-75 opacity-50' : 'scale-100 opacity-80'
              }`}
            />
          </div>
        </div>

        {/* Floating GPS Re-center Button */}
        <button
          type="button"
          onClick={handleRecenterGps}
          disabled={gpsLoading}
          className="absolute bottom-4 left-3 z-10 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 shadow-lg rounded-xl px-3 py-2 text-xs font-black flex items-center gap-1.5 active:scale-95 transition-all"
        >
          {gpsLoading ? (
            <RefreshCw size={15} className="animate-spin text-blue-600" />
          ) : (
            <Navigation size={15} className="text-blue-600" />
          )}
          <span>My GPS</span>
        </button>
      </div>

      {/* Bottom Reverse-Geocoded Address + Lat/Lng + Actions */}
      <div className="bg-white border-t border-slate-200 p-4 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] z-20 space-y-3">
        {geoError && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs font-bold text-red-700">
            <AlertCircle size={15} className="shrink-0" />
            <span>{geoError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
              Selected Pin Location
            </span>
            <span
              className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md"
              data-testid="map-pin-coords"
            >
              {Number(pinData.latitude).toFixed(6)}, {Number(pinData.longitude).toFixed(6)}
            </span>
          </div>

          {resolvingAddress ? (
            <div className="flex items-center gap-2 text-xs font-bold text-blue-600 py-2">
              <RefreshCw size={14} className="animate-spin" />
              <span>Fetching exact address...</span>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1">
              <p className="text-xs font-black text-slate-900 leading-snug" data-testid="map-pin-full-address">
                {pinData.fullAddress || 'Move map to select exact location'}
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 font-semibold">
                <span>
                  Area: <strong className="text-slate-900">{pinData.area || '—'}</strong>
                </span>
                <span>
                  City: <strong className="text-slate-900">{pinData.city || '—'}</strong>
                </span>
                <span>
                  Pincode: <strong className="text-slate-900">{pinData.pincode || '—'}</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="py-3 px-4 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-black text-xs sm:text-sm transition-all active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 disabled:text-slate-500 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-[0.98]"
            data-testid="confirm-map-location-btn"
          >
            <Check size={16} strokeWidth={3} />
            <span>Confirm This Location</span>
          </button>
        </div>
      </div>
    </div>
  );
}
