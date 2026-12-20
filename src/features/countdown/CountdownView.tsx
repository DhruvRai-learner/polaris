import React, { useState, useEffect, useMemo } from 'react';
import { Link, useInRouterContext, useNavigate } from 'react-router-dom';
import { daysRemaining, isValidCalendarDate } from '@/domain/days-remaining';
import { calendarDateLabel } from '@/domain/exam-dates';
import { useExamCalendar } from './useExamCalendar';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { contentLoader } from '@/data/content/loader';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getExamTrackMeta, getTrackProgressSummary, getGateTopicsForSharedTopic } from '@/domain/exam-tracks';
import {
  computeTodayRecommendation,
  evaluateAvailabilityChange,
  findMissedBookingsAndCatchUpSlots,
} from '@/domain/study-planner';
import { Button } from '@/ui/Button';
import { CountdownCompass } from './CountdownCompass';
import { StudyWeek } from './StudyWeek';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { countTopicProgress, StudyMetrics } from '@/ui/StudyMetrics';
import { HabitsTodaySection } from '@/features/habits/HabitsTodaySection';
import {SetupActions, StudySetup} from '@/features/setup/StudySetup';
import {evaluateHabitDay} from '@/domain/habits';
import {weekdayOfIsoDate} from '@/domain/study-planner';
import { startFocusSession } from '@/features/focus/start-focus-session';
import type { MockLogEntry } from '@/domain/types';
import './CountdownView.css';
import './TodayOverview.css';

function countdownLabel(days: number) {
  return days === 0 ? 'Today' : days + (days === 1 ? ' day left' : ' days left');
}

function validateTargetDate(value: string, gate: boolean): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return gate ? 'Official window start date is required.' : 'Enter an exam date.';
  }
  if (!isValidCalendarDate(trimmed)) {
    return 'Enter a valid date in YYYY-MM-DD format.';
  }
  return null;
}

function validatePaperDay(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!isValidCalendarDate(trimmed)) {
    return 'Enter a valid paper day in YYYY-MM-DD format.';
  }
  return null;
}

