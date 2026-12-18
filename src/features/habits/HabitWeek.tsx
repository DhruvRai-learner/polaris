import { useMemo } from 'react';
import { evaluateHabitDay, EVERY_DAY_WEEKDAYS, WEEKDAY_SHORT_LABELS } from '@/domain/habits';
import { addDaysToIsoDate, weekdayOfIsoDate } from '@/domain/study-planner';
import type { TrackWorkspaceState } from '@/domain/types';
import './HabitWeek.css';

interface HabitWeekProps {
  workspace: TrackWorkspaceState;
  today: string;
  selectedDate?: string;
  onSelect?: (date: string) => void;
}

export function HabitWeek({ workspace, today, selectedDate, onSelect }: HabitWeekProps) {
  const anchor = selectedDate ?? today;
  const sunday = addDaysToIsoDate(anchor, -weekdayOfIsoDate(anchor));
  const days = useMemo(() => EVERY_DAY_WEEKDAYS.map((index) => {
    const weekday = WEEKDAY_SHORT_LABELS[index];
    const date = addDaysToIsoDate(sunday, index);
    let due = 0;
    let complete = 0;
    for (const habit of workspace.habits.values()) {
      const evaluation = evaluateHabitDay(habit, workspace, date);
      if (evaluation.due) {
        due++;
        if (evaluation.completed) complete++;
      }
    }
    const percent = due && date <= today ? Math.round(100 * complete / due) : null;
    const value = percent !== null ? percent + '%' : due ? 'Due' : 'Rest';
    const detail = !due ? 'No habits scheduled' : date > today
      ? due + ' scheduled' : complete + ' of ' + due + ' complete';
    return { date, weekday, percent, value, detail };
  }), [workspace, sunday, today]);

  return (
    <figure className="habit-week">
      <figcaption>Weekly habit completion</figcaption>
      <ol className={onSelect ? 'habit-week-strip habit-week-picker' : 'habit-week-strip'}>
        {days.map(({ date, weekday, value, percent, detail }) => {
          const name = weekday + ' ' + date.slice(5) + ', ' + detail;
          const dateLabel = (
            <span className="habit-week-date">
              <span>{weekday}</span>
              <time dateTime={date} aria-current={date === today ? 'date' : undefined}>
                {Number(date.slice(-2))}
              </time>
            </span>
          );
          return (
            <li key={date} title={date + ' · ' + detail}>
              <span className="habit-week-track" aria-hidden="true">
                <span style={{ height: (percent ?? 0) + '%' }} />
              </span>
              <span className="habit-week-value">{value}</span>
              {onSelect ? (
                <button type="button" disabled={date > today} aria-label={name}
                  aria-pressed={date === selectedDate} onClick={() => onSelect(date)}>
                  {dateLabel}
                </button>
              ) : (
                <span aria-label={name} role="group">{dateLabel}</span>
              )}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
