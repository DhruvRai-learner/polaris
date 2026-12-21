import { z } from 'zod';
import {
  EXAM_TRACK_IDS,
  OUTSIDE_PRACTICE_KINDS,
  SHARED_STUDY_STATES,
} from '@/domain/exam-tracks';
import { ALLOWED_SVG_CLASSES, REVISION_SHEET_ORDER } from '@/domain/revision-sheets';
import { NOTE_TIERS } from '@/domain/smart-notes';
import { LAYOUT_MODES, USER_THEMES } from '@/domain/themes';

export const NoteTierSchema = z.enum(NOTE_TIERS);
export const ExamTrackIdSchema = z.union([
  z.enum(EXAM_TRACK_IDS), z.literal('gate-ece').transform(()=>'gate-ec' as const),
]);
export const SharedStudyStateSchema = z.enum(SHARED_STUDY_STATES);
export const OutsidePracticeKindSchema = z.enum(OUTSIDE_PRACTICE_KINDS);
export const FLAG_SOURCE_KINDS = ['outside-practice', 'mock-log', 'question'] as const;
export const FlagSourceKindSchema = z.enum(FLAG_SOURCE_KINDS);
export const MilestoneKindSchema = z.enum(['mock', 'exam']);
export const StudyBookingStatusSchema = z.enum([
  'draft',
  'confirmed',
  'completed',
  'missed',
  'declined',
]);
export const BookingResolutionActionSchema = z.enum([
  'accept_catchup',
  'decline_catchup',
  'keep_conflict',
  'move_conflict',
]);
export const StudyBookingReasonKindSchema = z.enum([
  'confirmed-booking',
  'upcoming-milestone',
  'shared-topic',
  'flagged-question',
  'single-exam-topic',
]);
export const HabitKindSchema = z.enum(['manual', 'practice', 'study-minutes', 'revisions']);
export const HabitScheduleModeSchema = z.enum(['study-plan', 'custom']);
export const HabitTargetActionSchema = z.enum(['accept-step', 'keep', 'easier', 'custom']);
export const HabitExamScopeSchema = z.union([z.literal('all'), ExamTrackIdSchema]);
export const StarterHabitIdSchema = z.enum([
  'exam-practice',
  'recall-concept',
  'learn-mistake',
  'read-beyond-syllabus',
  'listen-attention',
  'follow-through',
]);
export const WeekdayIndexSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);

export const RecallPromptSchema = z.object({
  prompt: z.string().min(1),
  answer: z.string().min(1),
});

export const SoiSummarySchema = z.object({
  coreClaim: z.string(),
  boundaryConditions: z.string(),
  connectedConcepts: z.array(z.string()),
});

export const ExamPatternSectionSchema = z.object({
  name: z.string(),
  questions: z.number().int().positive(),
  marks: z.number().positive(),
});

export const ExamPatternSchema = z.object({
  questions: z.number().int().positive(),
  minutes: z.number().int().positive(),
  sections: z.array(ExamPatternSectionSchema).optional(),
});

export const ExamMarkingSchema = z.object({
  correct: z.number().positive(),
  negativeByMarks: z.record(z.string(), z.number()),
  negativeRuleNote: z.string().optional(),
});

export const ExamSchema = z.object({
  id: z.string(),
  name: z.string(),
  branch: z.string(),
  status: z.enum(['active', 'planned']),
  pattern: ExamPatternSchema,
  marking: ExamMarkingSchema,
  officialSource: z.object({
    url: z.string(),
    dateChecked: z.string(),
  }),
  defaultTarget: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').or(z.literal('')),
    label: z.string(),
    source: z.enum(['official', 'student']),
  }),
}).refine(exam => exam.status === 'planned' || exam.defaultTarget.date !== '', {
  path: ['defaultTarget', 'date'],
  message: 'An active exam must have a target date.',
});

export const SubjectSourceTotalsSchema = z.object({
  sheet: z.string(),
  row: z.number().int(),
  totalLectures: z.number().optional(),
  completedLectures: z.number().optional(),
});

export const SubjectSchema = z.object({
  id: z.string(),
  examId: z.string(),
  name: z.string(),
  tier: z.string(),
  weightageNote: z.string().optional(),
  sourceTotals: SubjectSourceTotalsSchema.optional(),
});

export const TopicSchema = z.object({
  id: z.string(),
  subjectId: z.string(),
  name: z.string(),
  lectureTotal: z.number().int().nonnegative(),
  order: z.number().int().positive(),
  sourceNote: z.string().optional(),
});

export const SyllabusSchema = z.object({
  examId: z.string(),
  subjects: z.array(SubjectSchema),
  topics: z.array(TopicSchema),
});

export const QuestionOptionSchema = z.object({
  label: z.string().min(1),
  text: z.string().optional(),
  image: z.string().optional(),
});

export const QuestionAnswerSchema = z.object({
  status: z.enum(['verified', 'source-key', 'needs-review', 'none']),
  value: z.union([z.string(), z.number(), z.array(z.string()), z.null()]).optional(),
  verifiedBy: z.string().optional(),
  verifiedOn: z.string().optional(),
  contentHash: z.string().optional(),
});

