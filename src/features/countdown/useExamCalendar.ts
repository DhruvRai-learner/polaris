import { useEffect, useMemo, useState } from 'react';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { examCalendar } from '@/domain/exam-dates';
import { toLegacyExamId } from '@/domain/exam-tracks';
import type { TrackWorkspaceState } from '@/domain/types';

// Each caller already subscribes to its workspace. Also refresh the date when a
// tab crosses local midnight or a sleeping device returns to Polaris.
export function useExamCalendar(workspace: TrackWorkspaceState) {
  const [today, setToday] = useState(() => getLocalTodayDate());
  useEffect(() => {
    const refresh = () => setToday(getLocalTodayDate());
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(refresh, midnight.getTime() - Date.now());
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [today]);

  return useMemo(() => {
    const targets = Object.fromEntries(workspace.selectedTracks.map(exam =>
      [exam, storageAdapter.getTarget(toLegacyExamId(exam)) ?? storageAdapter.getTarget(exam)]));
    const calendar = examCalendar(workspace, today, targets);
    return { ...calendar, today, gate: targets['gate-ec'],
      planningWorkspace: { ...workspace, milestones: calendar.upcoming } };
  }, [workspace, today]);
}
