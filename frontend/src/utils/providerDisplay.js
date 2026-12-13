/**
 * Maps service categories/types to human profession titles.
 */
export function mapServiceToProfession(serviceType) {
  const raw = String(serviceType || '').trim();
  const lower = raw.toLowerCase();

  if (!lower) return 'Service Specialist';
  if (lower.includes('electric')) return 'Electrician';
  if (lower.includes('plumb')) return 'Plumber';
  if (lower.includes('clean')) return 'House Cleaner';
  if (lower.includes('carpent')) return 'Carpenter';
  if (lower.includes('paint')) return 'Painter';
  if (lower.includes('cater')) return 'Caterer';
  if (lower.includes('ac')) return 'AC Technician';
  if (lower.includes('appliance')) return 'Appliance Technician';
  if (lower.includes('repair')) return 'Repair Specialist';

  return raw
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

/**
 * Calculates distance in km using Haversine formula when both coordinates exist.
 * Returns null if coordinates are missing (never fabricates fake distance).
 */
export function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const nLat1 = Number(lat1);
  const nLng1 = Number(lng1);
  const nLat2 = Number(lat2);
  const nLng2 = Number(lng2);

  if (
    !Number.isFinite(nLat1) ||
    !Number.isFinite(nLng1) ||
    !Number.isFinite(nLat2) ||
    !Number.isFinite(nLng2) ||
    (nLat1 === 0 && nLng1 === 0) ||
    (nLat2 === 0 && nLng2 === 0)
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(nLat2 - nLat1);
  const dLon = toRad(nLng2 - nLng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(nLat1)) * Math.cos(toRad(nLat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const dist = R * c;
  return dist < 10 ? Math.round(dist * 10) / 10 : Math.round(dist);
}
