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
export type NoteTier = 'permanent' | 'literature' | 'mistake-trap' | 'rapid-revision';

export interface RecallPrompt {
  prompt: string;
  answer: string;
}

export interface SoiSummary {
  coreClaim: string;
  boundaryConditions: string;
  connectedConcepts: string[];
}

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
  noteTier?: NoteTier;
  feynmanIntuition?: string;
  trapNote?: string;
  recallPrompts?: RecallPrompt[];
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
  noteTier?: NoteTier;
  feynmanIntuition?: string;
  commonTraps?: string[];
  recallPrompts?: RecallPrompt[];
  soiSummary?: SoiSummary;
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

export type ThemeCategory = 'light' | 'dark' | 'study';

export type UserTheme =
  | 'system'
  | 'light'
  | 'dark'
  | 'swiss-tear-sheet'
  | 'vintage-engineering'
  | 'carbon-obsidian'
  | 'editorial-ivory'
  | 'bipolar-monochrome'
  | 'fountain-pen';

export type LayoutMode = 'hairline' | 'card';

export interface UserProfile {
  displayName: string;
  createdAt: string;
  theme: UserTheme;
  layoutMode?: LayoutMode;
  activeExamIds: string[];
  onboarding?: 'new' | 'review' | 'complete';
  reviewed?: string[];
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
  noteTier?: NoteTier;
  coreClaim?: string;
  feynmanNote?: string;
  boundaryConditions?: string;
  connectedConcepts?: string;
  recallPrompts?: RecallPrompt[];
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
  exam?: ExamTrackId | null;
}

export type RunKind = 'mission' | 'free';
export type RunOutcome = 'beat' | 'met' | 'missed' | 'abandoned';
export type RunCredit = 'full' | 'none';

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type MilestoneKind = 'mock' | 'exam';
export type StudyBookingStatus = 'draft' | 'confirmed' | 'completed' | 'missed' | 'declined';
export type BookingResolutionAction =
  | 'accept_catchup'
  | 'decline_catchup'
  | 'keep_conflict'
  | 'move_conflict';
export type StudyBookingReasonKind =
  | 'confirmed-booking'
  | 'upcoming-milestone'
  | 'shared-topic'
  | 'flagged-question'
  | 'single-exam-topic';

export interface StudyMilestone {
  id: string;
  at: string;
  exam: ExamTrackId;
  kind: MilestoneKind;
  label: string;
  date: string;
}

export interface StudySlotTask {
  label: string;
  minutes: number;
  kind: 'review' | 'study' | 'practice' | 'recall';
}

export interface StudySessionBooking {
  tasks?: StudySlotTask[];
  id: string;
  at: string;
  date: string;
  plannedMinutes: number;
  loggedMinutes?: number;
  reasonKind: StudyBookingReasonKind;
  label: string;
  exam?: ExamTrackId | null;
  topicId?: string;
  flagId?: string;
  milestoneId?: string;
  status: StudyBookingStatus;
  movedFromDate?: string;
  catchUpDeclined?: boolean;
  keepConflict?: boolean;
}

export interface CatchUpSuggestion {
  booking: StudySessionBooking;
  suggestedDate: string;
  suggestedMinutes: number;
}

export interface AvailabilityConflictItem {
  booking: StudySessionBooking;
  availableMinutes: number;
  suggestedDate?: string;
  suggestedMinutes?: number;
}

export interface AvailabilityConflictPreview {
  completedPreserved: StudySessionBooking[];
  stillFitting: StudySessionBooking[];
  conflicts: AvailabilityConflictItem[];
}

export interface LoggedStudySession {
  id: string;
  at: string;
  date: string;
  minutes: number;
  bookingId?: string;
  topicId?: string;
  exam?: ExamTrackId | null;
  flagId?: string;
  markTopicState?: SharedStudyState;
  label: string;
  runId?: string;
}

export interface TodaySessionRecommendation {
  date: string;
  plannedMinutes: number;
  reasonKind: StudyBookingReasonKind;
  title: string;
  subtitle: string;
  ctaLabel: string;
  exam?: ExamTrackId | null;
  topicId?: string;
  flagId?: string;
  milestoneId?: string;
  bookingId?: string;
}

