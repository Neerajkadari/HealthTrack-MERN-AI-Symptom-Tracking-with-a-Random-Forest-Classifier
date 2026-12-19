/**
 * format.js
 * -----------------------------------------------------------------------------
 * Purpose: turn ISO date strings from the API into the words people read.
 *
 * The API always sends UTC ISO strings. Everything here renders in the browser's
 * own time zone, so the same record shows the right local time to each person.
 */

/** "12 Dec 2026" */
export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "9:05 PM" */
export function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "12 Dec 2026, 9:05 PM" */
export function formatDateTime(iso) {
  if (!iso) return '—';
  return `${formatDate(iso)}, ${formatTime(iso)}`;
}

/** "3 days ago", "just now" */
export function formatRelative(iso) {
  if (!iso) return '—';
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return formatDate(iso);
}

/** "prefer_not_to_say" -> "prefer not to say" (the stored value is not for display). */
export function formatGender(value) {
  if (!value) return null;
  return String(value).replace(/_/g, ' ');
}

/** 0.72 -> "72%" */
export function formatPercent(value) {
  if (value === null || value === undefined) return '—';
  return `${Math.round(value * 100)}%`;
}
