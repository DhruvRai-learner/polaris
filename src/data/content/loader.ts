import type {
  Exam,
  ExamTracksCatalog,
  Mission,
  MotivationItem,
  Paper,
  Question,
  RevisionSheet,
  RevisionSheetId,
  SkillsConfig,
  Syllabus,
} from '@/domain/types';
import { REVISION_SHEET_ORDER } from '@/domain/revision-sheets';
import { RevisionSheetSchema } from './schemas';

import gateEceSyllabusRaw from '../../../content/syllabus/gate-ece.json';
import skillsConfigRaw from '../../../content/config/skills.json';
import gateEceExamRaw from '../../../content/exams/gate-ece.json';
import rrbJeExamRaw from '../../../content/exams/rrb-je-ece.json';
import sscJeExamRaw from '../../../content/exams/ssc-je.json';
import { getExamTracksCatalog } from './exam-tracks-catalog';
import motivationRaw from '../../../content/motivation.json';
import gateEc2024Raw from '../../../content/questions/gate-ece/gate-ec-2024.json';

// Eagerly glob all mission files
const missionModules = import.meta.glob<Record<string, unknown>>(
  '../../../content/missions/gate-ece/*.json',
  {
    eager: true,
  },
);

const missionsMap = new Map<string, Mission>();
for (const mod of Object.values(missionModules)) {
  const mission = (mod['default'] || mod) as unknown as Mission;
  if (mission && mission.id) {
    missionsMap.set(mission.id, mission);
  }
}

const revisionSheetModules = import.meta.glob<Record<string, unknown>>(
  '../../../content/revision-sheets/*.json',
  { eager: true },
);

const revisionSheetsMap = new Map<RevisionSheetId, RevisionSheet>();
for (const mod of Object.values(revisionSheetModules)) {
  const raw = (mod['default'] || mod) as unknown;
  const parsed = RevisionSheetSchema.safeParse(raw);
  if (parsed.success) {
    revisionSheetsMap.set(parsed.data.id, parsed.data);
  }
}

const orderedRevisionSheets: RevisionSheet[] = REVISION_SHEET_ORDER.map((id) =>
  revisionSheetsMap.get(id),
).filter((sheet): sheet is RevisionSheet => sheet !== undefined);

export function getRevisionSheets(): RevisionSheet[] {
  return [...orderedRevisionSheets];
}

export function getRevisionSheet(sheetId: string): RevisionSheet | null {
  return revisionSheetsMap.get(sheetId as RevisionSheetId) ?? null;
}

export const contentLoader = {
  getExams(): Exam[] {
    return [
      gateEceExamRaw as unknown as Exam,
      rrbJeExamRaw as unknown as Exam,
      sscJeExamRaw as unknown as Exam,
    ];
  },

  getExam(examId: string): Exam | null {
    const exams = this.getExams();
    return exams.find((e) => e.id === examId) ?? null;
  },

  getSyllabus(examId: string): Syllabus | null {
    if (examId === 'gate-ece') {
      return gateEceSyllabusRaw as unknown as Syllabus;
    }
    return null;
  },

  getSkillsConfig(): SkillsConfig {
    return skillsConfigRaw as unknown as SkillsConfig;
  },

  getMotivationItems(): MotivationItem[] {
    return motivationRaw as unknown as MotivationItem[];
  },

  getRandomMotivationLine(kind?: 'quote' | 'line'): MotivationItem {
    const items = this.getMotivationItems();
    const filtered = kind ? items.filter((i) => i.kind === kind) : items;
    if (filtered.length === 0) {
      return {
        id: 'fallback',
        kind: 'line',
        text: "Time is up. The topic is still here.",
        tone: 'direct',
        reviewStatus: 'reviewed',
      };
    }
    const idx = Math.floor(Math.random() * filtered.length);
    return filtered[idx] ?? filtered[0]!;
  },

  getPapers(examId: string): (Paper & { questions: Question[] })[] {
    // The private paper is excluded by default from both public dev and production builds.
    if (examId === 'gate-ece' && (import.meta.env.MODE === 'test' || import.meta.env.VITE_PUBLIC_GATE_2024 === 'approved')) {
      return [gateEc2024Raw as unknown as (Paper & { questions: Question[] })];
    }
    return [];
  },

  getPaper(paperId: string): (Paper & { questions: Question[] }) | null {
    const papers = this.getPapers('gate-ece');
    return papers.find((p) => p.id === paperId) ?? null;
  },

  getQuestionsForTopic(topicId: string): Question[] {
    const papers = this.getPapers('gate-ece');
    const questions: Question[] = [];
    for (const p of papers) {
      for (const q of p.questions) {
        if (q.topicId === topicId) {
          questions.push(q);
        }
      }
    }
    return questions;
  },

  getMission(topicId: string): Mission | null {
    return missionsMap.get(topicId) ?? null;
  },

  getAllMissions(): Mission[] {
    return Array.from(missionsMap.values());
  },

  getRevisionSheets(): RevisionSheet[] {
    return getRevisionSheets();
  },

  getRevisionSheet(sheetId: string): RevisionSheet | null {
    return getRevisionSheet(sheetId);
  },

  getExamTracksCatalog(): ExamTracksCatalog {
    return getExamTracksCatalog();
  },
};