export const QuestionSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+-q\d+$/, 'Question ID must follow <paperId>-q<number>'),
    paperId: z.string(),
    number: z.number().int().positive(),
    type: z.enum(['mcq', 'msq', 'nat']),
    subjectId: z.string(),
    topicId: z.string().nullable().optional(),
    stem: z.string().min(1),
    options: z.array(QuestionOptionSchema),
    answer: QuestionAnswerSchema,
    marks: z.object({
      correct: z.number().positive(),
      negative: z.number().nonnegative(),
    }),
    solution: z.string().optional(),
    image: z.string().optional(),
    imageAlt: z.string().optional(),
    sourceRef: z
      .object({
        page: z.number().optional(),
        note: z.string().optional(),
      })
      .optional(),
    reviewNotes: z.string().optional(),
    noteTier: NoteTierSchema.optional(),
    feynmanIntuition: z.string().optional(),
    trapNote: z.string().optional(),
    recallPrompts: z.array(RecallPromptSchema).optional(),
  })
  .superRefine((q, ctx) => {
    // Verified requirements
    if (q.answer.status === 'verified') {
      if (q.answer.value === null || q.answer.value === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Verified questions must have a non-null answer value',
          path: ['answer', 'value'],
        });
      }
      if (!q.answer.verifiedBy) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Verified questions must state verifiedBy',
          path: ['answer', 'verifiedBy'],
        });
      }
      if (!q.answer.verifiedOn) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Verified questions must state verifiedOn',
          path: ['answer', 'verifiedOn'],
        });
      }
      if (!q.answer.contentHash) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Verified questions must have contentHash',
          path: ['answer', 'contentHash'],
        });
      }
    }

    // needs-review and none requirements
    if (q.answer.status === 'needs-review' || q.answer.status === 'none') {
      if (q.answer.value !== null && q.answer.value !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Unverified questions with status "needs-review" or "none" must have answer.value = null',
          path: ['answer', 'value'],
        });
      }
      if (!q.reviewNotes || q.reviewNotes.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Questions with status "needs-review" or "none" must provide reviewNotes',
          path: ['reviewNotes'],
        });
      }
    }

    // MCQ/MSQ option validation
    if (q.type === 'mcq' && typeof q.answer.value === 'string') {
      const validLabels = q.options.map((o) => o.label);
      if (!validLabels.includes(q.answer.value)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Option label "${q.answer.value}" not found in question options`,
          path: ['answer', 'value'],
        });
      }
    }

    if (q.type === 'msq' && Array.isArray(q.answer.value)) {
      const validLabels = q.options.map((o) => o.label);
      for (const val of q.answer.value) {
        if (!validLabels.includes(val)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `MSQ option label "${val}" not found in question options`,
            path: ['answer', 'value'],
          });
        }
      }
    }

    // Image alt requirement
    if (q.image && (!q.imageAlt || q.imageAlt.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Questions with an image must provide imageAlt',
        path: ['imageAlt'],
      });
    }
  });

export const PaperSchema = z.object({
  id: z.string(),
  examId: z.string(),
  title: z.string(),
  year: z.number().int(),
  shift: z.number().int().optional(),
  durationMinutes: z.number().int().positive(),
  questionCount: z.number().int().positive(),
  source: z.string(),
  contentVersion: z.string(),
  questions: z.array(QuestionSchema),
});

export const MissionStudyStepSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  estimateMinutes: z.number().int().positive(),
});

export const MissionSchema = z.object({
  id: z.string(),
  topicId: z.string(),
  reviewStatus: z.enum(['draft', 'reviewed']),
  why: z.string().min(1),
  scope: z.object({
    in: z.array(z.string()).min(1),
    out: z.array(z.string()),
  }),
  startHere: z.string().min(1),
  studySteps: z.array(MissionStudyStepSchema).min(1),
  practice: z.object({
    topicId: z.string(),
    questionCount: z.number().int().nonnegative(),
    secondsPerQuestion: z.number().int().positive(),
  }),
  outcome: z.string().min(1),
  test: z.object({
    questionCount: z.number().int().nonnegative(),
    secondsPerQuestion: z.number().int().positive(),
    passPercent: z.number().min(0).max(100),
  }),
  source: z.string().optional(),
  parMinutes: z.number().int().positive(),
  noteTier: NoteTierSchema.optional(),
  feynmanIntuition: z.string().optional(),
  commonTraps: z.array(z.string()).optional(),
  recallPrompts: z.array(RecallPromptSchema).optional(),
  soiSummary: SoiSummarySchema.optional(),
});

export const MotivationItemSchema = z
  .object({
    id: z.string(),
    kind: z.enum(['quote', 'line']),
    text: z.string().min(1),
    author: z.string().optional(),
    sourceUrl: z.string().url().optional(),
    tone: z.string(),
    reviewStatus: z.enum(['draft', 'reviewed']),
  })
  .superRefine((item, ctx) => {
    if (item.kind === 'quote') {
      if (!item.author || item.author.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Quotes must have an author',
          path: ['author'],
        });
      }
      if (!item.sourceUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Quotes must have a valid sourceUrl',
          path: ['sourceUrl'],
        });
      }
    }
  });

export const SkillConfigItemSchema = z.object({
  name: z.string(),
  description: z.string(),
  windowDays: z.number().int().positive(),
  eventKinds: z.array(z.string()),
  pointsPerEvent: z.record(z.string(), z.number()),
  levelThresholds: z.array(z.number()).min(2),
});

export const SkillsConfigFileSchema = z.record(z.string(), SkillConfigItemSchema);

// User and export schemas
export const UserThemeSchema = z.enum(USER_THEMES);
export const LayoutModeSchema = z.enum(LAYOUT_MODES);

export const UserProfileSchema = z.object({
  displayName: z.string().min(1),
  createdAt: z.string(),
  theme: UserThemeSchema,
  layoutMode: LayoutModeSchema.optional(),
  activeExamIds: z.array(z.string()),
  onboarding: z.enum(['new', 'review', 'complete']).optional(),
  reviewed: z.array(z.string()).optional(),
  deletionRequested: z.boolean().optional(),
  schemaVersion: z.literal(1),
});

export const ExamTargetSchema = z.object({
  examId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  label: z.string(),
  source: z.enum(['official', 'student']),
  paperDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  updatedAt: z.string(),
});

export const TopicProgressSchema = z.object({
  topicId: z.string(),
  lecturesDone: z.number().int().nonnegative(),
  revisions: z.object({
    r1: z.boolean(),
    r2: z.boolean(),
    r3: z.boolean(),
  }),
  formulaStatus: z.enum(['Pending', 'In Progress', 'Updated']),
  confidence: z.number().int().min(1).max(5),
  status: z.enum(['not-started', 'in-progress', 'mastered']),
  notes: z.string(),
  externalPyqAttempted: z.number().int().nonnegative(),
  externalPyqCorrect: z.number().int().nonnegative(),
  updatedAt: z.string(),
  noteTier: NoteTierSchema.optional(),
  coreClaim: z.string().optional(),
  feynmanNote: z.string().optional(),
  boundaryConditions: z.string().optional(),
  connectedConcepts: z.string().optional(),
  recallPrompts: z.array(RecallPromptSchema).optional(),
});

export const MockLogEntrySchema = z.object({
  id: z.string(),
  label: z.string(),
  date: z.string(),
  score: z.number(),
  maxScore: z.number().positive(),
  minutes: z.number().int().positive(),
  sillyMistakes: z.number().int().nonnegative(),
  conceptMistakes: z.number().int().nonnegative(),
  action: z.string(),
  exam: ExamTrackIdSchema.nullable().optional(),
});

export const RunSchema = z.object({
  id: z.string(),
  kind: z.enum(['mission', 'free']),
  topicId: z.string().optional(),
  taskLabel: z.string().optional(),
  startedAt: z.string(),
  deadlineAt: z.string(),
  continuation: z.object({ startedAt: z.string().datetime(), deadlineAt: z.string().datetime(), minutes: z.number().int().positive() }).optional(),
  finishedAt: z.string().optional(),
  limitMinutes: z.number().int().positive(),
  parMinutes: z.number().int().positive().optional(),
  outcome: z.enum(['beat', 'met', 'missed', 'abandoned']).optional(),
  credit: z.enum(['full', 'none']).optional(),
  studyChecklist: z.record(z.string(), z.boolean()).optional(),
  practiceAttemptId: z.string().optional(),
  testAttemptId: z.string().optional(),
  awayMs: z.number().nonnegative(),
  bookingId: z.string().optional(),
  sharedTopicId: z.string().optional(),
  examTrackId: ExamTrackIdSchema.nullable().optional(),
  flagId: z.string().optional(),
});

export const AttemptAnswerSchema = z.object({
  questionId: z.string(),
  response: z.union([z.string(), z.number(), z.array(z.string()), z.null()]),
  timeSpentSeconds: z.number().nonnegative(),
  markedForReview: z.boolean().optional(),
});

export const AttemptSchema = z.object({
  id: z.string(),
  examId: z.string(),
  paperId: z.string().optional(),
  topicId: z.string().optional(),
  mode: z.enum(['exam', 'practice']),
  contentVersion: z.string(),
  startedAt: z.string(),
  submittedAt: z.string(),
  answers: z.array(AttemptAnswerSchema),
  scoredCount: z.number().int().nonnegative(),
  scoredTotal: z.number(),
  unscoredCount: z.number().int().nonnegative(),
});

export const SkillEventSchema = z.object({
  id: z.string(),
  kind: z.enum([
    'question_answered',
    'run_started',
    'run_finished',
    'run_abandoned',
    'study_day',
    'mistake_retried',
    'comeback',
  ]),
  at: z.string(),
  payload: z.record(z.string(), z.unknown()),
});

export const SprintTopicSchema = z
  .object({
    day: z.number().int().min(1).max(40),
    tier: z.enum(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4']),
    subject: z.string().refine((s) => s.trim().length > 0, 'Subject must not be empty'),
    topic: z.string().refine((s) => s.trim().length > 0, 'Topic must not be empty'),
    pp: z.boolean(),
    done: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
    att: z.number().int().nonnegative(),
    cor: z.number().int().nonnegative(),
    r1: z.boolean(),
    r2: z.boolean(),
    r3: z.boolean(),
    formula: z.enum(['Pending', 'In Progress', 'Updated']),
    status: z.enum(['Not Started', 'In Progress', 'Mastered']),
    note: z.string(),
  })
  .superRefine((t, ctx) => {
    if (t.cor > t.att) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'PYQs correct (cor) cannot exceed PYQs attempted (att)',
        path: ['cor'],
      });
    }
  });

export const TestSeriesEntrySchema = z
  .object({
    id: z.string().refine((s) => s.trim().length > 0, 'Test series id must not be empty'),
    title: z.string(),
    series: z.enum(['Made Easy', 'NPTEL']),
    priority: z.enum(['Primary', 'Least Priority']),
    category: z.enum([
      'Demo Test',
      'Topic-wise',
      'Subject-wise',
      'Full Subject',
      'Mock Test',
      'NPTEL Test',
      'Assigned Test',
    ]),
    mins: z.number().int().positive(),
    qs: z.number().int().nonnegative().nullable(),
    maxMarks: z.number().finite().positive(),
    availability: z.string(),
    state: z.enum(['Active', 'Upcoming']),
    status: z.enum(['Not Started', 'In Progress', 'Completed']),
    date: z.string(),
    marks: z.number().nullable(),
    timeTaken: z.number().finite().nonnegative().nullable(),
    silly: z.number().int().nonnegative(),
    conceptual: z.number().int().nonnegative(),
    action: z.string(),
  })
  .superRefine((entry, ctx) => {
    if (entry.marks !== null) {
      if (!Number.isFinite(entry.marks) || entry.marks < -33 || entry.marks > entry.maxMarks) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Marks must be null or between -33 and ${entry.maxMarks}`,
          path: ['marks'],
        });
      }
    }
  });

