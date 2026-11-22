const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidCalendarDate(dateStr: string): boolean {
  const match = DATE_RE.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * Computes calendar days remaining between two YYYY-MM-DD date strings.
 * Using Date.UTC prevents daylight saving time or local timezone offset discrepancies.
 *
 * @param todayLocal - The student's current local date as "YYYY-MM-DD".
 * @param targetDate - The exam target date as "YYYY-MM-DD".
 * @returns Number of calendar days remaining (0 = today, >0 = future, <0 = passed).
 */
export function daysRemaining(todayLocal: string, targetDate: string): number {
  if (!todayLocal || !targetDate) {
    throw new Error('Both todayLocal and targetDate are required in YYYY-MM-DD format.');
  }

  const parts1 = todayLocal.split('-').map(Number);
  const parts2 = targetDate.split('-').map(Number);

  if (parts1.length !== 3 || parts2.length !== 3 || parts1.some(isNaN) || parts2.some(isNaN)) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }

  const [y1, m1, d1] = parts1 as [number, number, number];
  const [y2, m2, d2] = parts2 as [number, number, number];

  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);

  const MS_PER_DAY = 86_400_000;
  return Math.round((utc2 - utc1) / MS_PER_DAY);
}

/**
 * Returns the current date in the student's local timezone as "YYYY-MM-DD".
 * This prevents UTC-offset discrepancies where Indian Standard Time (UTC+05:30)
 * would otherwise drift by a day if using toISOString().split('T')[0].
 */
export function getLocalTodayDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalDateString(date: Date = new Date()): string {
  return getLocalTodayDate(date);
}


