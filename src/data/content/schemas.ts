import { z } from 'zod';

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
  negativeByMarks: z.record(z.number()),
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
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
    label: z.string(),
    source: z.enum(['official', 'student']),
  }),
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
  pointsPerEvent: z.record(z.number()),
  levelThresholds: z.array(z.number()).min(2),
});

export const SkillsConfigFileSchema = z.record(SkillConfigItemSchema);

// User and export schemas
export const UserProfileSchema = z.object({
  displayName: z.string().min(1),
  createdAt: z.string(),
  theme: z.enum(['system', 'light', 'dark']),
  activeExamIds: z.array(z.string()),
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
});

export const RunSchema = z.object({
  id: z.string(),
  kind: z.enum(['mission', 'free']),
  topicId: z.string().optional(),
  taskLabel: z.string().optional(),
  startedAt: z.string(),
  deadlineAt: z.string(),
  finishedAt: z.string().optional(),
  limitMinutes: z.number().int().positive(),
  parMinutes: z.number().int().positive().optional(),
  outcome: z.enum(['beat', 'met', 'missed', 'abandoned']).optional(),
  credit: z.enum(['full', 'none']).optional(),
  studyChecklist: z.record(z.boolean()).optional(),
  practiceAttemptId: z.string().optional(),
  testAttemptId: z.string().optional(),
  awayMs: z.number().nonnegative(),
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
  payload: z.record(z.unknown()),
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
});

export const PolarisExportDataSchema = z
  .object({
    schemaVersion: z.literal(1),
    exportedAt: z.string(),
    profile: UserProfileSchema,
    targets: z.record(ExamTargetSchema),
    topicProgress: z.record(TopicProgressSchema),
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

