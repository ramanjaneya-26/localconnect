/**
 * Availability & Weekend Auto-Detection Utilities (India: Saturday + Sunday = Weekend)
 */

export const AVAILABILITY_OPTIONS = [
  { value: 'IMMEDIATE', label: 'Immediate' },
  { value: 'WEEKENDS_ONLY', label: 'Weekends Only' },
  { value: 'FULL_WEEK', label: 'Full Week' },
  { value: 'FLEXIBLE', label: 'Flexible' }
];

export const WORK_SCHEDULE_OPTIONS = [
  { value: 'SPECIFIC_DATE', label: 'Specific Date' },
  { value: 'WEEKDAYS_ONLY', label: 'Weekdays Only (Mon-Fri)' },
  { value: 'WEEKENDS_ONLY', label: 'Weekends Only (Sat-Sun)' },
  { value: 'FULL_WEEK', label: 'Full Week (Mon-Sun)' }
];

export function normalizeAvailability(val) {
  const raw = String(val || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (raw === 'WEEKENDS_ONLY' || raw === 'WEEKEND_ONLY' || raw === 'WEEKENDS') return 'WEEKENDS_ONLY';
  if (raw === 'FULL_WEEK' || raw === 'FULLWEEK') return 'FULL_WEEK';
  if (raw === 'FLEXIBLE') return 'FLEXIBLE';
  return 'IMMEDIATE';
}

export function formatAvailabilityLabel(val) {
  const norm = normalizeAvailability(val);
  const found = AVAILABILITY_OPTIONS.find((o) => o.value === norm);
  return found ? found.label : 'Immediate';
}

/**
 * Parse YYYY-MM-DD in local time (avoids UTC midnight day-shift bugs)
 */
export function parseLocalDate(dateStr) {
  const raw = String(dateStr || '').trim();
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Returns true if dateStr falls on Saturday (6) or Sunday (0), false for Mon-Fri, null if invalid.
 */
export function isWeekendDate(dateStr) {
  const dt = parseLocalDate(dateStr);
  if (!dt) return null;
  const day = dt.getDay();
  return day === 0 || day === 6;
}

export function getDayName(dateStr) {
  const dt = parseLocalDate(dateStr);
  if (!dt) return '';
  return dt.toLocaleDateString('en-IN', { weekday: 'long' });
}

export function toYyyyMmDd(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Auto-suggest next upcoming Saturday & Sunday dates
 */
export function getNextWeekendDates(count = 4) {
  const results = [];
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  while (results.length < count) {
    const day = cursor.getDay();
    if (day === 6 || day === 0) {
      const iso = toYyyyMmDd(cursor);
      const label = cursor.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      results.push({ date: iso, label, isWeekend: true });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return results;
}

/**
 * Determine if a job is a Weekend job (Saturday / Sunday)
 */
export function isJobWeekend(job) {
  if (!job) return false;
  const sched = String(job.workSchedule || '').toUpperCase();
  if (sched === 'WEEKENDS_ONLY' || sched === 'FULL_WEEK') return true;
  if (sched === 'WEEKDAYS_ONLY') return false;

  const dateVal = job.date || job.workDate;
  const dateCheck = isWeekendDate(dateVal);
  if (dateCheck !== null) return dateCheck;

  if (typeof job.isWeekend === 'boolean') return job.isWeekend;
  return false;
}

/**
 * Auto-filter job against worker availability
 */
export function doesJobMatchWorkerAvailability(job, workerAvailability) {
  const norm = normalizeAvailability(workerAvailability);
  if (norm === 'WEEKENDS_ONLY') {
    return isJobWeekend(job);
  }
  if (norm === 'IMMEDIATE') {
    const dateVal = job.date || job.workDate;
    const dt = parseLocalDate(dateVal);
    if (!dt) return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return dt.getTime() >= today.getTime();
  }
  // FULL_WEEK and FLEXIBLE show all jobs
  return true;
}

/**
 * Check if a worker's availability matches a job's schedule/date (for employer search & notifications)
 */
export function doesWorkerMatchJobSchedule(workerAvailability, job) {
  const norm = normalizeAvailability(workerAvailability);
  if (norm === 'WEEKENDS_ONLY') {
    return isJobWeekend(job);
  }
  return true;
}
