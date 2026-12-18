import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getTrackProgressSummary, getExamTrackMeta } from '@/domain/exam-tracks';
import { getLocalTodayDate, daysRemaining } from '@/domain/days-remaining';
import { calendarDateLabel } from '@/domain/exam-dates';
import { useExamCalendar } from '@/features/countdown/useExamCalendar';
import { evaluateHabitDay } from '@/domain/habits';
import {
  addDaysToIsoDate,
  computeTodayRecommendation,
  weekdayOfIsoDate,
} from '@/domain/study-planner';
import type { QuestionFlag, TodaySessionRecommendation, TrackWorkspaceState } from '@/domain/types';
import { contentLoader } from '@/data/content/loader';
import { countTopicProgress, getDailyPace } from '@/ui/StudyMetrics';
import { HabitWeek } from '@/features/habits/HabitWeek';
import { startFocusSession } from '@/features/focus/start-focus-session';
import { buildLocalStudyPlan } from './study-coach-planner';
import './StudyCoachSidebar.css';

import { StudyAssistant } from './StudyAssistant';
import { useCoachLock } from './exam-lock';

type CoachView = 'week' | 'plan' | 'assistant';

function getCurrentView(pathname: string): string {
  if (pathname === '/') return 'Today';
  const segment = pathname.split('/')[1];
  return segment ? segment.charAt(0).toUpperCase() + segment.slice(1) : 'Today';
}

function findOpenFlag(workspace: TrackWorkspaceState): QuestionFlag | undefined {
  return [...workspace.flags.values()]
    .filter((flag) => !flag.reviewed)
    .sort((a, b) => a.at.localeCompare(b.at))[0];
}

function findConfirmedToday(workspace: TrackWorkspaceState, today: string) {
  return workspace.bookings.find((booking) => booking.date === today && booking.status === 'confirmed');
}

function getContextRecommendation(
  today: string,
  workspace: TrackWorkspaceState,
  catalog: ReturnType<typeof getExamTracksCatalog>,
): TodaySessionRecommendation {
  const recommendation = computeTodayRecommendation({ todayLocal: today, catalog, workspace });
  const openFlag = findOpenFlag(workspace);

  if (!recommendation.flagId && openFlag) {
    return { ...recommendation, flagId: openFlag.id };
  }

  return recommendation;
}