export interface Run {
  id: string;
  kind: RunKind;
  topicId?: string;
  taskLabel?: string;
  startedAt: string;
  deadlineAt: string;
  continuation?: { startedAt: string; deadlineAt: string; minutes: number };
  finishedAt?: string;
  limitMinutes: number;
  parMinutes?: number;
  outcome?: RunOutcome;
  credit?: RunCredit;
  studyChecklist?: Record<number, boolean>;
  practiceAttemptId?: string;
  testAttemptId?: string;
  awayMs: number;
  bookingId?: string;
  sharedTopicId?: string;
  examTrackId?: ExamTrackId | null;
  flagId?: string;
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
  noteTier?: NoteTier;
  fixHeuristic?: string;
  rederivationPrompt?: string;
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
  selectedTrackIds?: ExamTrackId[];
  trackEvents?: TrackStudyEvent[];
}

export type RevisionSheetId =
  | 'linear-algebra'
  | 'numerical-methods'
  | 'complex-variables'
  | 'differential-equations'
  | 'distributions-statistics'
  | 'probability-random-variables';

export type RevisionSheetSpecLabel =
  | 'Key formula'
  | 'Units and dimensions'
  | 'Typical GATE weight'
  | '#1 common mistake';

export interface RevisionSheetSpecItem {
  label: RevisionSheetSpecLabel;
  content: string;
}

export type RevisionSheetBlock =
  | {
      kind: 'prose';
      content: string;
    }
  | {
      kind: 'equations';
      variant: 'standard' | 'key' | 'worked';
      lines: string[];
    }
  | {
      kind: 'shortcut';
      content: string;
    }
  | {
      kind: 'worked-prose';
      content: string;
    };

export interface RevisionSheetSection {
  id: string;
  tocLabel: string;
  heading: string;
  blocks: RevisionSheetBlock[];
}

export interface SvgTextRun {
  text: string;
  dy?: number;
  fontSize?: number;
}

export type SvgPrimitive =
  | {
      tag: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      className?: string;
      markerEnd?: string;
    }
  | {
      tag: 'path';
      d: string;
      className?: string;
    }
  | {
      tag: 'circle';
      cx: number;
      cy: number;
      r: number;
      className?: string;
    }
  | {
      tag: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      className?: string;
    }
  | {
      tag: 'polygon';
      points: string;
      className?: string;
    }
  | {
      tag: 'text';
      x: number;
      y: number;
      textAnchor?: 'start' | 'middle' | 'end';
      className?: string;
      runs: SvgTextRun[];
    };

export interface RevisionSheetDiagramMarker {
  id: string;
  className: string;
  d: string;
  viewBox: string;
  refX: number;
  refY: number;
  markerWidth: number;
  markerHeight: number;
  orient: string;
}

export interface RevisionSheetDiagram {
  id: string;
  headline: string;
  title: string;
  desc: string;
  caption: string;
  viewBox: string;
  markers: RevisionSheetDiagramMarker[];
  elements: SvgPrimitive[];
}

export interface RevisionSheetTableCell {
  content: string;
  hot?: boolean;
  nowrap?: boolean;
}

export interface RevisionSheetTableRow {
  rowHeader: string;
  cells: RevisionSheetTableCell[];
}

export interface RevisionSheetTable {
  heading: string;
  headers: string[];
  rows: RevisionSheetTableRow[];
}

export interface RevisionSheetTrap {
  title: string;
  body: string;
}

export interface RevisionSheetRecallItem {
  number: number;
  question: string;
  answer: string;
  working: string;
}

export interface RevisionSheet {
  id: RevisionSheetId;
  title: string;
  subjectId: 'engineering-mathematics';
  relatedTopicIds: string[];
  heroHeadline: string;
  lede: string;
  mentalModel: string;
  specStrip: [
    RevisionSheetSpecItem,
    RevisionSheetSpecItem,
    RevisionSheetSpecItem,
    RevisionSheetSpecItem,
  ];
  sections: RevisionSheetSection[];
  diagramsHeading: string;
  diagramsTocLabel: string;
  diagrams: RevisionSheetDiagram[];
  tablesHeading: string;
  tablesTocLabel: string;
  tablesLayout: 'split' | 'wide';
  tablesWideMinWidth: boolean;
  tables: RevisionSheetTable[];
  trapsHeading: string;
  trapsTocLabel: string;
  traps: RevisionSheetTrap[];
  recallHeading: string;
  recallTocLabel: string;
  recallItems: RevisionSheetRecallItem[];
}

export interface RevisionSheetMeta {
  id: RevisionSheetId;
  title: string;
  subjectId: 'engineering-mathematics';
  relatedTopicIds: readonly string[];
}