export const BlunderEntrySchema = z.object({
  id: z.string().refine((s) => s.trim().length > 0, 'Blunder id must not be empty'),
  source: z.enum(['topic', 'test', 'mock', 'custom']),
  sourceId: z.string(),
  subject: z.string().refine((s) => s.trim().length > 0, 'Blunder subject must not be empty'),
  errorType: z.enum(['Conceptual', 'Silly', 'Formula']),
  title: z.string().refine((s) => s.trim().length > 0, 'Blunder title must not be empty'),
  note: z.string().refine((s) => s.trim().length > 0, 'Blunder note must not be empty'),
  resolved: z.boolean(),
  canDelete: z.boolean(),
  createdAt: z.string(),
  noteTier: NoteTierSchema.optional(),
  fixHeuristic: z.string().optional(),
  rederivationPrompt: z.string().optional(),
});

export const TrackEventChangeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('primary'), exam: ExamTrackIdSchema.nullable() }),
  z.object({
    kind: z.literal('mastery'), exam: ExamTrackIdSchema, topic: z.string().min(1).max(240),
    value: z.enum(['accepted', 'declined', 'manual', 'learning', 'auto']),
  }),
  z.object({
    kind: z.literal('select'),
    exam: ExamTrackIdSchema,
    active: z.boolean(),
  }),
  z.object({
    kind: z.literal('study'),
    topic: z.string().min(1).max(240),
    state: SharedStudyStateSchema,
  }),
  z.object({
    kind: z.literal('revision'),
    topic: z.string().min(1).max(240),
    date: z.string().min(1).max(48).optional(),
  }),
  z.object({
    kind: z.literal('revisionUndo'),
    topic: z.string().min(1).max(240),
    targetEventId: z.string().min(1).max(200).optional(),
  }),
  z.object({
    kind: z.literal('topic'),
    topic: z.string().min(1).max(240),
    name: z.string().min(1).max(240),
    parent: z.string().min(1).max(240).optional(),
    exam: ExamTrackIdSchema.optional(),
  }),
  z.object({
    kind: z.literal('hide'),
    topic: z.string().min(1).max(240),
    hidden: z.boolean(),
  }),
  z.object({
    kind: z.literal('practice'),
    exam: ExamTrackIdSchema.nullable(),
    stage: z.string().max(240).default(''),
    label: z.string().min(1).max(240),
    date: z.string().max(48),
    type: OutsidePracticeKindSchema,
    count: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative().optional(),
    score: z.number().finite().optional(),
    max: z.number().finite().positive().optional(),
    topic: z.string().min(1).max(240).optional(),
    scored: z.number().int().nonnegative().optional(),
    byTopic: z.array(z.object({
      topic:z.string().min(1).max(240),count:z.number().int().positive(),
      scored:z.number().int().nonnegative(),correct:z.number().int().nonnegative(),
    }).refine(row=>row.correct<=row.scored && row.scored<=row.count)).max(500).optional(),
    source: z.enum(['builtin','outside']).optional(),
    isRetry: z.boolean().optional(),
    retryOfFlagId: z.string().min(1).max(200).optional(),
  }),
  z.object({
    kind: z.literal('assign'),
    record: z.string().min(1).max(240),
    exam: ExamTrackIdSchema,
  }),
  z.object({
    kind: z.literal('flag'),
    sourceKind: FlagSourceKindSchema,
    sourceId: z.string().min(1).max(200),
    sourceLabel: z.string().min(1).max(240).optional(),
    exam: ExamTrackIdSchema.nullable(),
    topic: z.string().min(1).max(240).optional(),
    questionRef: z.string().min(1).max(240),
    note: z.string().max(1000).optional(),
  }),
  z.object({
    kind: z.literal('flagReview'),
    flagId: z.string().min(1).max(200),
    reviewed: z.boolean(),
  }),
  z.object({
    kind: z.literal('milestone'),
    exam: ExamTrackIdSchema,
    milestoneKind: MilestoneKindSchema,
    label: z.string().min(1).max(240),
    date: z.string().min(1).max(48),
  }),
  z.object({
    kind: z.literal('milestoneRemove'),
    milestoneId: z.string().min(1).max(200),
  }),
  z.object({
    kind: z.literal('availability'),
    availability: z.record(z.string().regex(/^[0-6]$/), z.number().int().min(0).max(1440)),
    effectiveFrom: z.string().min(1).max(48).optional(),
  }),
  z.object({
    kind: z.literal('booking'),
    tasks: z.array(z.object({
      label: z.string().min(1).max(1000),
      minutes: z.number().int().min(1).max(1440),
      kind: z.enum(['review', 'study', 'practice', 'recall']),
    })).min(1).max(12).optional(),
    bookingId: z.string().min(1).max(200),
    date: z.string().min(1).max(48),
    plannedMinutes: z.number().int().min(1).max(1440),
    reasonKind: StudyBookingReasonKindSchema,
    label: z.string().min(1).max(240),
    exam: ExamTrackIdSchema.nullable().optional(),
    topicId: z.string().min(1).max(240).optional(),
    flagId: z.string().min(1).max(200).optional(),
    milestoneId: z.string().min(1).max(200).optional(),
    status: StudyBookingStatusSchema,
    movedFromDate: z.string().min(1).max(48).optional(),
  }),
  z.object({
    kind: z.literal('bookingAction'),
    bookingId: z.string().min(1).max(200),
    action: BookingResolutionActionSchema,
    targetDate: z.string().min(1).max(48).optional(),
    targetMinutes: z.number().int().min(1).max(1440).optional(),
  }),
  z.object({
    kind: z.literal('studySession'),
    date: z.string().min(1).max(48),
    minutes: z.number().int().min(1).max(1440),
    label: z.string().min(1).max(240),
    bookingId: z.string().min(1).max(200).optional(),
    topicId: z.string().min(1).max(240).optional(),
    exam: ExamTrackIdSchema.nullable().optional(),
    flagId: z.string().min(1).max(200).optional(),
    markTopicState: SharedStudyStateSchema.optional(),
    runId: z.string().min(1).max(200).optional(),
  }),
  z.object({
    kind: z.literal('habitCreate'),
    habitId: z.string().min(1).max(200),
    title: z.string().min(1).max(240),
    habitKind: HabitKindSchema,
    cue: z.string().max(400).optional(),
    examScope: HabitExamScopeSchema.optional(),
    targetValue: z.number().int().min(1).max(10000),
    targetStepText: z.string().min(1).max(400),
    nextStepSuggestion: z.string().max(400).optional(),
    scheduleMode: HabitScheduleModeSchema,
    customWeekdays: z.array(WeekdayIndexSchema).max(7).optional(),
    startedDate: z.string().min(1).max(48),
    templateId: StarterHabitIdSchema.optional(),
  }),
  z.object({
    kind: z.literal('habitSchedule'),
    habitId: z.string().min(1).max(200),
    mode: HabitScheduleModeSchema,
    weekdays: z.array(WeekdayIndexSchema).max(7).optional(),
    effectiveFrom: z.string().min(1).max(48),
  }),
  z.object({
    kind: z.literal('habitTarget'),
    habitId: z.string().min(1).max(200),
    action: HabitTargetActionSchema,
    targetValue: z.number().int().min(1).max(10000),
    targetStepText: z.string().min(1).max(400),
    nextStepSuggestion: z.string().max(400).optional(),
    effectiveFrom: z.string().min(1).max(48),
    evaluatedWindowEnd: z.string().min(1).max(48).optional(),
  }),
  z.object({
    kind: z.literal('habitCheckin'),
    habitId: z.string().min(1).max(200),
    date: z.string().min(1).max(48),
    checked: z.boolean(),
    note: z.string().max(500).optional(),
  }),
  z.object({
    kind: z.literal('habitArchive'),
    habitId: z.string().min(1).max(200),
    archivedDate: z.string().min(1).max(48),
    archived: z.boolean(),
  }),
  z.object({
    kind: z.literal('legacy'),
    field: z.string().min(1).max(240),
    part: z.number().int().min(0).max(512),
    value: z.string().max(50000),
  }),
]);

