import { formatEraYear, MONTH_NAMES } from '../lib/timeline-utils';

export function formatDisplayDate(date: Date): string {
  if (!date || isNaN(date.getTime())) return '';
  const monthStr = MONTH_NAMES[date.getMonth()];
  return `${monthStr} ${formatEraYear(date.getFullYear())}`;
}
