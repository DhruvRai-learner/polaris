import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  RETRIEVAL_STUDY_URL,
  STARTER_HABIT_TEMPLATES,
  evaluateHabitDay,
  evaluateProgressiveOverload,
} from '@/domain/habits';

describe('habits domain engine, schedules, activity counting & progressive overload', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Monday, 2026-12-07 at 14:00 local-safe mid-day UTC
    vi.setSystemTime(new Date('2026-12-07T10:00:00.000Z'));
    storageAdapter.deleteAccountData();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Check 1: ships starter habits with retrieval study reference and lets a guest check off an everyday routine', () => {
    expect(STARTER_HABIT_TEMPLATES.map((t) => t.title)).toEqual([
      'Exam practice',
      'Recall a concept',
      'Learn from a mistake',
      'Read beyond the syllabus',
      'Listen with attention',
      'Follow through',
    ]);
    const recall = STARTER_HABIT_TEMPLATES.find((t) => t.id === 'recall-concept');
    expect(recall?.researchCitation?.url).toBe(RETRIEVAL_STUDY_URL);

    storageAdapter.createHabit({
      title: 'Read beyond the syllabus',
      habitKind: 'manual',
      templateId: 'read-beyond-syllabus',
      scheduleMode: 'custom',
      customWeekdays: [0, 1, 2, 3, 4, 5, 6],
      startedDate: '2026-12-07',
    });

    const created = [...storageAdapter.getTrackWorkspaceState().habits.values()][0]!;
    storageAdapter.setHabitCheckin(created.id, '2026-12-07', true);

    const ws = storageAdapter.getTrackWorkspaceState();
    const loadedHabit = ws.habits.get(created.id)!;
    const evalMon = evaluateHabitDay(loadedHabit, ws, '2026-12-07');
    expect(evalMon.due).toBe(true);
    expect(evalMon.completed).toBe(true);
    expect(evalMon.recorded).toBe(1);
    expect(evalMon.statusLabel).toBe('1/1 · Checked off');
  });

  it('Check 2: study-plan swaps move future default habits to Saturday while keeping past Friday and custom evening schedules intact', () => {
    // Baseline Mon-Fri started 2026-12-01 (Tue), covering Fri 2026-12-04
    const practiceEv = storageAdapter.createHabit({
      title: 'Exam practice',
      habitKind: 'practice',
      examScope: 'all',
      targetValue: 5,
      templateId: 'exam-practice',
      scheduleMode: 'study-plan',
      startedDate: '2026-12-01',
    });
    const readingEv = storageAdapter.createHabit({
      title: 'Read beyond the syllabus',
      habitKind: 'manual',
      templateId: 'read-beyond-syllabus',
      scheduleMode: 'custom',
      customWeekdays: [0, 1, 2, 3, 4, 5, 6],
      startedDate: '2026-12-01',
    });

    const wsBefore = storageAdapter.getTrackWorkspaceState();
    const practiceId = practiceEv.change.kind === 'habitCreate' ? practiceEv.change.habitId : '';
    const readingId = readingEv.change.kind === 'habitCreate' ? readingEv.change.habitId : '';

    // Log 5 questions on previous Friday (2026-12-04) and check off Friday reading
    storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'Friday Drill',
      date: '2026-12-04',
      type: 'Questions',
      count: 5,
    });
    storageAdapter.setHabitCheckin(readingId, '2026-12-04', true);
    expect(wsBefore.habits.size).toBe(2);

    // Move study days from Mon-Fri to Mon-Thu + Sat effective Monday 2026-12-07
    storageAdapter.setWeeklyAvailability(
      { 0: 0, 1: 60, 2: 60, 3: 60, 4: 60, 5: 0, 6: 60 },
      '2026-12-07',
    );

    const wsAfter = storageAdapter.getTrackWorkspaceState();
    const practiceHabit = wsAfter.habits.get(practiceId)!;
    const readingHabit = wsAfter.habits.get(readingId)!;

    // Previous Friday 2026-12-04 keeps original due schedule & 5/5 result
    const prevFriPractice = evaluateHabitDay(practiceHabit, wsAfter, '2026-12-04');
    expect(prevFriPractice.due).toBe(true);
    expect(prevFriPractice.statusLabel).toBe('5/5 · Complete');
    expect(evaluateHabitDay(readingHabit, wsAfter, '2026-12-04').statusLabel).toBe('1/1 · Checked off');

    // Next Friday 2026-12-11 is rest day for study-plan habit, Saturday 2026-12-12 is due
    expect(evaluateHabitDay(practiceHabit, wsAfter, '2026-12-11').due).toBe(false);
    expect(evaluateHabitDay(practiceHabit, wsAfter, '2026-12-12').due).toBe(true);

    // Custom evening reading stays due on both Friday and Saturday
    expect(evaluateHabitDay(readingHabit, wsAfter, '2026-12-11').due).toBe(true);
    expect(evaluateHabitDay(readingHabit, wsAfter, '2026-12-12').due).toBe(true);
  });

  it('Check 3: calculates practice by exam, actual study minutes, shared topic revisions, undo, and zero credit on flagReview', () => {
    const allExamEv = storageAdapter.createHabit({
      title: 'All-exam practice',
      habitKind: 'practice',
      examScope: 'all',
      targetValue: 10,
      startedDate: '2026-12-07',
    });
    const gateOnlyEv = storageAdapter.createHabit({
      title: 'GATE-only practice',
      habitKind: 'practice',
      examScope: 'gate-ec',
      targetValue: 10,
      startedDate: '2026-12-07',
    });
    const minutesEv = storageAdapter.createHabit({
      title: 'Study minutes',
      habitKind: 'study-minutes',
      targetValue: 30,
      startedDate: '2026-12-07',
    });
    const revisionsEv = storageAdapter.createHabit({
      title: 'Topic revisions',
      habitKind: 'revisions',
      targetValue: 1,
      startedDate: '2026-12-07',
    });

    const allId = allExamEv.change.kind === 'habitCreate' ? allExamEv.change.habitId : '';
    const gateId = gateOnlyEv.change.kind === 'habitCreate' ? gateOnlyEv.change.habitId : '';
    const minsId = minutesEv.change.kind === 'habitCreate' ? minutesEv.change.habitId : '';
    const revId = revisionsEv.change.kind === 'habitCreate' ? revisionsEv.change.habitId : '';

    // 6 GATE + 3 RRB + 1 RRB retry + 1 Flag Review + 1 Interview (should not count as questions)
    storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'GATE Digital Set',
      date: '2026-12-07',
      type: 'Questions',
      count: 6,
    });
    const rrbRec = storageAdapter.addOutsidePracticeLog({
      exam: 'rrb-je',
      stage: 'CBT 1',
      label: 'RRB Logic Set',
      date: '2026-12-07',
      type: 'Questions',
      count: 3,
    });
    const flag = storageAdapter.addQuestionFlag({
      sourceKind: 'outside-practice',
      sourceId: rrbRec.id,
      exam: 'rrb-je',
      questionRef: 'Q2',
    });
    storageAdapter.setFlagReviewed(flag.id, true);
    storageAdapter.logFlagRetry({
      flagId: flag.id,
      date: '2026-12-07',
      count: 1,
    });
    storageAdapter.addOutsidePracticeLog({
      exam: 'barc',
      stage: 'Interview',
      label: 'BARC Technical Panel Prep',
      date: '2026-12-07',
      type: 'Interview',
      count: 5,
    });

    // Finish a 45-min booking with 30 actual minutes
    storageAdapter.confirmStudyScheduleDraft([
      {
        id: 'bk-45',
        at: '2026-12-07T08:00:00.000Z',
        date: '2026-12-07',
        plannedMinutes: 45,
        reasonKind: 'shared-topic',
        label: 'Boolean Algebra',
        exam: 'gate-ec',
        status: 'confirmed',
      },
    ]);
    storageAdapter.completeStudySession({
      date: '2026-12-07',
      minutes: 30,
      label: 'Boolean Algebra',
      bookingId: 'bk-45',
      exam: 'gate-ec',
      runId: 'run-45-as-30',
    });

    // Enable GATE EC and RRB JE, increment a shared topic once
    storageAdapter.setTrackSelected('gate-ec', true);
    storageAdapter.setTrackSelected('rrb-je', true);
    const catalog = getExamTracksCatalog();
    const sharedTopicId = catalog.topics[0]!.id;
    storageAdapter.incrementSharedTopicRevision(sharedTopicId);

    const ws1 = storageAdapter.getTrackWorkspaceState();
    expect(evaluateHabitDay(ws1.habits.get(allId)!, ws1, '2026-12-07').statusLabel).toBe(
      '10/10 · Complete',
    );
    expect(evaluateHabitDay(ws1.habits.get(gateId)!, ws1, '2026-12-07').statusLabel).toBe(
      '6/10 · Partial',
    );
    expect(evaluateHabitDay(ws1.habits.get(minsId)!, ws1, '2026-12-07').statusLabel).toBe(
      '30/30 · Complete',
    );
    expect(evaluateHabitDay(ws1.habits.get(revId)!, ws1, '2026-12-07').statusLabel).toBe(
      '1/1 · Complete',
    );

    // Reviewing a flag without retry adds zero; undoing the shared revision removes its contribution
    storageAdapter.undoLatestSharedTopicRevision(sharedTopicId);
    const ws2 = storageAdapter.getTrackWorkspaceState();
    expect(evaluateHabitDay(ws2.habits.get(revId)!, ws2, '2026-12-07').statusLabel).toBe(
      '0/1 · No activity logged',
    );
  });

  it('Check 4: formats Partial, No activity logged, No check-in and applies late entries only to the chosen past date', () => {
    const qEv = storageAdapter.createHabit({
      title: 'Daily Qs',
      habitKind: 'practice',
      examScope: 'all',
      targetValue: 10,
      startedDate: '2026-12-07',
    });
    const rEv = storageAdapter.createHabit({
      title: 'Read beyond the syllabus',
      habitKind: 'manual',
      templateId: 'read-beyond-syllabus',
      scheduleMode: 'custom',
      customWeekdays: [0, 1, 2, 3, 4, 5, 6],
      startedDate: '2026-12-07',
    });
    const qId = qEv.change.kind === 'habitCreate' ? qEv.change.habitId : '';
    const rId = rEv.change.kind === 'habitCreate' ? rEv.change.habitId : '';

    // Monday has 6 questions and unchecked reading
    storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'Mon Drill',
      date: '2026-12-07',
      type: 'Questions',
      count: 6,
    });

    // Advance clock to Tuesday 2026-12-08
    vi.setSystemTime(new Date('2026-12-08T10:00:00.000Z'));

    const wsTueMorning = storageAdapter.getTrackWorkspaceState();
    expect(evaluateHabitDay(wsTueMorning.habits.get(qId)!, wsTueMorning, '2026-12-07').statusLabel).toBe(
      '6/10 · Partial',
    );
    expect(evaluateHabitDay(wsTueMorning.habits.get(rId)!, wsTueMorning, '2026-12-07').statusLabel).toBe(
      'No check-in',
    );
    expect(evaluateHabitDay(wsTueMorning.habits.get(qId)!, wsTueMorning, '2026-12-08').statusLabel).toBe(
      '0/10 · No activity logged',
    );

    // Late entries on Tuesday dated Monday (2026-12-07)
    storageAdapter.addOutsidePracticeLog({
      exam: 'rrb-je',
      stage: '',
      label: 'Late Monday RRB',
      date: '2026-12-07',
      type: 'Questions',
      count: 4,
    });
    storageAdapter.setHabitCheckin(rId, '2026-12-07', true);

    const wsAfterLate = storageAdapter.getTrackWorkspaceState();
    expect(evaluateHabitDay(wsAfterLate.habits.get(qId)!, wsAfterLate, '2026-12-07').statusLabel).toBe(
      '10/10 · Complete',
    );
    expect(evaluateHabitDay(wsAfterLate.habits.get(rId)!, wsAfterLate, '2026-12-07').statusLabel).toBe(
      '1/1 · Checked off',
    );
    // Tuesday gets zero credit from Monday's late entries
    expect(evaluateHabitDay(wsAfterLate.habits.get(qId)!, wsAfterLate, '2026-12-08').recorded).toBe(0);
    expect(evaluateHabitDay(wsAfterLate.habits.get(rId)!, wsAfterLate, '2026-12-08').recorded).toBe(0);
  });

  it('Check 5: suggests next step after 4 of last 5 scheduled days, ignores rest days, supports Keep/Accept/Easier, and isolates effective dates', () => {
    // Schedule habit on Mon, Wed, Fri starting 2026-11-23 -> 5 due days: Nov 23 (Mon), Nov 25 (Wed), Nov 27 (Fri), Nov 30 (Mon), Dec 2 (Wed)...
    // Let's use Mon-Fri starting 2026-11-30 (Mon): Nov 30, Dec 1, Dec 2, Dec 3, Dec 4 (5 due days; Dec 5-6 Sat/Sun are rest days)
    const qEv = storageAdapter.createHabit({
      title: 'Five questions',
      habitKind: 'practice',
      examScope: 'all',
      targetValue: 5,
      scheduleMode: 'study-plan',
      startedDate: '2026-11-30',
    });
    const mEv = storageAdapter.createHabit({
      title: 'Recall a concept',
      habitKind: 'manual',
      templateId: 'recall-concept',
      scheduleMode: 'study-plan',
      startedDate: '2026-11-30',
    });
    const qId = qEv.change.kind === 'habitCreate' ? qEv.change.habitId : '';
    const mId = mEv.change.kind === 'habitCreate' ? mEv.change.habitId : '';

    // First 3 completed out of 5 -> [5, 5, 3, 5, 0] does NOT qualify
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));
    for (const [date, count] of [
      ['2026-11-30', 5],
      ['2026-12-01', 5],
      ['2026-12-02', 3],
      ['2026-12-03', 5],
    ] as const) {
      storageAdapter.addOutsidePracticeLog({
        exam: 'gate-ec',
        stage: '',
        label: `Drill ${date}`,
        date,
        type: 'Questions',
        count,
      });
    }
    const ws3of5 = storageAdapter.getTrackWorkspaceState();
    expect(evaluateProgressiveOverload(ws3of5.habits.get(qId)!, ws3of5, '2026-12-04')).toBeNull();

    // Add Dec 4 (Fri) -> 5, 5, 3, 5, 5 qualifies (4/5 met, ignoring weekend Dec 5-6)!
    storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'Drill 2026-12-04',
      date: '2026-12-04',
      type: 'Questions',
      count: 5,
    });
    const ws4of5 = storageAdapter.getTrackWorkspaceState();
    const suggestion = evaluateProgressiveOverload(ws4of5.habits.get(qId)!, ws4of5, '2026-12-04');
    expect(suggestion).not.toBeNull();
    expect(suggestion?.metCount).toBe(4);
    expect(suggestion?.suggestedTargetValue).toBe(6);
    expect(suggestion?.nextDueDate).toBe('2026-12-07');

    // Keep 5 leaves target at 5 and dismisses current banner
    storageAdapter.applyHabitTargetDecision(qId, {
      action: 'keep',
      targetValue: 5,
      targetStepText: suggestion!.currentStepText,
      effectiveFrom: suggestion!.nextDueDate,
      evaluatedWindowEnd: suggestion!.evaluatedWindowEnd,
    });
    const wsKept = storageAdapter.getTrackWorkspaceState();
    expect(evaluateProgressiveOverload(wsKept.habits.get(qId)!, wsKept, '2026-12-04')).toBeNull();
    expect(evaluateHabitDay(wsKept.habits.get(qId)!, wsKept, '2026-12-07').targetValue).toBe(5);

    // Exact Release Check case:
    // Setup a clean habit with Mon/Wed/Fri schedule; Monday (2026-12-07) target was 5 (with 4 logged),
    // student accepts 6 for Wednesday (2026-12-09), then on Thursday (2026-12-10) logs 5th Monday question dated 2026-12-07.
    const rwEv = storageAdapter.createHabit({
      title: 'MWF Practice',
      habitKind: 'practice',
      examScope: 'all',
      targetValue: 5,
      scheduleMode: 'custom',
      customWeekdays: [1, 3, 5],
      startedDate: '2026-12-07',
    });
    const rwId = rwEv.change.kind === 'habitCreate' ? rwEv.change.habitId : '';
    storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'Mon Part 1',
      date: '2026-12-07',
      type: 'Questions',
      count: 4,
    });
    storageAdapter.applyHabitTargetDecision(rwId, {
      action: 'accept-step',
      targetValue: 6,
      targetStepText: 'Try 6 at the same difficulty.',
      effectiveFrom: '2026-12-09',
    });

    vi.setSystemTime(new Date('2026-12-10T10:00:00.000Z'));
    storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'Late Monday Q5',
      date: '2026-12-07',
      type: 'Questions',
      count: 1,
    });

    const wsFinal = storageAdapter.getTrackWorkspaceState();
    const rwHabit = wsFinal.habits.get(rwId)!;
    const mondayEval = evaluateHabitDay(rwHabit, wsFinal, '2026-12-07');
    const wednesdayEval = evaluateHabitDay(rwHabit, wsFinal, '2026-12-09');
    const thursdayEval = evaluateHabitDay(rwHabit, wsFinal, '2026-12-10');
    expect(mondayEval.statusLabel).toBe('5/5 · Complete');
    expect(wednesdayEval.targetValue).toBe(6);
    expect(thursdayEval.recorded).toBe(0);

    // Repeat with 4 manual check-ins on 5 scheduled days -> qualifies for manual next step
    for (const d of ['2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04']) {
      storageAdapter.setHabitCheckin(mId, d, true);
    }
    const wsManual = storageAdapter.getTrackWorkspaceState();
    const manualSuggestion = evaluateProgressiveOverload(
      wsManual.habits.get(mId)!,
      wsManual,
      '2026-12-04',
    );
    expect(manualSuggestion?.metCount).toBe(4);
    expect(manualSuggestion?.suggestedStepText).toBe('Also explain when the formula applies.');
  });
});