export type ExamTrackId =
  | 'gate-ec'
  | 'rrb-je'
  | 'upsc-ese'
  | 'ssc-telecom'
  | 'isro-sc'
  | 'drdo-b'
  | 'barc';

export type SharedStudyState = 'Not started' | 'Studying' | 'Studied';

export type OutsidePracticeKind = 'Questions' | 'Mock' | 'Interview' | 'Attempt';

export interface ExamTrackSource {
  label: string;
  url: string;
}

export interface ExamTrackStage {
  name: string;
  topics: string[];
}

export interface ExamTrackDefinition {
  id: ExamTrackId;
  legacyExamId?: string;
  name: string;
  title: string;
  cycle: string;
  note: string;
  sources: ExamTrackSource[];
  stages: ExamTrackStage[];
}

export interface SharedTopicDefinition {
  id: string;
  name: string;
  group: string;
  starter: boolean;
}

export interface ExamTracksCatalog {
  schemaVersion: 1;
  tracks: ExamTrackDefinition[];
  topics: SharedTopicDefinition[];
  gateTopicCrosswalk: Record<string, string>;
}

export interface CustomTopicMeta {
  topic: string;
  name: string;
  parent?: string;
  exam?: ExamTrackId;
}

export interface SharedTopicViewItem {
  id: string;
  name: string;
  group: string;
  starter: boolean;
  isCustom?: boolean;
  isHidden?: boolean;
}

export interface TrackPracticeRecord {
  id: string;
  at: string;
  exam: ExamTrackId | null;
  stage: string;
  label: string;
  date: string;
  type: OutsidePracticeKind;
  count: number;
  correct?: number;
  score?: number;
  max?: number;
  topic?: string;
  isRetry?: boolean;
  retryOfFlagId?: string;
  scored?: number;
  byTopic?: {topic:string;count:number;scored:number;correct:number}[];
  source?: 'builtin' | 'outside';
}

export type FlagSourceKind = 'outside-practice' | 'mock-log' | 'question';

export interface QuestionFlag {
  id: string;
  at: string;
  sourceKind: FlagSourceKind;
  sourceId: string;
  sourceLabel?: string;
  exam: ExamTrackId | null;
  topic?: string;
  questionRef: string;
  note?: string;
  reviewed: boolean;
  reviewedAt?: string;
  retryRecordIds: string[];
}

export type HabitKind = 'manual' | 'practice' | 'study-minutes' | 'revisions';
export type HabitScheduleMode = 'study-plan' | 'custom';
export type HabitTargetAction = 'initial' | 'accept-step' | 'keep' | 'easier' | 'custom';
export type HabitExamScope = 'all' | ExamTrackId;
export type StarterHabitId =
  | 'exam-practice'
  | 'recall-concept'
  | 'learn-mistake'
  | 'read-beyond-syllabus'
  | 'listen-attention'
  | 'follow-through';

export interface HabitScheduleVersion {
  effectiveFrom: string;
  mode: HabitScheduleMode;
  weekdays?: WeekdayIndex[];
  at: string;
}

export interface HabitTargetVersion {
  effectiveFrom: string;
  action: HabitTargetAction;
  targetValue: number;
  targetStepText: string;
  nextStepSuggestion?: string;
  evaluatedWindowEnd?: string;
  at: string;
}

export interface HabitCheckinEntry {
  checked: boolean;
  at: string;
  note?: string;
}

export interface HabitDefinition {
  id: string;
  title: string;
  kind: HabitKind;
  cue: string;
  examScope: HabitExamScope;
  startedDate: string;
  archivedDate?: string;
  templateId?: StarterHabitId;
  scheduleVersions: HabitScheduleVersion[];
  targetVersions: HabitTargetVersion[];
  checkinsByDate: Map<string, HabitCheckinEntry>;
}

export interface AvailabilityScheduleVersion {
  effectiveFrom: string;
  availability: Record<WeekdayIndex, number>;
  at: string;
}