export const TrackStudyEventSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_.-]{1,200}$/),
  at: z.string().min(1),
  change: TrackEventChangeSchema,
});

function sanitizeOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * Reads older or mixed-version track event streams without letting unrecognized
 * future event kinds or omitted legacy optional fields drop valid entries.
 */
export function parseTrackEventsResilient(raw: unknown) {
  if (!Array.isArray(raw)) {
    return [];
  }
  const parsed: Array<z.infer<typeof TrackStudyEventSchema>> = [];
  const seen = new Set<string>();

  for (const item of raw) {
    const direct = TrackStudyEventSchema.safeParse(item);
    if (direct.success) {
      if (!seen.has(direct.data.id)) {
        seen.add(direct.data.id);
        parsed.push(direct.data);
      }
      continue;
    }

    if (!item || typeof item !== 'object') {
      continue;
    }
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.at !== 'string' || !obj.change || typeof obj.change !== 'object') {
      continue;
    }
    const ch = { ...(obj.change as Record<string, unknown>) };
    if (ch.kind === 'practice') {
      if (ch.exam === undefined) ch.exam = null;
      if (typeof ch.stage !== 'string') ch.stage = '';
      if (typeof ch.date !== 'string') ch.date = '';
      const cleanTopic = sanitizeOptionalString(ch.topic);
      if (cleanTopic) {
        ch.topic = cleanTopic;
      } else {
        delete ch.topic;
      }
      const cleanRetry = sanitizeOptionalString(ch.retryOfFlagId);
      if (cleanRetry) {
        ch.retryOfFlagId = cleanRetry;
      } else {
        delete ch.retryOfFlagId;
      }
    } else if (ch.kind === 'flag') {
      if (ch.exam === undefined) ch.exam = null;
      const cleanLabel = sanitizeOptionalString(ch.sourceLabel);
      if (cleanLabel) {
        ch.sourceLabel = cleanLabel;
      } else {
        delete ch.sourceLabel;
      }
      const cleanTopic = sanitizeOptionalString(ch.topic);
      if (cleanTopic) {
        ch.topic = cleanTopic;
      } else {
        delete ch.topic;
      }
      if (typeof ch.note === 'string' && ch.note.length === 0) {
        delete ch.note;
      }
    } else if (ch.kind === 'revisionUndo') {
      const cleanTarget = sanitizeOptionalString(ch.targetEventId);
      if (cleanTarget) {
        ch.targetEventId = cleanTarget;
      } else {
        delete ch.targetEventId;
      }
    } else if (ch.kind === 'revision') {
      const cleanDate = sanitizeOptionalString(ch.date);
      if (cleanDate) {
        ch.date = cleanDate;
      } else {
        delete ch.date;
      }
    } else if (ch.kind === 'availability') {
      const cleanEffective = sanitizeOptionalString(ch.effectiveFrom);
      if (cleanEffective) {
        ch.effectiveFrom = cleanEffective;
      } else {
        delete ch.effectiveFrom;
      }
    } else if (ch.kind === 'habitCreate') {
      const cleanCue = sanitizeOptionalString(ch.cue);
      if (cleanCue) ch.cue = cleanCue;
      else delete ch.cue;
      const cleanNext = sanitizeOptionalString(ch.nextStepSuggestion);
      if (cleanNext) ch.nextStepSuggestion = cleanNext;
      else delete ch.nextStepSuggestion;
      if (typeof ch.targetStepText !== 'string' || !ch.targetStepText.trim()) {
        ch.targetStepText = typeof ch.title === 'string' && ch.title.trim() ? ch.title.trim() : 'Habit target';
      }
    } else if (ch.kind === 'habitTarget') {
      const cleanNext = sanitizeOptionalString(ch.nextStepSuggestion);
      if (cleanNext) ch.nextStepSuggestion = cleanNext;
      else delete ch.nextStepSuggestion;
      const cleanWindowEnd = sanitizeOptionalString(ch.evaluatedWindowEnd);
      if (cleanWindowEnd) ch.evaluatedWindowEnd = cleanWindowEnd;
      else delete ch.evaluatedWindowEnd;
    } else if (ch.kind === 'habitCheckin') {
      const cleanNote = sanitizeOptionalString(ch.note);
      if (cleanNote) ch.note = cleanNote;
      else delete ch.note;
    }

    const normalized = TrackStudyEventSchema.safeParse({
      id: obj.id,
      at: obj.at,
      change: ch,
    });
    if (normalized.success && !seen.has(normalized.data.id)) {
      seen.add(normalized.data.id);
      parsed.push(normalized.data);
    }
  }

  return parsed;
}

