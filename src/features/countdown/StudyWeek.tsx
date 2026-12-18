import { useState } from 'react';
import { ActivityCalendar } from '@/ui/StudyInsights';
import { addDaysToIsoDate, weekdayOfIsoDate } from '@/domain/study-planner';
import type { TrackWorkspaceState } from '@/domain/types';

export function StudyWeek({ today, workspace }: { today: string; workspace: TrackWorkspaceState }) {
  const [calendar, showCalendar] = useState(false);
  const start = addDaysToIsoDate(today, -weekdayOfIsoDate(today));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysToIsoDate(start, i);
    const day = new Date(date + 'T12:00:00');
    const minutes = workspace.studySessions.reduce((sum, session) =>
      sum + (session.date === date && date <= today ? session.minutes : 0), 0);
    const schedule = [...workspace.availabilityHistory].reverse()
      .find(version => version.effectiveFrom <= date && version.at);
    const booked = workspace.bookings.some(b => b.date === date && ['confirmed', 'completed', 'missed'].includes(b.status));
    const scheduled = booked || Boolean(schedule?.availability[weekdayOfIsoDate(date)]);
    const status = minutes ? minutes + ' min' : scheduled ? (date > today ? 'Planned' : '0 min') : schedule ? 'Rest' : 'No plan';
    return { date, label: day.toLocaleDateString('en', { weekday: 'short' }), minutes, status };
  });
  const total = days.reduce((sum, day) => sum + day.minutes, 0);
  const max = Math.max(1, ...days.map(day => day.minutes));
  return (
    <section className="study-week" aria-label="Weekly study activity">
      <header><div><span className="today-kicker">Study activity</span><h2>{calendar ? 'Last 28 days' : 'This week'}</h2></div>
        <div className="week-controls">{!calendar && <p><strong>{total}</strong> min logged</p>}
          <button className="hy-button" aria-pressed={calendar} onClick={() => showCalendar(!calendar)}>{calendar ? 'Week view' : '28 days'}</button>
        </div></header>
      {calendar ? <ActivityCalendar workspace={workspace} today={today}/> : <>
      <ul className="week-bars">{days.map(day => (
        <li key={day.date} aria-current={day.date === today ? 'date' : undefined}>
          <div className="week-bar-track" aria-hidden="true">{day.minutes > 0 &&
            <span style={{ height: (day.minutes / max * 100) + '%' }} />}</div>
          <strong>{day.label}</strong><small>{day.status}</small>
        </li>
      ))}</ul>
      {!total && <p className="week-empty">Your first logged session this week will appear here.</p>}
      </>}
    </section>
  );
}
