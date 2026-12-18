import gate from '../../content/exams/gate-ece.json';
import { isValidCalendarDate } from './days-remaining';
import type { ExamTarget, ExamTrackId, StudyMilestone, TrackWorkspaceState } from './types';

// Published dates checked on 19 Dec 2026. The notice links live in content/exam-tracks.json.
export const gatePaper = { ...gate.defaultTarget, source: 'official' } as const;

interface PublishedExam {
  label: string;
  date: string;
  endDate?: string;
  tentative?: boolean;
}

const timetable: Record<ExamTrackId, PublishedExam[]> = {
  'gate-ec': [{ label: gatePaper.label, date: gatePaper.date, tentative: true }],
  'upsc-ese': [
    { label: 'UPSC ESE Prelims', date: '2027-01-31' },
    { label: 'UPSC ESE Mains', date: '2027-06-18' },
  ],
  barc: [{ label: 'BARC CBT window', date: '2027-03-13', endDate: '2027-03-14', tentative: true }],
  'rrb-je': [],
  'ssc-telecom': [],
  'isro-sc': [],
  'drdo-b': [],
};

export type CalendarEntry = StudyMilestone & {
  published?: PublishedExam;
  fromTarget?: boolean;
};

export function calendarDateLabel(entry: CalendarEntry): string {
  const { date, endDate, tentative } = entry.published ?? { date: entry.date };
  const format = (iso: string, short = false) =>
    new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', short
      ? { day: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  const range = endDate ? format(date, date.slice(0, 7) === endDate.slice(0, 7)) + '–' + format(endDate) : format(date);
  return range + (tentative ? ' · Tentative' : '');
}

// Keep derived dates out of editable milestones, exports and sync. An exam override
// replaces only that track's default. A mock is independent of the exam date.
export function examCalendar(
  workspace: Pick<TrackWorkspaceState, 'primaryExam' | 'selectedTracks' | 'milestones'>,
  today: string,
  targets: Partial<Record<ExamTrackId, ExamTarget | null>>,
) {
  const { selectedTracks, primaryExam } = workspace;
  const active = primaryExam ?? (selectedTracks.length === 1 ? selectedTracks[0] : undefined);
  const upcoming: CalendarEntry[] = workspace.milestones.filter(item =>
    selectedTracks.includes(item.exam) && item.date >= today && isValidCalendarDate(item.date));
  for (const exam of selectedTracks) {
    if (upcoming.some(item => item.exam === exam && item.kind === 'exam')) continue;
    // Older backups stored user dates by exam ID before milestones existed.
    const saved = targets[exam];
    if (saved && (saved.paperDay || saved.source === 'student' ||
        (exam === 'gate-ec' && saved.date !== gatePaper.date))) {
      const date = saved.paperDay || saved.date;
      if (date >= today && isValidCalendarDate(date)) {
        upcoming.push({ id: 'target:' + exam, at: saved.updatedAt, exam, kind: 'exam',
          date, label: saved.paperDay && exam === 'gate-ec' ? 'GATE EC paper day' : saved.label, fromTarget: true });
        continue;
      }
      if (exam === 'gate-ec') continue;
    }
    for (const published of timetable[exam]) {
      if ((published.endDate ?? published.date) < today) continue;
      // A window still counts on its last day without assigning a personal sitting.
      const date = published.date < today ? today : published.date;
      upcoming.push({ id: 'schedule:' + exam + ':' + published.date, at: '', exam, kind: 'exam',
        label: published.label, date, published });
    }
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date) ||
    Number(b.kind === 'mock') - Number(a.kind === 'mock') || a.at.localeCompare(b.at));
  const target = upcoming.find(item => item.exam === active && item.kind === 'exam');
  return { active, target, upcoming };
}