export const PolarisV2BackupSchema = z.object({
  schemaVersion: z.literal(2),
  events: z.array(TrackStudyEventSchema),
});

export const ExamTracksCatalogSchema = z.object({
  schemaVersion: z.literal(1),
  tracks: z
    .array(
      z.object({
        id: ExamTrackIdSchema,
        legacyExamId: z.string().min(1).optional(),
        name: z.string().min(1),
        title: z.string().min(1),
        cycle: z.string().min(1),
        note: z.string().min(1),
        sources: z
          .array(
            z.object({
              label: z.string().min(1),
              url: z.string().url(),
            }),
          )
          .min(1),
        stages: z
          .array(
            z.object({
              name: z.string().min(1),
              topics: z.array(z.string().min(1)).min(1),
            }),
          )
          .min(1),
      }),
    )
    .length(7),
  topics: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        group: z.string().min(1),
        starter: z.boolean(),
      }),
    )
    .min(55),
  gateTopicCrosswalk: z.record(z.string(), z.string().min(1)),
});

export const PolarisExportDataSchema = z
  .object({
    schemaVersion: z.literal(1),
    exportedAt: z.string(),
    profile: UserProfileSchema,
    targets: z.record(z.string(), ExamTargetSchema),
    topicProgress: z.record(z.string(), TopicProgressSchema),
    mocks: z.array(MockLogEntrySchema),
    runs: z.array(RunSchema),
    attempts: z.array(AttemptSchema),
    events: z.array(SkillEventSchema),
    lastExportedAt: z.string().optional(),
    missedQuestionIds: z.array(z.string()).optional(),
    sprintTopics: z.array(SprintTopicSchema).optional(),
    testSeries: z.array(TestSeriesEntrySchema).optional(),
    customBlunders: z.array(BlunderEntrySchema).optional(),
    resolvedBlunderIds: z.array(z.string()).optional(),
    selectedTrackIds: z.array(ExamTrackIdSchema).optional(),
    trackEvents: z.array(TrackStudyEventSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.sprintTopics) {
      const seenDays = new Set<number>();
      data.sprintTopics.forEach((topic, idx) => {
        if (seenDays.has(topic.day)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate sprintTopics day: ${topic.day}`,
            path: ['sprintTopics', idx, 'day'],
          });
        }
        seenDays.add(topic.day);
      });
    }

    if (data.testSeries) {
      const seenTestIds = new Set<string>();
      data.testSeries.forEach((entry, idx) => {
        if (seenTestIds.has(entry.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate testSeries id: "${entry.id}"`,
            path: ['testSeries', idx, 'id'],
          });
        }
        seenTestIds.add(entry.id);
      });
    }

    if (data.customBlunders) {
      const seenBlunderIds = new Set<string>();
      data.customBlunders.forEach((blunder, idx) => {
        const trimmedId = blunder.id.trim();
        if (blunder.source !== 'custom') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'customBlunders entries must have source "custom"',
            path: ['customBlunders', idx, 'source'],
          });
        }
        if (/^(topic|test|mock)-/.test(trimmedId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Custom blunder id "${trimmedId}" cannot start with reserved prefix topic-, test-, or mock-`,
            path: ['customBlunders', idx, 'id'],
          });
        }
        if (seenBlunderIds.has(trimmedId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate custom blunder id: "${trimmedId}"`,
            path: ['customBlunders', idx, 'id'],
          });
        }
        seenBlunderIds.add(trimmedId);
      });
    }
  });

