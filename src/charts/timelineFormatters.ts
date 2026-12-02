import { createAdaptiveTickFormatter, formatEraYear, MONTH_NAMES } from '../lib/timeline-utils';

export function formatDisplayDate(date: Date): string {
  if (!date || isNaN(date.getTime())) return '';
  const monthStr = MONTH_NAMES[date.getMonth()];
  return `${monthStr} ${formatEraYear(date.getFullYear())}`;
}

export function formatTimelineTick(
  d: Date | d3.NumberValue,
  domain?: [Date, Date],
  tickIntervalMs?: number
): string {
  const dateVal = d instanceof Date ? d : new Date(Number(d));
  if (isNaN(dateVal.getTime())) return '';

  let intervalMs = tickIntervalMs;
  if ((intervalMs === undefined || isNaN(intervalMs)) && domain && domain[0] && domain[1]) {
    const spanMs = Math.abs(domain[1].getTime() - domain[0].getTime());
    if (!isNaN(spanMs)) {
      intervalMs = spanMs / 6;
    }
  }

  if (!intervalMs || isNaN(intervalMs)) {
    return formatEraYear(dateVal.getFullYear());
  }

  const formatter = createAdaptiveTickFormatter(intervalMs);
  return formatter(dateVal);
}
