export type ExamStatus = 'active' | 'planned';
export type TargetSource = 'official' | 'student';

export interface ExamPattern {
  questions: number;
  minutes: number;
  sections?: {
    name: string;
    questions: number;
    marks: number;
  }[];
}

export interface ExamMarking {
  correct: number;
  negativeByMarks: Record<string, number>;
  negativeRuleNote?: string;
}

export interface Exam {
  id: string;
  name: string;
  branch: string;
  status: ExamStatus;
  pattern: ExamPattern;
  marking: ExamMarking;
  officialSource: {
    url: string;
    dateChecked: string;
  };
  defaultTarget: {
    date: string;
    label: string;
    source: TargetSource;
  };
}

export interface SubjectSourceTotals {
  sheet: string;
  row: number;
  totalLectures?: number;
  completedLectures?: number;
}

export interface Subject {
  id: string;
  examId: string;
  name: string;
  tier: string;
  weightageNote?: string;
  sourceTotals?: SubjectSourceTotals;
}

export interface Topic {
  id: string;
  subjectId: string;
  name: string;
  lectureTotal: number;
  order: number;
  sourceNote?: string;
}

export interface Syllabus {
  examId: string;
  subjects: Subject[];
  topics: Topic[];
}

export interface Paper {
  id: string;
  examId: string;
  title: string;
  year: number;
  shift?: number;
  durationMinutes: number;
  questionCount: number;
  source: string;
  contentVersion: string;
}

export type QuestionType = 'mcq' | 'msq' | 'nat';
export type AnswerStatus = 'verified' | 'source-key' | 'needs-review' | 'none';

export interface QuestionOption {
  label: string;
  text?: string;
  image?: string;
}

export interface QuestionAnswer {
  status: AnswerStatus;
  value?: string | number | string[] | null;
  verifiedBy?: string;
  verifiedOn?: string;
  contentHash?: string;
}

export interface Question {
  id: string;
  paperId: string;
  number: number;
  type: QuestionType;
  subjectId: string;
  topicId?: string | null;
  stem: string;
  options: QuestionOption[];
  answer: QuestionAnswer;
  marks: {
    correct: number;
    negative: number;
  };
  solution?: string;
  image?: string;
  imageAlt?: string;
  sourceRef?: {
    page?: number;
    note?: string;
  };
  reviewNotes?: string;
}

export type MissionReviewStatus = 'draft' | 'reviewed';

export interface MissionStudyStep {
  title: string;
  body: string;
  estimateMinutes: number;
}

export interface Mission {
  id: string;
  topicId: string;
  reviewStatus: MissionReviewStatus;
  why: string;
  scope: {
    in: string[];
    out: string[];
  };
  startHere: string;
  studySteps: MissionStudyStep[];
  practice: {
    topicId: string;
    questionCount: number;
    secondsPerQuestion: number;
  };
  outcome: string;
  test: {
    questionCount: number;
    secondsPerQuestion: number;
    passPercent: number;
  };
  source?: string;
  parMinutes: number;
}

export type MotivationKind = 'quote' | 'line';

export interface MotivationItem {
  id: string;
  kind: MotivationKind;
  text: string;
  author?: string;
  sourceUrl?: string;
  tone: string;
  reviewStatus: 'draft' | 'reviewed';
}

export interface SkillConfig {
  name: string;
  description: string;
  windowDays: number;
  eventKinds: string[];
  pointsPerEvent: Record<string, number>;
  levelThresholds: number[];
}

export type SkillsConfig = Record<string, SkillConfig>;

export interface SkillLevelInfo {
  level: number;
  points: number;
  pointsInLevel: number;
  pointsForNextLevel: number;
  progressPercent: number;
  rollingWindowDays: number;
}

export type SkillLevels = Record<string, SkillLevelInfo>;

export type UserTheme = 'system' | 'light' | 'dark';

export interface UserProfile {
  displayName: string;
  createdAt: string;
  theme: UserTheme;
  activeExamIds: string[];
  deletionRequested?: boolean;
  schemaVersion: number;
}

export interface ExamTarget {
  examId: string;
  date: string;
  label: string;
  source: TargetSource;
  paperDay?: string;
  updatedAt: string;
}

export type TopicProgressStatus = 'not-started' | 'in-progress' | 'mastered';
export type FormulaStatus = 'Pending' | 'In Progress' | 'Updated';

export interface TopicProgress {
  topicId: string;
  lecturesDone: number;
  revisions: {
    r1: boolean;
    r2: boolean;
    r3: boolean;
  };
  formulaStatus: FormulaStatus;
  confidence: number;
  status: TopicProgressStatus;
  notes: string;
  externalPyqAttempted: number;
  externalPyqCorrect: number;
  updatedAt: string;
}

export interface MockLogEntry {
  id: string;
  label: string;
  date: string;
  score: number;
  maxScore: number;
  minutes: number;
  sillyMistakes: number;
  conceptMistakes: number;
  action: string;
}

