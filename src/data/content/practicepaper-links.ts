/**
 * Verified PracticePaper.in links for GATE EC PYQs, syllabus, and handwritten notes.
 * Used as external PYQ destinations while local PYQ question banks are held.
 */
export const PRACTICEPAPER_HUB = {
  hub: 'https://practicepaper.in/gate-ec',
  topicWise: 'https://practicepaper.in/gate-ec/topic-wise-practice-of-gate-ec-previous-year-papers',
  subjectWise: 'https://practicepaper.in/gate-ec/gate-ec-subject-wise-questions',
  yearWise: 'https://practicepaper.in/gate-ec/gate-ec-year-wise-questions',
  syllabus: 'https://practicepaper.in/gate-ec/gate-ec-syllabus',
  notes: 'https://practicepaper.in/gate-ec/gate-notes-electronics-and-communications-ec',
} as const;

export const PRACTICEPAPER_SUBJECT_URLS: Readonly<Record<string, string>> = {
  networks: 'https://practicepaper.in/gate-ec/network-theory',
  'signals-and-systems': 'https://practicepaper.in/gate-ec/signals-and-systems',
  'control-systems': 'https://practicepaper.in/gate-ec/control-systems',
  'electronic-devices': 'https://practicepaper.in/gate-ec/electronic-devices',
  'analog-circuits': 'https://practicepaper.in/gate-ec/analog-circuits',
  communications: 'https://practicepaper.in/gate-ec/communication-systems',
  electromagnetics: 'https://practicepaper.in/gate-ec/electromagnetics',
  'digital-electronics': 'https://practicepaper.in/gate-ec/digital-circuits',
  'digital-circuits': 'https://practicepaper.in/gate-ec/digital-circuits',
  'general-aptitude': 'https://practicepaper.in/gate-cse/general-aptitude',
  'engineering-mathematics': 'https://practicepaper.in/gate-ec/engineering-mathematics',
  'computer-organisation-and-architecture': 'https://practicepaper.in/gate-ec/microprocessors',
  coa: 'https://practicepaper.in/gate-ec/microprocessors',
};

export function getPracticePaperSubjectUrl(subjectId: string | null | undefined): string {
  if (!subjectId) return PRACTICEPAPER_HUB.topicWise;
  return PRACTICEPAPER_SUBJECT_URLS[subjectId] ?? PRACTICEPAPER_HUB.topicWise;
}