export function StudyCoachSidebar() {
  const {owner,locked} = useCoachLock();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [workspace, setWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());
  const { today, upcoming, planningWorkspace, active, target } = useExamCalendar(workspace);
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<CoachView>('week');
  const [durationInput, setDurationInput] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const saveLockRef = useRef(false);

  useEffect(() => {
    const reload = () => setWorkspace(storageAdapter.getTrackWorkspaceState());
    reload();
    return storageAdapter.subscribe(reload);
  }, []);

  const recommendation = useMemo(
    () => getContextRecommendation(today, planningWorkspace, catalog),
    [today, planningWorkspace, catalog],
  );
  const existingBooking = useMemo(() => findConfirmedToday(workspace, today), [workspace, today]);
  const loggedToday = workspace.studySessions.filter((entry) => entry.date === today)
    .reduce((sum, entry) => sum + entry.minutes, 0);
  const savedSchedule = [...workspace.availabilityHistory].reverse()
    .find((entry) => entry.at && entry.effectiveFrom <= today);
  const plannedAvailability = existingBooking?.plannedMinutes ??
    Math.max(0, (savedSchedule?.availability[weekdayOfIsoDate(today)] ?? 0) - loggedToday);
  const hasConfirmedPlan = Boolean(existingBooking?.tasks?.length);
  const parsedDuration = Number(durationInput);
  const duration = durationInput && Number.isInteger(parsedDuration) ? parsedDuration : 0;
  const isDurationValid = duration >= (existingBooking ? 1 : 5) && duration <= (existingBooking?.plannedMinutes ?? 1440) &&
    (existingBooking !== undefined || plannedAvailability <= 0 || duration <= plannedAvailability);
  const openFlag = findOpenFlag(workspace);
  const studyPlan = useMemo(
    () => existingBooking?.tasks ?? (isDurationValid ? buildLocalStudyPlan(duration, recommendation, openFlag) : []),
    [duration, isDurationValid, recommendation, openFlag, existingBooking],
  );
  const activeTrack = active ?? recommendation.exam ?? workspace.selectedTracks[0];
  const activeTrackMeta = activeTrack ? getExamTrackMeta(catalog, activeTrack) : undefined;
  const trackProgress = activeTrack
    ? getTrackProgressSummary(catalog, workspace, activeTrack)
    : { studiedCount: 0, totalCount: 0 };
  const nextMilestone = upcoming[0];
  const upcomingExam = nextMilestone && getExamTrackMeta(catalog, nextMilestone.exam);
  const daysToExam = nextMilestone ? daysRemaining(today, nextMilestone.date) : null;
  const thisWeekStart = addDaysToIsoDate(today, -weekdayOfIsoDate(today));
  const thisWeekSessions = workspace.studySessions.filter(
    (session) => session.date >= thisWeekStart && session.date <= today,
  );
  const thisWeekMinutes = thisWeekSessions.reduce((total, session) => total + session.minutes, 0);
  const scheduledHabits = [...workspace.habits.values()]
    .map((habit) => evaluateHabitDay(habit, workspace, today))
    .filter((day) => day.due);
  const habitsDone = scheduledHabits.filter((day) => day.completed).length;
  const openFlagCount = [...workspace.flags.values()].filter((flag) => !flag.reviewed).length;
  const activeRun = storageAdapter.getActiveRun();
  const currentView = getCurrentView(pathname);
  const targetDate = target?.exam === 'gate-ec' ? target.date : undefined;
  const syllabus = contentLoader.getSyllabus('gate-ece');
  const counts = countTopicProgress(syllabus?.topics ?? [], storageAdapter.getAllProgress());
  const pace = getDailyPace(counts, targetDate ? daysRemaining(today, targetDate) : null);
  const mistake = storageAdapter.getBlunders().find((entry) => entry.source === 'custom' && !entry.resolved);
  const missedIds = new Set(storageAdapter.getMissedQuestionIds());
  const missed = contentLoader.getPapers('gate-ece').flatMap((paper) => paper.questions)
    .find((question) => missedIds.has(question.id));
  const missedTopic = syllabus?.topics.find((topic) => topic.id === missed?.topicId);
  const reviewLabel = openFlag?.sourceLabel || openFlag?.questionRef || mistake?.title || missedTopic?.name;

  useEffect(() => {
    if (isOpen) panelRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (existingBooking) {
      setDurationInput(String(existingBooking.plannedMinutes));
    } else if (plannedAvailability > 0) {
      setDurationInput(String(plannedAvailability));
    } else {
      setDurationInput('');
    }
  }, [existingBooking?.id, existingBooking?.plannedMinutes, plannedAvailability, today]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !isOpen) return;
      if (panelRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        setIsOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen]);

  const handleConfirmPlan = () => {
    if (!isDurationValid || saveLockRef.current) return;
    saveLockRef.current = true;
    setIsSaving(true);
    setStatusMessage('');

    try {
      const currentWorkspace = storageAdapter.getTrackWorkspaceState();
      const currentBooking = findConfirmedToday(currentWorkspace, today);
      if (currentBooking?.tasks || currentBooking?.id !== existingBooking?.id || today !== getLocalTodayDate()) {
        setWorkspace(currentWorkspace);
        setStatusMessage('Your schedule changed. Review the current slot.');
        return;
      }

      const id = currentBooking?.id ?? `coach-${today}-${currentWorkspace.bookings.filter(b => b.date === today).length}`;
      storageAdapter.confirmStudyScheduleDraft([{
        ...(currentBooking ?? {
          id, at: new Date().toISOString(), date: today, plannedMinutes: duration,
          reasonKind: recommendation.reasonKind, label: recommendation.title,
          exam: recommendation.exam, topicId: recommendation.topicId,
          milestoneId: recommendation.milestoneId, flagId: recommendation.flagId, status: 'confirmed',
        }),
        tasks: studyPlan,
      }]);

      const updatedWorkspace = storageAdapter.getTrackWorkspaceState();
      const savedBooking = updatedWorkspace.bookings.find((booking) => booking.id === id);
      if (!savedBooking?.tasks) throw new Error('Polaris could not confirm this study slot.');
      setWorkspace(updatedWorkspace);
      setStatusMessage('Plan added to Today. Start Focus whenever you are ready.');
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Polaris could not save this plan.');
    } finally {
      setIsSaving(false);
      saveLockRef.current = false;
    }
  };

  const handleStartFocus = () => {
    if (activeRun) {
      setIsOpen(false);
      navigate('/focus');
      return;
    }
    if (!hasConfirmedPlan || !isDurationValid) return;
    const booking = findConfirmedToday(storageAdapter.getTrackWorkspaceState(), today);
    if (!booking?.tasks) return;
    setIsOpen(false);
    startFocusSession(computeTodayRecommendation({
      todayLocal: today, workspace: storageAdapter.getTrackWorkspaceState(), catalog,
    }), navigate);
  };

  const handleClose = () => {
    setIsOpen(false);
    launcherRef.current?.focus();
  };

  const weekSummary = (
    <>
      <div className="study-coach-summary">
        <div className="study-coach-stat">
          <strong>{thisWeekMinutes}<span>m</span></strong>
          <span>studied this week</span>
        </div>
        <div className="study-coach-stat">
          <strong>{scheduledHabits.length ? <>{habitsDone}<span> / {scheduledHabits.length}</span></> : 'None due'}</strong>
          <span>habits done today</span>
        </div>
        <div className="study-coach-stat">
          <strong>{trackProgress.studiedCount}<span> / {trackProgress.totalCount}</span></strong>
          <span>{activeTrackMeta?.name ?? 'exam'} topics studied</span>
        </div>
      </div>
      {pace !== null && <p className="study-coach-detail">GATE pace · {pace} lectures per day</p>}
      {reviewLabel && <p className="study-coach-detail">Revisit · {reviewLabel}</p>}
      {!workspace.studySessions.length && !workspace.habits.size && !reviewLabel && (
        <p className="study-coach-detail">Log a study session or check in on a habit to start your weekly summary.</p>
      )}
      <HabitWeek workspace={workspace} today={today} />
      <div className="study-coach-next">
        <div>
          <span className="study-coach-section-label">Next focus</span>
          <p>{recommendation.title}</p>
          {nextMilestone && upcomingExam && (
            <small>{upcomingExam.name} · {calendarDateLabel(nextMilestone)} · {daysToExam === 0 ? 'Today' : daysToExam + (daysToExam === 1 ? ' day left' : ' days left')}</small>
          )}
        </div>

      </div>
      {openFlagCount > 0 && (
        <p className="study-coach-flag-count">
          <span aria-hidden="true">↻</span>
          {openFlagCount} {openFlagCount === 1 ? 'flagged question' : 'flagged questions'} ready to revisit
        </p>
      )}
    </>
  );

  const planContent = (
    <>
      <div className="study-coach-plan-heading">
        <h3>Plan today’s slot</h3>

      </div>
      <label className="study-coach-duration-label" htmlFor="study-coach-duration">
        {existingBooking ? 'Confirmed session length' : 'Minutes available today'}
      </label>
      <div className="study-coach-duration-field">
        <input
          id="study-coach-duration"
          aria-label="Minutes available today"
          type="number"
          min={existingBooking ? 1 : 5}
          max={plannedAvailability || 1440}
          step={1}
          inputMode="numeric"
          placeholder={plannedAvailability > 0 ? String(plannedAvailability) : 'e.g. 40'}
          value={durationInput}
          readOnly={Boolean(existingBooking)}
          onChange={(event) => {
            setDurationInput(event.target.value);
            setStatusMessage('');
          }}
        />
        <span>minutes</span>
      </div>
      {plannedAvailability > 0 && !existingBooking && (
        <p className="study-coach-availability-note">Based on your {plannedAvailability}-minute opening today.</p>
      )}
      {!plannedAvailability && !existingBooking && (
        <p className="study-coach-availability-note">Enter the time you have for this session.</p>
      )}
      {durationInput && !isDurationValid && (
        <p role="alert" className="study-coach-validation">
          {plannedAvailability > 0 && duration > plannedAvailability
            ? `Your available opening is ${plannedAvailability} minutes.`
            : 'Enter a whole number from 5 to 1,440 minutes.'}
        </p>
      )}

      <ol className="study-coach-plan-list" aria-label="Study slot plan">
        {studyPlan.map((task, index) => (
          <li key={`${task.kind}-${index}`}>
            <span className="study-coach-minutes">{task.minutes} min</span>
            <span>{task.label}</span>
          </li>
        ))}
      </ol>
      {studyPlan.length > 0 && (
        <p className="study-coach-plan-total">Plan total <strong>{studyPlan.reduce((sum, task) => sum + task.minutes, 0)} min</strong></p>
      )}
      {hasConfirmedPlan ? (
        <button key="start-focus" type="button" className="study-coach-primary"
          onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }}
          onClick={(event) => { if (event.detail < 2) handleStartFocus(); }}>
          {activeRun ? 'Continue Focus' : 'Start Focus'}
        </button>
      ) : (
        <button key="confirm-plan" type="button" className="study-coach-primary" disabled={!isDurationValid || isSaving} onClick={handleConfirmPlan}>
          {isSaving ? 'Saving…' : 'Add plan to Today'}
        </button>
      )}
      {statusMessage && <p className="study-coach-status" role="status">{statusMessage}</p>}
    </>
  );

  return (
    <div className="study-coach-widget">
      {isOpen && (
        <section
          id="polaris-study-coach-panel"
          ref={panelRef}
          className="study-coach-panel"
          role="dialog"
          aria-labelledby="study-coach-title"
          tabIndex={-1}
        >
          <header className="study-coach-header">
            <div className="study-coach-title-group">
              <h2 id="study-coach-title">Study guide</h2>
              <span className="study-coach-context">Reading {currentView}{activeTrackMeta ? ` · ${activeTrackMeta.name}` : ''}</span>
            </div>
            <button type="button" className="study-coach-close" onClick={handleClose} aria-label="Minimize study guide">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg>
            </button>
          </header>
          {locked ? <p className="coach-lock" role="status">Study guide is paused during an exam. Submit or discard your timed practice to continue.</p> : <>
          <nav className="study-coach-actions" aria-label="Study guide actions">
            <button type="button" aria-pressed={view === 'week'} onClick={() => { setView('week'); setStatusMessage(''); }}>
              Review my week
            </button>
            <button type="button" aria-pressed={view === 'plan'} onClick={() => { setView('plan'); setStatusMessage(''); }}>
              Plan a study slot
            </button>
            <button type="button" aria-pressed={view === 'assistant'} onClick={() => { setView('assistant'); setStatusMessage(''); }}>Study AI</button>
          </nav>
          <div className="study-coach-body" key={view}>
            {view === 'week' ? weekSummary : view === 'plan' ? planContent :
              <StudyAssistant key={owner} workspace={workspace} recommendation={recommendation}/>}
          </div>
          <footer className="study-coach-footer">
            <span className="study-coach-local-mark" aria-hidden="true" />
            <span>{view === 'assistant' ? 'Private on this device · No cloud requests' : 'Uses your saved Polaris study records'}</span>
          </footer>
          </>}
        </section>
      )}
      <button
        ref={launcherRef}
        type="button"
        className="study-coach-launcher"
        aria-label={isOpen ? 'Study guide open' : 'Open study guide'}
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'polaris-study-coach-panel' : undefined}
        onClick={() => setIsOpen((open) => !open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.75 14.15 9.85 21.25 12l-7.1 2.15L12 21.25l-2.15-7.1L2.75 12l7.1-2.15L12 2.75Z" />
          <path d="m19 2 .75 2.25L22 5l-2.25.75L19 8l-.75-2.25L16 5l2.25-.75L19 2Z" />
        </svg>
      </button>
    </div>
  );
}