export type RunKind = 'mission' | 'free';
export type RunOutcome = 'beat' | 'met' | 'missed' | 'abandoned';
export type RunCredit = 'full' | 'none';

export interface Run {
  id: string;
  kind: RunKind;
  topicId?: string;
  taskLabel?: string;
  startedAt: string;
  deadlineAt: string;
  finishedAt?: string;
  limitMinutes: number;
  parMinutes?: number;
  outcome?: RunOutcome;
  credit?: RunCredit;
  studyChecklist?: Record<number, boolean>;
  practiceAttemptId?: string;
  testAttemptId?: string;
  awayMs: number;
}

export type AttemptMode = 'exam' | 'practice';

export interface QuestionResponse {
  questionId: string;
  response: string | number | string[] | null;
  timeSpentSeconds: number;
  markedForReview?: boolean;
}

export interface Attempt {
  id: string;
  examId: string;
  paperId?: string;
  topicId?: string;
  mode: AttemptMode;
  contentVersion: string;
  startedAt: string;
  submittedAt: string;
  answers: QuestionResponse[];
  scoredCount: number;
  scoredTotal: number;
  unscoredCount: number;
}

export interface AttemptScore {
  scoredTotal: number;
  maxScoredMarks: number;
  scoredCount: number;
  unscoredCount: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  questionResults: {
    questionId: string;
    isVerified: boolean;
    isCorrect: boolean;
    marksAwarded: number;
    userResponse: string | number | string[] | null;
  }[];
}

export type SkillEventKind =
  | 'question_answered'
  | 'run_started'
  | 'run_finished'
  | 'run_abandoned'
  | 'study_day'
  | 'mistake_retried'
  | 'comeback';

export type MistakeRootCause = 'conceptual_gap' | 'calculation_slip' | 'misread_trap';

export interface SkillEvent {
  id: string;
  kind: SkillEventKind;
  at: string;
  payload: Record<string, unknown>;
}

export type SprintTier = 'Tier 1' | 'Tier 2' | 'Tier 3' | 'Tier 4';
export type SprintStatus = 'Not Started' | 'In Progress' | 'Mastered';

export interface SprintTopic {
  day: number;
  tier: SprintTier;
  subject: string;
  topic: string;
  pp: boolean;
  done: number;
  total: number;
  att: number;
  cor: number;
  r1: boolean;
  r2: boolean;
  r3: boolean;
  formula: FormulaStatus;
  status: SprintStatus;
  note: string;
}

export type TestSeriesProvider = 'Made Easy' | 'NPTEL';
export type TestSeriesCategory =
  | 'Demo Test'
  | 'Topic-wise'
  | 'Subject-wise'
  | 'Full Subject'
  | 'Mock Test'
  | 'NPTEL Test'
  | 'Assigned Test';
export type TestSeriesStatus = 'Not Started' | 'In Progress' | 'Completed';

export interface TestSeriesEntry {
  id: string;
  title: string;
  series: TestSeriesProvider;
  priority: 'Primary' | 'Least Priority';
  category: TestSeriesCategory;
  mins: number;
  qs: number | null;
  maxMarks: number;
  availability: string;
  state: 'Active' | 'Upcoming';
  status: TestSeriesStatus;
  date: string;
  marks: number | null;
  timeTaken: number | null;
  silly: number;
  conceptual: number;
  action: string;
}

export type BlunderErrorType = 'Conceptual' | 'Silly' | 'Formula';
export type BlunderSource = 'topic' | 'test' | 'mock' | 'custom';

export interface BlunderEntry {
  id: string;
  source: BlunderSource;
  sourceId: string;
  subject: string;
  errorType: BlunderErrorType;
  title: string;
  note: string;
  resolved: boolean;
  canDelete: boolean;
  createdAt: string;
}

export interface ExamTrajectoryRecord {
  year: number;
  label: string;
  marks: number;
  maxMarks: number;
  score: number | null;
  air: string;
  totalCandidates: number | null;
  cutoff: number | null;
  targetGapLabel?: string;
}

export interface SubjectWeightageRecord {
  id: string;
  subject: string;
  tier: SprintTier;
  tenYearAvg: number;
  fiveYearAvg: number;
  w23: number;
  w24: number;
  w25: number;
}

export interface PolarisExportData {
  schemaVersion: number;
  exportedAt: string;
  profile: UserProfile;
  targets: Record<string, ExamTarget>;
  topicProgress: Record<string, TopicProgress>;
  mocks: MockLogEntry[];
  runs: Run[];
  attempts: Attempt[];
  events: SkillEvent[];
  lastExportedAt?: string;
  missedQuestionIds?: string[];
  sprintTopics?: SprintTopic[];
  testSeries?: TestSeriesEntry[];
  customBlunders?: BlunderEntry[];
  resolvedBlunderIds?: string[];
}
