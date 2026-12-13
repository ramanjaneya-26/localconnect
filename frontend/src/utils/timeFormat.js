/**
 * Format a single time string (e.g. "09:00", "19:30", "9:00 AM") into 12-hour format ("9:00 AM", "7:30 PM").
 */
export function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const raw = String(timeStr).trim();
  if (!raw) return '';

  // Already in 12-hour format (contains AM or PM)
  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    if (h === 0) h = 12;
    if (h > 12) h = h % 12 || 12;
    return `${h}:${ampmMatch[2]} ${ampmMatch[3].toUpperCase()}`;
  }

  // 24-hour format "HH:MM"
  const match24 = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const h24 = parseInt(match24[1], 10);
    const mins = match24[2];
    if (Number.isNaN(h24) || h24 < 0 || h24 > 23) return raw;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${mins} ${period}`;
  }

  return raw;
}

/**
 * Format a time range string (e.g. "09:00 - 19:30", "09:00 to 19:30") or start+end pair into "9:00 AM - 7:30 PM".
 */
export function formatTimeRange12h(startOrRange, endTime = null) {
  if (endTime !== null && endTime !== undefined) {
    const s = formatTime12h(startOrRange);
    const e = formatTime12h(endTime);
    if (s && e) return `${s} - ${e}`;
    return s || e || '';
  }

  const raw = String(startOrRange || '').trim();
  if (!raw) return '';

  const parts = raw.split(/\s*(?:-|to)\s*/i);
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${formatTime12h(parts[0])} - ${formatTime12h(parts[1])}`;
  }

  return formatTime12h(raw);
}
