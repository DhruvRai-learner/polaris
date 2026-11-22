export {
  daysRemaining,
  getLocalTodayDate,
  getLocalDateString,
  isValidCalendarDate,
} from './days-remaining';
import { daysRemaining, isValidCalendarDate } from './days-remaining';

export interface ExamTargetRecord {
  date: string | null;
  label: string;
  source: 'official' | 'student';
  paperDay?: string | null;
  updatedAt: string;
}

export interface CountdownResult {
  days: number;
  displayText: string;
  effectiveDate: string;
  isPaperDay: boolean;
}

export function formatCountdownLabel(days: number): string {
  if (days === 0) return 'Today';
  if (days < 0) return 'Passed';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}

export function resolveCountdown(
  target: ExamTargetRecord | null,
  todayLocal: string,
): CountdownResult | null {
  if (!target) return null;
  const hasPaperDay = Boolean(target.paperDay && isValidCalendarDate(target.paperDay));
  const effectiveDate = hasPaperDay ? (target.paperDay as string) : target.date;
  if (!effectiveDate || !isValidCalendarDate(effectiveDate)) {
    return null;
  }
  const days = daysRemaining(todayLocal, effectiveDate);
  return {
    days,
    displayText: formatCountdownLabel(days),
    effectiveDate,
    isPaperDay: hasPaperDay,
  };
}
