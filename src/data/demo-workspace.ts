import type { TrackStudyEvent } from '@/domain/types';
import { addDaysToIsoDate } from '@/domain/study-planner';

// Fictional study records, generated in memory relative to the preview day.
export function demoEvents(today: string): TrackStudyEvent[] {
  const changes: TrackStudyEvent['change'][] = [
    { kind: 'primary', exam: 'gate-ec' },
    { kind: 'milestone', exam: 'gate-ec', milestoneKind: 'exam', label: 'GATE EC', date: addDaysToIsoDate(today, 60) },
    { kind: 'milestone', exam: 'rrb-je', milestoneKind: 'mock', label: 'RRB JE mock', date: addDaysToIsoDate(today, 3) },
    { kind: 'study', topic: 'boolean', state: 'Studied' },
    ...[1,3,5].map(days => ({kind:'revision' as const,topic:'boolean',date:addDaysToIsoDate(today, -days)})),
    { kind:'practice', exam:'gate-ec', type:'Questions', topic:'boolean', stage:'', label:'Example workbook', date:today, count:40, correct:36 },
    { kind:'practice', exam:'rrb-je', type:'Questions', topic:'boolean', stage:'', label:'Example quiz', date:today, count:5, correct:3 },
    { kind:'studySession', label:'Example study session', date:today, minutes:75, topicId:'boolean' },
  ];
  return changes.map((change, i) => ({id:'demo-' + i, at:today + 'T00:00:' + String(i).padStart(2,'0') + '.000Z', change}));
}