// M4.5 Revision Sheets schemas
const ALLOWED_SVG_CLASS_SET = new Set<string>(ALLOWED_SVG_CLASSES);

const SvgClassNameSchema = z
  .string()
  .min(1)
  .refine(
    (cls) => cls.trim().split(/\s+/).every((token) => ALLOWED_SVG_CLASS_SET.has(token)),
    'SVG className must use only unified Polaris SVG classes',
  );

export const RevisionSheetSpecItemSchema = z.object({
  label: z.enum([
    'Key formula',
    'Units and dimensions',
    'Typical GATE weight',
    '#1 common mistake',
  ]),
  content: z.string().min(1),
});

export const RevisionSheetBlockSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('prose'),
    content: z.string().min(1),
  }),
  z.object({
    kind: z.literal('equations'),
    variant: z.enum(['standard', 'key', 'worked']).default('standard'),
    lines: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    kind: z.literal('shortcut'),
    content: z.string().min(1),
  }),
  z.object({
    kind: z.literal('worked-prose'),
    content: z.string().min(1),
  }),
]);

export const RevisionSheetSectionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  tocLabel: z.string().min(1),
  heading: z.string().min(1),
  blocks: z.array(RevisionSheetBlockSchema).min(1),
});

export const SvgTextRunSchema = z.object({
  text: z.string(),
  dy: z.number().optional(),
  fontSize: z.number().optional(),
});

