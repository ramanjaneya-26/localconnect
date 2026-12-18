/**
 * Exact Location & Geocoding Utilities for LocalConnect
 * All locations must carry exact latitude & longitude coordinates.
 */

export const BENGALURU_CENTER = {
  latitude: 12.9716,
  longitude: 77.5946
};

export function isOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function hasValidCoords(loc) {
  if (!loc || typeof loc !== 'object') return false;
  const lat = Number(loc.latitude ?? loc.lat);
  const lng = Number(loc.longitude ?? loc.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) > 0.001 &&
    Math.abs(lng) > 0.001 &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function formatCoords(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return '';
  return `${nLat.toFixed(6)}, ${nLng.toFixed(6)}`;
}

/**
 * Parse Nominatim reverse-geocode JSON into { fullAddress, area, city, pincode, address }
 */
function parseNominatimAddress(data, lat, lng) {
  const addr = data?.address || {};
  const houseOrRoad = [addr.house_number, addr.building, addr.amenity, addr.road]
    .filter(Boolean)
    .join(', ');
  const area =
    addr.suburb ||
    addr.neighbourhood ||
    addr.quarter ||
    addr.residential ||
    addr.village ||
    addr.town ||
    addr.city_district ||
    '';
  const city = addr.city || addr.town || addr.state_district || addr.county || 'Bengaluru';
  const pincode = addr.postcode || '';

  const parts = [houseOrRoad, area, city, addr.state, pincode].filter(Boolean);
  const fullAddress =
    data?.display_name ||
    (parts.length > 0 ? parts.join(', ') : `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`);

  const shortParts = [area || houseOrRoad, city].filter(Boolean);
  const shortAddress = shortParts.length > 0 ? shortParts.join(', ') : fullAddress;

  return {
    latitude: Number(lat),
    longitude: Number(lng),
    fullAddress,
    area: area || houseOrRoad || city,
    city,
    pincode,
    address: shortAddress
  };
}

/**
 * Reverse geocode lat/lng using OpenStreetMap Nominatim
 */
export async function reverseGeocodeCoords(lat, lng, lang = 'en') {
  if (!isOnline()) {
    throw new Error('No internet connection. Please connect to the internet to fetch location details.');
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  const langParam = lang === 'kn' ? 'kn' : 'en';
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    nLat
  )}&lon=${encodeURIComponent(nLng)}&addressdetails=1&zoom=18&accept-language=${langParam}&language=${langParam}`;

  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'Accept-Language': langParam
    }
  });
  if (!res.ok) {
    throw new Error('Unable to fetch address for this pin. Please try again.');
  }
  const data = await res.json();
  return { ...parseNominatimAddress(data, nLat, nLng), lang: langParam };
}

/**
 * Search places by name/address (Places Autocomplete via Nominatim, biased to Bengaluru / India)
 */
export async function searchPlacesAutocomplete(query, lang = 'en') {
  const q = String(query || '').trim();
  if (!q || q.length < 2) return [];
  if (!isOnline()) {
    throw new Error('No internet connection. Cannot search places offline.');
  }

  const langParam = lang === 'kn' ? 'kn' : 'en';
  // Bias towards India and Bengaluru viewbox while still allowing any Indian place
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
    q
  )}&countrycodes=in&addressdetails=1&limit=6&viewbox=77.35,13.20,77.85,12.75&accept-language=${langParam}&language=${langParam}`;

  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'Accept-Language': langParam
    }
  });
  if (!res.ok) {
    throw new Error('Place search failed. Please check your internet connection.');
  }
  const items = await res.json();
  if (!Array.isArray(items)) return [];

  return items.map((item) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const parsed = parseNominatimAddress(item, lat, lng);
    return {
      placeId: item.place_id,
      displayName: item.display_name,
      ...parsed
    };
  });
}

/**
 * Get device GPS coordinates as a Promise
 */
export function getDeviceCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('GPS is not supported on this device. Please use "Set from Maps".'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude
        });
      },
      (err) => {
        if (err?.code === 1) {
          reject(new Error('GPS permission denied. Please tap "Set from Maps" to pick your exact location.'));
        } else {
          reject(new Error('Could not detect GPS location. Please tap "Set from Maps" to pick your exact location.'));
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  });
}

/**
 * Open Google Maps to exact lat/lng pin
 */
export function openGoogleMapsAtCoords(lat, lng, fallbackText = '') {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (Number.isFinite(nLat) && Number.isFinite(nLng) && Math.abs(nLat) > 0.001 && Math.abs(nLng) > 0.001) {
    const url = `https://www.google.com/maps/search/?api=1&query=${nLat},${nLng}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  const trimmed = String(fallbackText || '').trim();
  if (!trimmed) return;
  const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Open Google Maps Directions to exact lat/lng pin
 */
export function openGoogleMapsDirections(lat, lng, fallbackText = '') {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (Number.isFinite(nLat) && Number.isFinite(nLng) && Math.abs(nLat) > 0.001 && Math.abs(nLng) > 0.001) {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${nLat},${nLng}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  const trimmed = String(fallbackText || '').trim();
  if (!trimmed) return;
  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trimmed)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}
