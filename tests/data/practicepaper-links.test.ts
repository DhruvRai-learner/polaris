import { describe, expect, it } from 'vitest';
import { contentLoader } from '@/data/content/loader';
import {
  getPracticePaperSubjectUrl,
  PRACTICEPAPER_HUB,
  PRACTICEPAPER_SUBJECT_URLS,
} from '@/data/content/practicepaper-links';

describe('practicepaper-links', () => {
  it('maps syllabus subjects to valid practicepaper.in URLs', () => {
    const syllabus = contentLoader.getSyllabus('gate-ece');
    const subjects = syllabus?.subjects ?? [];
    expect(subjects.length).toBeGreaterThan(0);
    for (const sub of subjects) {
      const url = PRACTICEPAPER_SUBJECT_URLS[sub.id];
      if (url) {
        expect(url.startsWith('https://practicepaper.in/')).toBe(true);
        expect(getPracticePaperSubjectUrl(sub.id)).toBe(url);
      }
    }
  });

  it('falls back to the topic-wise GATE EC hub when subject is omitted or unknown', () => {
    expect(getPracticePaperSubjectUrl('')).toBe(PRACTICEPAPER_HUB.topicWise);
    expect(getPracticePaperSubjectUrl(null)).toBe(PRACTICEPAPER_HUB.topicWise);
    expect(getPracticePaperSubjectUrl('unknown-subject')).toBe(PRACTICEPAPER_HUB.topicWise);
  });
});
