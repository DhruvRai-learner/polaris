import type { ExamTrackId, TrackWorkspaceState } from './types';
import {practiceForTopic} from './exam-tracks';

export function masteryFor(workspace: TrackWorkspaceState, exam: ExamTrackId, topic: string) {
  const theory = workspace.studyStates.get(topic) === 'Studied';
  const dates = new Set((workspace.revisionStacks.get(topic) ?? [])
    .map(r => r.date).filter(d => d && /^\d{4}-\d{2}-\d{2}$/.test(d)));
  const practice = workspace.practice
    .filter(p => p.exam === exam && !p.isRetry && p.date)
    .map(p=>practiceForTopic(p,topic)).filter(p=>p!==undefined)
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  let total = 0, correct = 0;
  for (const entry of practice) {
    // Old built-in logs used the attempted count even for unverified keys.
    if (!entry.source && entry.type === 'Attempt' && /^(Built-in GATE|Topic PYQs|GATE ECE 2024)/.test(entry.label)) continue;
    const scored = entry.scored ?? entry.count;
    if (entry.correct === undefined || scored <= 0 || scored > entry.count || entry.correct > scored) continue;
    total += scored;
    correct += entry.correct;
    if (total >= 40) break;
  }
  const qualifies = theory && dates.size >= 3 && total >= 40 && correct * 10 >= total * 9;
  const decision = workspace.mastery?.get(exam + '/' + topic) ?? 'auto';
  const mastered = decision === 'accepted' || decision === 'manual';
  const gaps = [
    ...(!theory ? ['Finish theory'] : []),
    ...(dates.size < 3 ? [(3 - dates.size) + ' more revision ' + (dates.size === 2 ? 'day' : 'days')] : []),
    ...(total < 40 ? [(40 - total) + ' more scored questions'] :
      correct * 10 < total * 9 ? ['Reach 90% accuracy'] : []),
  ];
  return { theory, days: dates.size, total, correct, qualifies, decision, mastered,
    recommended: qualifies && decision === 'auto', gaps };
}