export const CountdownView: React.FC = () => {
  const inRouter = useInRouterContext();
  const navigate = inRouter ? useNavigate() : null;
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [isEditing, setIsEditing] = useState(false);
  const [setup,setSetup]=useState(false);
  const [editDate, setEditDate] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editPaperDay, setEditPaperDay] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);
  const [paperDayError, setPaperDayError] = useState<string | null>(null);
  const [trackWorkspace, setTrackWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());

  const reloadTarget = () => setTrackWorkspace(storageAdapter.getTrackWorkspaceState());

  useEffect(() => {
    reloadTarget();
    return storageAdapter.subscribe(reloadTarget);
  }, []);

  const { today: todayLocal, target: pinDate, active, gate: target, upcoming, planningWorkspace } = useExamCalendar(trackWorkspace);
  const pin = catalog.tracks.find(t => t.id === trackWorkspace.primaryExam);
  const activeName = catalog.tracks.find(t => t.id === active)?.name;
  const gateTarget = active === 'gate-ec';
  useEffect(() => { setIsEditing(false); }, [active]);
  const effectiveTargetDate = pinDate?.date;
  const remaining = effectiveTargetDate ? daysRemaining(todayLocal,effectiveTargetDate) : null;
  const due = [...trackWorkspace.habits.values()].map(h=>evaluateHabitDay(h,trackWorkspace,todayLocal)).filter(day=>day.due);
  const minutes = trackWorkspace.studySessions.filter(s=>s.date===todayLocal).reduce((n,s)=>n+s.minutes,0);
  const goal = trackWorkspace.availability[weekdayOfIsoDate(todayLocal)];

  const todayRecommendation = useMemo(
    () =>
      computeTodayRecommendation({
        todayLocal,
        catalog,
        workspace: planningWorkspace,
      }),
    [todayLocal, catalog, planningWorkspace],
  );

  const catchUpSuggestions = useMemo(
    () =>
      findMissedBookingsAndCatchUpSlots({
        todayLocal,
        availability: trackWorkspace.availability,
        bookings: trackWorkspace.bookings,
      }),
    [todayLocal, trackWorkspace.availability, trackWorkspace.bookings],
  );

  const conflictPreview = useMemo(
    () =>
      evaluateAvailabilityChange({
        todayLocal,
        nextAvailability: trackWorkspace.availability,
        bookings: trackWorkspace.bookings,
      }),
    [todayLocal, trackWorkspace.availability, trackWorkspace.bookings],
  );

  const handleStartTodaySession = () => {
    if (navigate) startFocusSession(todayRecommendation, navigate);
  };

  const handleToggleEdit = () => {
    const next = !isEditing;
    setIsEditing(next);
    setDateError(null);
    if (next) {
      const hasPaperDay = gateTarget && target?.paperDay && (!pinDate || pinDate.date === target.paperDay);
      setEditDate(hasPaperDay ? target.date : pinDate?.published?.endDate ? '' : pinDate?.date ?? '');
      setEditLabel(pinDate?.published?.endDate ? activeName ?? '' : pinDate?.label ?? activeName ?? '');
      setEditPaperDay(hasPaperDay ? target.paperDay ?? '' : '');
    }
  };

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const nextDateError = validateTargetDate(editDate, gateTarget);
    const nextPaperDayError = validatePaperDay(editPaperDay);
    setDateError(nextDateError);
    setPaperDayError(nextPaperDayError);

    if (nextDateError || nextPaperDayError) {
      return;
    }

    const exam = active;
    if (!exam) return;
    if (pinDate && !pinDate.published && !pinDate.fromTarget) storageAdapter.removeMilestone(pinDate.id);
    storageAdapter.saveMilestone({exam,kind:'exam',date:editPaperDay||editDate,label:editLabel.trim()||pin?.name||'GATE EC'});
    if(exam==='gate-ec') storageAdapter.setTarget({
      examId:'gate-ece',date:editDate.trim(),label:editLabel.trim() || 'Exam window opens',
      source:'student',paperDay:editPaperDay.trim() || undefined,updatedAt:new Date().toISOString(),
    });

    setDateError(null);
    setPaperDayError(null);
    setIsEditing(false);
  };

  const topicProgress = storageAdapter.getAllProgress();
  const allTopics = contentLoader.getSyllabus('gate-ece')?.topics ?? [];
  const counts = countTopicProgress(allTopics, topicProgress);
  const activeRun = storageAdapter.getActiveRun();
  const runLabel =
    activeRun?.taskLabel ||
    allTopics.find((topic) => topic.id === activeRun?.topicId)?.name;
  const mocks = storageAdapter.getMocks();
  const latestMock = mocks.reduce<MockLogEntry | undefined>((latest, mock) => {
    if (mock.date <= todayLocal && (!latest || mock.date >= latest.date)) {
      return mock;
    }
    return latest;
  }, undefined);
  const booking = trackWorkspace.bookings.find(item => item.id === todayRecommendation.bookingId);
  const sharedId = activeRun ? activeRun.sharedTopicId : todayRecommendation.topicId;
  const relatedTopicIds = sharedId
    ? getGateTopicsForSharedTopic(catalog, sharedId)
    : [];
  const topicId = activeRun?.kind === 'mission' ? activeRun.topicId :
    relatedTopicIds.find(id => topicProgress[id]?.status !== 'mastered') ?? relatedTopicIds[0];
  const topic = allTopics.find(item => item.id === topicId);
  const nearest = upcoming[0];
  const sameDeadline = Boolean(pinDate && pinDate === nearest);
  const examName = pin?.name ?? activeName;
  const examYear = effectiveTargetDate?.slice(0, 4);
  const showMission = !activeRun && !booking && !todayRecommendation.flagId
    && (!todayRecommendation.milestoneId || (nearest?.published && nearest.exam === 'gate-ec'))
    && Boolean(topic && contentLoader.getMission(topic.id));
  const topicQuery = topic ? '?topicId=' + encodeURIComponent(topic.id) : '';
  const subject = sharedId ? trackWorkspace.topics.get(sharedId)?.name : undefined;
  const sessionTitle = activeRun ? runLabel ?? 'Focus session' : booking ? booking.label :
    showMission && topic ? topic.name : subject ?? todayRecommendation.title;
  const practiceUrl = topic && contentLoader.getQuestionsForTopic(topic.id).length && (!todayRecommendation.exam || todayRecommendation.exam==='gate-ec')
    ? '/practice'+topicQuery : '/practice?tab=log'+(sharedId?'&sharedTopic='+encodeURIComponent(sharedId):'');
  const onboarding=storageAdapter.getProfile().onboarding;
  const formattedDate = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Date(date + 'T12:00:00').toLocaleDateString('en-GB', options);
  return (
    <div className="countdown-view">
      <div className="countdown-header">
        <div>
          <h1 className="countdown-title">Today</h1>
          <p className="countdown-subtitle">
            {formattedDate(todayLocal, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>

        <button className="target-edit" onClick={()=>active ? handleToggleEdit() : setSetup(true)}>
          {isEditing ? 'Cancel' : 'Edit Target Date'}
        </button>
      </div>
      {onboarding!=='complete' && <SetupActions workspace={trackWorkspace}/>}
      {setup && <StudySetup workspace={trackWorkspace} close={()=>setSetup(false)}/>}
      <div className="today-overview">
      <section className={sameDeadline ? 'date-pair date-pair--shared' : 'date-pair'} aria-label="Exam countdown">
        <button type="button" className="pin-control" aria-label={pin ? 'Change primary exam, '+pin.name : 'Choose exam'} aria-describedby="primary-timing" onClick={()=>setSetup(true)}>
          <span className="today-kicker"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m7 3 6 6m-1-1-4 3-3-3 3-4m-5 3 6 6m-3-3-4 4"/></svg>{pin ? 'Pinned' : examName ? 'Suggested exam' : 'Primary exam'}</span>
          <strong>{examName ?? 'Choose exam'}{examYear && !examName?.includes(examYear) ? ' ' + examYear : ''} <svg className="pin-chevron" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m3 5 4 4 4-4" stroke="currentColor" fill="none" strokeWidth="1.5"/></svg></strong>
          <span className="exam-timing" id="primary-timing">
            {!pin && examName && <span className="sr-only">Suggested exam, {examName}. </span>}
            <span className="days-left">{remaining === null ? (active ? 'Add a date' : 'Confirm a suggestion') : countdownLabel(remaining)}</span>
            {pinDate && <span>{gateTarget && target?.paperDay === effectiveTargetDate ? 'Paper day · ' : ''}{calendarDateLabel(pinDate)}</span>}
          </span>
        </button>
        <Link to="/tracker?tab=plan">
          <span className="today-kicker"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2"/><path d="M5 1v4m6-4v4M2 7h12"/></svg>Up next</span>
          <strong>{nearest?.label ?? 'Add a deadline'}</strong>
          {!sameDeadline && <span className="exam-timing">
            <span className="days-left">{nearest ? countdownLabel(daysRemaining(todayLocal, nearest.date)) : 'Exam or mock'}</span>
            {nearest && <span>{calendarDateLabel(nearest)}</span>}
          </span>}
        </Link>
      </section>

      {isEditing && (
        <form
          noValidate
          onSubmit={handleSaveTarget}
          className="countdown-edit-form"
        >
          <h2 className="countdown-form-title">Target Date Settings</h2>
          {pinDate?.published && <p>{pinDate.label} · {calendarDateLabel(pinDate)}. Enter the date on your admit card to override it.</p>}

          <div>
            <label htmlFor="target-date" className="countdown-field-label">
              {gateTarget ? 'Exam date or official window start date' : 'Exam date'} (YYYY-MM-DD)
            </label>
            <input
              id="target-date"
              type="date"
              value={editDate}
              onChange={(e) => {
                const next = e.target.value;
                setEditDate(next);
                if (dateError) {
                  setDateError(validateTargetDate(next, gateTarget));
                }
              }}
              onBlur={() => setDateError(validateTargetDate(editDate, gateTarget))}
              className="countdown-input font-mono tabular-nums"
              {...getFieldValidationProps(dateError, 'target-date-error')}
            />
            <FieldError id="target-date-error" error={dateError} />
          </div>

          <div>
            <label htmlFor="target-label" className="countdown-field-label">
              Label
            </label>
            <input
              id="target-label"
              type="text"
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              placeholder="e.g. Exam window opens"
              className="countdown-input"
            />
          </div>

          {gateTarget && <div>
            <label htmlFor="target-paper-day" className="countdown-field-label">
              Your Specific Paper Day (Overrides window once scheduled)
            </label>
            <input
              id="target-paper-day"
              type="date"
              value={editPaperDay}
              onChange={(e) => {
                const next = e.target.value;
                setEditPaperDay(next);
                if (paperDayError) {
                  setPaperDayError(validatePaperDay(next));
                }
              }}
              onBlur={() => setPaperDayError(validatePaperDay(editPaperDay))}
              className="countdown-input font-mono tabular-nums"
              {...getFieldValidationProps(paperDayError, 'target-paper-day-error')}
            />
            <FieldError id="target-paper-day-error" error={paperDayError} />
          </div>}

          <div className="countdown-form-actions">
            <Button type="submit" variant="primary">
              Save Target
            </Button>
            <Button
              type="button"
              variant="quiet"
              onClick={() => {
                setIsEditing(false);
                setDateError(null);
                setPaperDayError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

        <section className="today-mission" aria-label="Next Study Session">
          <CountdownCompass />
          <span className="today-kicker">{activeRun ? 'Session in progress' : booking ? 'Confirmed slot' : showMission ? 'Next mission' : 'Suggested session'} · {activeRun?.limitMinutes ?? todayRecommendation.plannedMinutes} min</span>
          <h2>{sessionTitle}</h2>
          <p>{activeRun ? 'Your timer is running. Pick up where you left off.' : booking ? (booking.exam ? 'Planned for '+(catalog.tracks.find(t=>t.id===booking.exam)?.name ?? booking.exam)+' today.' : 'Planned for today.') : nearest && todayRecommendation.milestoneId && subject ?
            'Prepare for '+nearest.label+(pin && pin.id!==nearest.exam && pin.stages.some(stage=>stage.topics.includes(sharedId ?? '')) ?
              ' and review a topic shared with '+pin.name+'.' : ' with a focused study session.') : todayRecommendation.subtitle}</p>
          {booking?.tasks?.length && !activeRun ? <ul className="today-task-list">{booking.tasks.map(task =>
            <li key={task.kind}><strong>{task.minutes} min</strong> · {task.label}</li>)}</ul> : null}
          <div className="today-session-actions">
            {showMission ? <Link className="today-start" to={'/missions' + topicQuery}>Open mission checklist <span aria-hidden="true">→</span></Link>
              : <button className="today-start" onClick={handleStartTodaySession}>
                {activeRun ? 'Resume session' : booking ? 'Start my ' + booking.plannedMinutes + '-minute session' : 'Start study session'} <span aria-hidden="true">→</span>
              </button>}
            <div className="today-links">
              <Link to={practiceUrl}>{topic ? 'Practice this topic' : 'Open practice'}</Link>
              <Link to="/tracker?tab=plan">Open Planner</Link>
            </div>
          </div>
        </section>
        <section className="daily-readout">
          <div><h2>Daily progress</h2><Link to="/tracker">Tracker →</Link></div>
          <div>Study time <strong>{minutes} {goal ? '/ '+goal : ''} min</strong></div>
          {goal>0 && <progress value={Math.min(minutes,goal)} max={goal} aria-label="Minutes studied"/>}
          <div>Habits <strong>{due.length ? due.filter(day=>day.completed).length+' / '+due.length : 'None due'}</strong></div>
          <div>Study days <strong>{Object.values(trackWorkspace.availability).filter(n=>n>0).length} / 7</strong></div>
        </section>
      </div>
      <StudyMetrics counts={counts} remainingDays={remaining} workspace={trackWorkspace}
        mistakeCount={storageAdapter.getMissedQuestionIds().length} />
      <StudyWeek today={todayLocal} workspace={trackWorkspace} />

      {catchUpSuggestions.length > 0 && (
        <section
          className="countdown-next-card countdown-session-card"
          aria-label="Missed Session Catch-Up"
        >
          <div className="countdown-session-info">
            <span className="countdown-eyebrow">Catch-Up Suggestion</span>
            <h2 className="countdown-next-title">{catchUpSuggestions[0]!.booking.label}</h2>
            <p className="countdown-next-body font-mono tabular-nums">
              Missed {catchUpSuggestions[0]!.booking.date} · Move to next free slot{' '}
              {catchUpSuggestions[0]!.suggestedDate} ({catchUpSuggestions[0]!.suggestedMinutes} min)?
            </p>
          </div>
          <div className="countdown-next-actions">
            <Button
              type="button"
              variant="primary"
              onClick={() =>
                storageAdapter.applyBookingResolution(
                  catchUpSuggestions[0]!.booking.id,
                  'accept_catchup',
                  catchUpSuggestions[0]!.suggestedDate,
                )
              }
            >
              Accept Move to {catchUpSuggestions[0]!.suggestedDate}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                storageAdapter.applyBookingResolution(
                  catchUpSuggestions[0]!.booking.id,
                  'decline_catchup',
                )
              }
            >
              Decline Catch-up
            </Button>
          </div>
        </section>
      )}

      {conflictPreview.conflicts.length > 0 && (
        <section
          className="countdown-next-card countdown-session-card"
          aria-label="Availability Conflict Preview"
        >
          <div className="countdown-session-info">
            <span className="countdown-eyebrow">Schedule Conflict</span>
            <h2 className="countdown-next-title">{conflictPreview.conflicts[0]!.booking.label}</h2>
            <p className="countdown-next-body font-mono tabular-nums">
              Confirmed {conflictPreview.conflicts[0]!.booking.date} exceeds updated availability (
              {conflictPreview.conflicts[0]!.availableMinutes} min free). Keep or move?
            </p>
          </div>
          <div className="countdown-next-actions">
            {conflictPreview.conflicts[0]!.suggestedDate && (
              <Button
                type="button"
                variant="primary"
                onClick={() =>
                  storageAdapter.applyBookingResolution(
                    conflictPreview.conflicts[0]!.booking.id,
                    'move_conflict',
                    conflictPreview.conflicts[0]!.suggestedDate,
                  )
                }
              >
                Move to {conflictPreview.conflicts[0]!.suggestedDate}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                storageAdapter.applyBookingResolution(
                  conflictPreview.conflicts[0]!.booking.id,
                  'keep_conflict',
                )
              }
            >
              Keep Confirmed
            </Button>
          </div>
        </section>
      )}

      {/* Focal Action Card: What to study next */}
      <HabitsTodaySection workspace={trackWorkspace} todayLocal={todayLocal} />

      {/* Quick Status Hairline Strip / Cards */}
      <div className="countdown-metrics-strip">
        <div className="countdown-metric-item">
          <h2 className="countdown-metric-heading">
            Latest Mock Score
          </h2>
          {latestMock ? (
            <div>
              <div className="countdown-metric-value font-mono tabular-nums">
                {latestMock.score ?? 0}{' '}
                <span className="countdown-metric-denom">
                  / {latestMock.maxScore ?? 100}
                </span>
              </div>
              <p className="countdown-metric-meta">
                {latestMock.label} (<span className="font-mono tabular-nums">{latestMock.date}</span>)
              </p>
            </div>
          ) : (
            <p className="countdown-empty-note">
              {mocks.length
                ? 'Your logged mock tests are dated in the future.'
                : 'No mock tests recorded yet.'}
            </p>
          )}
        </div>

        <div className="countdown-metric-item">
          <h2 className="countdown-metric-heading">
            Active Run
          </h2>
          {activeRun ? (
            <div>
              <div className="countdown-run-active">
                Session in progress
              </div>
              <Link to="/focus" className="countdown-run-link">
                View deadline timer →
              </Link>
            </div>
          ) : (
            <div>
              <div className="countdown-run-idle">
                No active session
              </div>
              <Link to="/focus" className="countdown-run-link">
                Start a focus timer →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* 7-Track Electronics Preparation */}
      <section className="countdown-tracks-section" aria-labelledby="my-exam-tracks-heading">
        <div className="countdown-tracks-head">
          <div>
            <h2 id="my-exam-tracks-heading" className="countdown-tracks-title">
              My Exam Tracks
            </h2>
            <p className="countdown-tracks-subtitle">
              Track progress across 7 Indian electronics exams without re-checking shared core ECE topics.
            </p>
          </div>
          <Link to="/tracker?tab=shared-checklist" className="countdown-run-link">
            Open Multi-Exam Checklist →
          </Link>
        </div>

        <div className="countdown-track-toggles" role="group" aria-label="Select active exam tracks">
          {getExamTracksCatalog().tracks.map((track) => {
            const isSelected = trackWorkspace.selectedTracks.includes(track.id);
            const isSoleTrack = isSelected && trackWorkspace.selectedTracks.length === 1;
            return (
              <button
                key={track.id}
                type="button"
                aria-pressed={isSelected}
                disabled={isSoleTrack}
                title={isSoleTrack ? 'Keep at least one active track selected' : `Toggle ${track.name}`}
                onClick={() => storageAdapter.setTrackSelected(track.id, !isSelected)}
                className={`countdown-track-chip ${isSelected ? 'countdown-track-chip--active' : ''}`}
              >
                <span className="countdown-track-chip-name">{track.name}</span>
                <span className="countdown-track-chip-cycle font-mono tabular-nums">
                  {track.cycle}
                </span>
              </button>
            );
          })}
        </div>

        <div className="countdown-active-tracks-grid">
          {trackWorkspace.selectedTracks.map((trackId) => {
            const catalog = getExamTracksCatalog();
            const meta = getExamTrackMeta(catalog, trackId);
            if (!meta) return null;
            const exams = upcoming.filter(item => item.exam === trackId && item.kind === 'exam');
            const summary = getTrackProgressSummary(catalog, trackWorkspace, trackId);
            const pct =
              summary.totalCount > 0
                ? Math.round((summary.studiedCount / summary.totalCount) * 100)
                : 0;
            return (
              <div key={trackId} className="countdown-track-card">
                <div className="countdown-track-card-top">
                  <span className="countdown-track-card-name">{meta.name}</span>
                  <span className="countdown-track-card-count font-mono tabular-nums">
                    {summary.studiedCount} / {summary.totalCount} studied ({pct}%)
                  </span>
                </div>
                <div className="countdown-track-bar" aria-hidden="true">
                  <div className="countdown-track-bar-fill" style={{ width: `${pct}%` }} />
                </div>
                {exams.map(item => <span key={item.id} className="countdown-track-card-cycle">
                  {item.label} · {calendarDateLabel(item)}
                </span>)}
                <div className="countdown-track-card-foot">
                  <span className="countdown-track-card-cycle">{meta.title}</span>
                  <Link
                    to={`/tracker?tab=shared-checklist&exam=${trackId}`}
                    className="countdown-track-card-link"
                  >
                    Checklist →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