export const SvgPrimitiveSchema = z.discriminatedUnion('tag', [
  z.object({
    tag: z.literal('line'),
    x1: z.number(),
    y1: z.number(),
    x2: z.number(),
    y2: z.number(),
    className: SvgClassNameSchema.optional(),
    markerEnd: z.string().optional(),
  }),
  z.object({
    tag: z.literal('path'),
    d: z.string().min(1),
    className: SvgClassNameSchema.optional(),
  }),
  z.object({
    tag: z.literal('circle'),
    cx: z.number(),
    cy: z.number(),
    r: z.number(),
    className: SvgClassNameSchema.optional(),
  }),
  z.object({
    tag: z.literal('rect'),
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    className: SvgClassNameSchema.optional(),
  }),
  z.object({
    tag: z.literal('polygon'),
    points: z.string().min(1),
    className: SvgClassNameSchema.optional(),
  }),
  z.object({
    tag: z.literal('text'),
    x: z.number(),
    y: z.number(),
    textAnchor: z.enum(['start', 'middle', 'end']).optional(),
    className: SvgClassNameSchema.optional(),
    runs: z.array(SvgTextRunSchema).min(1),
  }),
]);

export const RevisionSheetDiagramMarkerSchema = z.object({
  id: z.string().min(1),
  className: SvgClassNameSchema,
  d: z.string().min(1),
  viewBox: z.string().default('0 0 10 10'),
  refX: z.number(),
  refY: z.number(),
  markerWidth: z.number(),
  markerHeight: z.number(),
  orient: z.string().default('auto'),
});

