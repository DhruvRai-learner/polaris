import type { ExamTracksCatalog } from '@/domain/types';
import examTracksRaw from '../../../content/exam-tracks.json';

export function getExamTracksCatalog(): ExamTracksCatalog {
  return examTracksRaw as unknown as ExamTracksCatalog;
}