export type TrackEventChange =
  | { kind: 'primary'; exam: ExamTrackId | null }
  | { kind: 'mastery'; topic: string; exam: ExamTrackId; value: 'accepted' | 'declined' | 'manual' | 'learning' | 'auto' }
  | { kind: 'select'; exam: ExamTrackId; active: boolean }
  | { kind: 'study'; topic: string; state: SharedStudyState }
  | { kind: 'revision'; topic: string; date?: string }
  | { kind: 'revisionUndo'; topic: string; targetEventId?: string }
  | { kind: 'topic'; topic: string; name: string; parent?: string; exam?: ExamTrackId }
  | { kind: 'hide'; topic: string; hidden: boolean }
  | {
      kind: 'practice';
      exam: ExamTrackId | null;
      stage: string;
      label: string;
      date: string;
      type: OutsidePracticeKind;
      count: number;
      correct?: number;
      score?: number;
      max?: number;
      topic?: string;
      scored?: number;
      byTopic?: TrackPracticeRecord['byTopic'];
      source?: 'builtin' | 'outside';
      isRetry?: boolean;
      retryOfFlagId?: string;
    }
  | { kind: 'assign'; record: string; exam: ExamTrackId }
  | {
      kind: 'flag';
      sourceKind: FlagSourceKind;
      sourceId: string;
      sourceLabel?: string;
      exam: ExamTrackId | null;
      topic?: string;
      questionRef: string;
      note?: string;
    }
  | { kind: 'flagReview'; flagId: string; reviewed: boolean }
  | {
      kind: 'milestone';
      exam: ExamTrackId;
      milestoneKind: MilestoneKind;
      label: string;
      date: string;
    }
  | { kind: 'milestoneRemove'; milestoneId: string }
  | { kind: 'availability'; availability: Record<string, number>; effectiveFrom?: string }
  | {
      kind: 'booking';
      tasks?: StudySlotTask[];
      bookingId: string;
      date: string;
      plannedMinutes: number;
      reasonKind: StudyBookingReasonKind;
      label: string;
      exam?: ExamTrackId | null;
      topicId?: string;
      flagId?: string;
      milestoneId?: string;
      status: StudyBookingStatus;
      movedFromDate?: string;
    }
  | {
      kind: 'bookingAction';
      bookingId: string;
      action: BookingResolutionAction;
      targetDate?: string;
      targetMinutes?: number;
    }
  | {
      kind: 'studySession';
      date: string;
      minutes: number;
      label: string;
      bookingId?: string;
      topicId?: string;
      exam?: ExamTrackId | null;
      flagId?: string;
      markTopicState?: SharedStudyState;
      runId?: string;
    }
  | {
      kind: 'habitCreate';
      habitId: string;
      title: string;
      habitKind: HabitKind;
      cue?: string;
      examScope?: HabitExamScope;
      targetValue: number;
      targetStepText: string;
      nextStepSuggestion?: string;
      scheduleMode: HabitScheduleMode;
      customWeekdays?: WeekdayIndex[];
      startedDate: string;
      templateId?: StarterHabitId;
    }
  | {
      kind: 'habitSchedule';
      habitId: string;
      mode: HabitScheduleMode;
      weekdays?: WeekdayIndex[];
      effectiveFrom: string;
    }
  | {
      kind: 'habitTarget';
      habitId: string;
      action: Exclude<HabitTargetAction, 'initial'>;
      targetValue: number;
      targetStepText: string;
      nextStepSuggestion?: string;
      effectiveFrom: string;
      evaluatedWindowEnd?: string;
    }
  | {
      kind: 'habitCheckin';
      habitId: string;
      date: string;
      checked: boolean;
      note?: string;
    }
  | {
      kind: 'habitArchive';
      habitId: string;
      archivedDate: string;
      archived: boolean;
    }
  | { kind: 'legacy'; field: string; part: number; value: string };

export interface TrackStudyEvent {
  id: string;
  at: string;
  change: TrackEventChange;
}

export interface PolarisV2BackupData {
  schemaVersion: 2;
  events: TrackStudyEvent[];
}

export interface TrackWorkspaceState {
  selectedTracks: ExamTrackId[];
  primaryExam?: ExamTrackId | null;
  mastery?: Map<string, 'accepted' | 'declined' | 'manual' | 'learning' | 'auto'>;
  topics: Map<string, SharedTopicViewItem>;
  customTopics: Map<string, CustomTopicMeta>;
  hiddenTopicIds: Set<string>;
  studyStates: Map<string, SharedStudyState>;
  revisions: Map<string, number>;
  revisionStacks: Map<string, { id: string; at: string; date?: string }[]>;
  latestRevisionAt: Map<string, string>;
  practice: TrackPracticeRecord[];
  flags: Map<string, QuestionFlag>;
  milestones: StudyMilestone[];
  availability: Record<WeekdayIndex, number>;
  availabilityHistory: AvailabilityScheduleVersion[];
  bookings: StudySessionBooking[];
  studySessions: LoggedStudySession[];
  habits: Map<string, HabitDefinition>;
  legacyArchives: Map<string, string>;
}