export const RevisionSheetDiagramSchema = z.object({
  id: z.string().min(1),
  headline: z.string().min(1),
  title: z.string().min(1),
  desc: z.string().min(1),
  caption: z.string().min(1),
  viewBox: z.string().default('0 0 700 360'),
  markers: z.array(RevisionSheetDiagramMarkerSchema).default([]),
  elements: z.array(SvgPrimitiveSchema).min(1),
});

export const RevisionSheetTableCellSchema = z.object({
  content: z.string().min(1),
  hot: z.boolean().optional(),
  nowrap: z.boolean().optional(),
});

export const RevisionSheetTableRowSchema = z.object({
  rowHeader: z.string().min(1),
  cells: z.array(RevisionSheetTableCellSchema).min(1),
});

export const RevisionSheetTableSchema = z
  .object({
    heading: z.string().min(1),
    headers: z.array(z.string().min(1)).min(2),
    rows: z.array(RevisionSheetTableRowSchema).min(1),
  })
  .superRefine((table, ctx) => {
    const expectedCells = table.headers.length - 1;
    table.rows.forEach((row, rowIdx) => {
      if (row.cells.length !== expectedCells) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Table "${table.heading}" row ${rowIdx} has ${row.cells.length} cells, expected ${expectedCells}`,
          path: ['rows', rowIdx, 'cells'],
        });
      }
    });
  });

export const RevisionSheetTrapSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
});

export const RevisionSheetRecallItemSchema = z.object({
  number: z.number().int().positive(),
  question: z.string().min(1),
  answer: z.string().min(1),
  working: z.string().min(1),
});

export const RevisionSheetSchema = z
  .object({
    id: z.enum(REVISION_SHEET_ORDER),
    title: z.string().min(1),
    subjectId: z.literal('engineering-mathematics'),
    relatedTopicIds: z.array(z.string().min(1)).min(1),
    heroHeadline: z.string().min(1),
    lede: z.string().min(1),
    mentalModel: z.string().min(1),
    specStrip: z.tuple([
      RevisionSheetSpecItemSchema,
      RevisionSheetSpecItemSchema,
      RevisionSheetSpecItemSchema,
      RevisionSheetSpecItemSchema,
    ]),
    sections: z.array(RevisionSheetSectionSchema).min(1),
    diagramsHeading: z.string().min(1).default('Visual intuition'),
    diagramsTocLabel: z.string().min(1).default('Diagrams'),
    diagrams: z.array(RevisionSheetDiagramSchema).length(2),
    tablesHeading: z.string().min(1),
    tablesTocLabel: z.string().min(1).default('Tables'),
    tablesLayout: z.enum(['split', 'wide']).default('wide'),
    tablesWideMinWidth: z.boolean().default(true),
    tables: z.array(RevisionSheetTableSchema).length(3),
    trapsHeading: z.string().min(1).default('GATE exam traps and edge cases'),
    trapsTocLabel: z.string().min(1).default('Exam traps'),
    traps: z.array(RevisionSheetTrapSchema).length(8),
    recallHeading: z.string().min(1).default('Active-recall quick check'),
    recallTocLabel: z.string().min(1).default('Quick check'),
    recallItems: z.array(RevisionSheetRecallItemSchema).length(4),
  })
  .superRefine((sheet, ctx) => {
    const seenSectionIds = new Set<string>();
    sheet.sections.forEach((sec, idx) => {
      if (seenSectionIds.has(sec.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate section id "${sec.id}" in sheet "${sheet.id}"`,
          path: ['sections', idx, 'id'],
        });
      }
      seenSectionIds.add(sec.id);
    });

    const seenDiagramIds = new Set<string>();
    sheet.diagrams.forEach((diag, idx) => {
      if (seenDiagramIds.has(diag.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate diagram id "${diag.id}" in sheet "${sheet.id}"`,
          path: ['diagrams', idx, 'id'],
        });
      }
      seenDiagramIds.add(diag.id);
    });
  });

