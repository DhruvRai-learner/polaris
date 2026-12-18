import React, { useEffect, useMemo, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { getExamTrackMeta } from '@/domain/exam-tracks';
import {
  evaluateHabitDay,
  evaluateProgressiveOverload,
  formatScheduleSummary,
  isHabitActiveOnDate,
} from '@/domain/habits';
import type { HabitDefinition, TrackWorkspaceState } from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { HabitCreationModal } from './HabitCreationModal';
import { HabitWeek } from './HabitWeek';
import './HabitsTodaySection.css';

interface HabitsTodaySectionProps {
  workspace: TrackWorkspaceState;
  todayLocal: string;
}

export const HabitsTodaySection: React.FC<HabitsTodaySectionProps> = ({
  workspace,
  todayLocal,
}) => {
  const inRouter = useInRouterContext();
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function quickAdd(input: Parameters<typeof storageAdapter.createHabit>[0]) {
    const { change } = storageAdapter.createHabit(input);
    if (change.kind !== 'habitCreate') return;
    const updated = storageAdapter.getTrackWorkspaceState();
    const habit = updated.habits.get(change.habitId);
    if (habit && !evaluateHabitDay(habit, updated, todayLocal).due) {
      setNotice(`Added '${habit.title}' — scheduled for your next study day`);
    }
  }
  const [easierDrafts, setEasierDrafts] = useState<
    Record<string, { valueRaw: string; stepText: string }>
  >({});

  const activeHabits = useMemo(
    () =>
      [...workspace.habits.values()].filter((habit) =>
        isHabitActiveOnDate(habit, todayLocal),
      ),
    [workspace.habits, todayLocal],
  );

  const evaluations = useMemo(
    () =>
      activeHabits.map((habit) => ({
        habit,
        evalDay: evaluateHabitDay(habit, workspace, todayLocal),
        overload: evaluateProgressiveOverload(habit, workspace, todayLocal),
      })),
    [activeHabits, workspace, todayLocal],
  );

  const dueToday = evaluations.filter((item) => item.evalDay.due);
  const completedDueCount = dueToday.filter((item) => item.evalDay.completed).length;

  const getHabitTypeLabel = (habit: HabitDefinition): string => {
    if (habit.kind === 'manual') return 'Manual routine';
    if (habit.kind === 'study-minutes') return 'Study minutes';
    if (habit.kind === 'revisions') return 'Topic revisions';
    if (habit.examScope === 'all') return 'Practice · All exams';
    const trackName = getExamTrackMeta(catalog, habit.examScope)?.name ?? habit.examScope;
    return `Practice · ${trackName}`;
  };

  const renderRouterSafeLink = (
    to: string,
    label: string,
    variant: 'secondary' | 'quiet' = 'secondary',
  ) => {
    const className = `polaris-button polaris-button-${variant} habits-today-link`;
    return inRouter ? (
      <Link to={to} className={className}>
        {label}
      </Link>
    ) : (
      <a href={`#${to}`} className={className}>
        {label}
      </a>
    );
  };

  return (
    <section className="habits-today-card" aria-labelledby="habits-today-heading">
      <div className="habits-today-head">
        <div className="habits-today-title-wrap">
          <div className="habits-today-eyebrow-row">
            <h2 id="habits-today-heading" className="habits-today-title">
              Habits
            </h2>
            {dueToday.length > 0 && (
              <Badge variant={completedDueCount === dueToday.length ? 'verified' : 'status'}>
                {completedDueCount}/{dueToday.length} due today
              </Badge>
            )}
          </div>
          <p className="habits-today-subtitle">
            Daily routines and automatic study targets linked to your practice logs, focus sessions,
            and topic revisions.
          </p>
        </div>

        <div className="habits-today-head-actions">
          <Button type="button" variant="secondary" onClick={() => setIsModalOpen(true)}>
            + Add habit
          </Button>
          {renderRouterSafeLink('/tracker?tab=habits', 'Habit history', 'secondary')}
        </div>
      </div>

      <div role="status" className="habits-today-notice">{notice}</div>
      <HabitWeek today={todayLocal} workspace={workspace} />
      {activeHabits.length === 0 ? (
        <div className="habits-today-empty">
          <p className="habits-today-empty-copy">
            No study habits yet. Add a starter manual check-off or an automatic question, study
            minute, or revision target. Works in guest mode or signed in.
          </p>
          <div className="habits-today-quick-starts">
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                quickAdd({
                  title: 'Read beyond the syllabus',
                  habitKind: 'manual',
                  templateId: 'read-beyond-syllabus',
                  scheduleMode: 'custom',
                  customWeekdays: [0, 1, 2, 3, 4, 5, 6],
                  startedDate: todayLocal || getLocalTodayDate(),
                })
              }
            >
              Quick-add: Read beyond the syllabus
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                quickAdd({
                  title: 'Exam practice',
                  habitKind: 'practice',
                  examScope: 'all',
                  targetValue: 5,
                  templateId: 'exam-practice',
                  scheduleMode: 'study-plan',
                  startedDate: todayLocal || getLocalTodayDate(),
                })
              }
            >
              Quick-add: Solve 5 questions
            </Button>
          </div>
        </div>
      ) : dueToday.length === 0 ? (
        <p className="habits-today-rest-note">
          Rest day for all {activeHabits.length} active habit
          {activeHabits.length === 1 ? '' : 's'} today. Open Habit history to view or update an
          earlier day.
        </p>
      ) : (
        <ul className="habits-today-list">
          {dueToday.map(({ habit, evalDay, overload }) => {
            const easierDraft = easierDrafts[habit.id];
            const scheduleSummary = formatScheduleSummary(
              evalDay.schedule,
              workspace.availabilityHistory,
              todayLocal,
            );
            return (
              <li key={habit.id} className="habits-today-item">
                <div className="habits-today-item-main">
                  <div className="habits-today-item-info">
                    <div className="habits-today-item-badges">
                      <Badge variant={habit.kind === 'manual' ? 'status' : 'verified'}>
                        {getHabitTypeLabel(habit)}
                      </Badge>
                      <span className="habits-today-sched-tag">{scheduleSummary}</span>
                    </div>
                    <strong className="habits-today-item-title">{habit.title}</strong>
                    <p className="habits-today-item-step">{evalDay.targetStepText}</p>
                  </div>

                  <div className="habits-today-item-controls">
                    <span
                      className={`habits-today-status font-mono tabular-nums habits-today-status--${evalDay.statusKind}`}
                    >
                      {evalDay.statusLabel}
                    </span>

                    {habit.kind === 'manual' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        className={evalDay.completed ? 'habits-checkin-btn--done' : undefined}
                        aria-pressed={evalDay.completed}
                        onClick={() =>
                          storageAdapter.setHabitCheckin(habit.id, todayLocal, !evalDay.completed)
                        }
                      >
                        {evalDay.completed ? 'Checked off' : 'Check off'}
                      </Button>
                    ) : habit.kind === 'practice' ? (
                      renderRouterSafeLink('/practice', 'Log practice', 'quiet')
                    ) : habit.kind === 'study-minutes' ? (
                      renderRouterSafeLink('/focus', 'Start Focus', 'quiet')
                    ) : (
                      renderRouterSafeLink('/tracker?tab=shared-checklist', 'Open Checklist', 'quiet')
                    )}
                  </div>
                </div>

                {overload && (
                  <div
                    className="habits-overload-banner"
                    role="region"
                    aria-label={`Next step suggestion for ${habit.title}`}
                  >
                    <p className="habits-overload-copy">
                      <strong>
                        {overload.metCount} of last 5 scheduled days met.
                      </strong>{' '}
                      Ready for the next step starting{' '}
                      <span className="font-mono tabular-nums">{overload.nextDueDate}</span>:{' '}
                      {overload.suggestedStepText}
                    </p>
                    <div className="habits-overload-actions">
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() =>
                          storageAdapter.applyHabitTargetDecision(habit.id, {
                            action: 'accept-step',
                            targetValue: overload.suggestedTargetValue,
                            targetStepText: overload.suggestedStepText,
                            effectiveFrom: overload.nextDueDate,
                            evaluatedWindowEnd: overload.evaluatedWindowEnd,
                          })
                        }
                      >
                        Accept {habit.kind === 'manual' ? 'next step' : overload.suggestedTargetValue}{' '}
                        for {overload.nextDueDate}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          storageAdapter.applyHabitTargetDecision(habit.id, {
                            action: 'keep',
                            targetValue: overload.currentTargetValue,
                            targetStepText: overload.currentStepText,
                            effectiveFrom: overload.nextDueDate,
                            evaluatedWindowEnd: overload.evaluatedWindowEnd,
                          })
                        }
                      >
                        Keep{' '}
                        {habit.kind === 'manual' ? 'current step' : overload.currentTargetValue}
                      </Button>
                      <Button
                        type="button"
                        variant="quiet"
                        onClick={() =>
                          setEasierDrafts((prev) =>
                            prev[habit.id]
                              ? (() => {
                                  const next = { ...prev };
                                  delete next[habit.id];
                                  return next;
                                })()
                              : {
                                  ...prev,
                                  [habit.id]: {
                                    valueRaw: String(overload.easierTargetValue),
                                    stepText: overload.easierStepText,
                                  },
                                },
                          )
                        }
                      >
                        Choose easier
                      </Button>
                    </div>

                    {easierDraft && (
                      <div className="habits-easier-form">
                        {habit.kind !== 'manual' && (
                          <label className="habits-easier-field">
                            <span>Easier target</span>
                            <input
                              type="number"
                              min={1}
                              className="habits-easier-input font-mono tabular-nums"
                              value={easierDraft.valueRaw}
                              onChange={(e) =>
                                setEasierDrafts((prev) => ({
                                  ...prev,
                                  [habit.id]: {
                                    ...easierDraft,
                                    valueRaw: e.target.value,
                                  },
                                }))
                              }
                            />
                          </label>
                        )}
                        <label className="habits-easier-field habits-easier-field--wide">
                          <span>Step note</span>
                          <input
                            type="text"
                            className="habits-easier-input"
                            value={easierDraft.stepText}
                            onChange={(e) =>
                              setEasierDrafts((prev) => ({
                                ...prev,
                                [habit.id]: {
                                  ...easierDraft,
                                  stepText: e.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                        <Button
                          type="button"
                          variant="primary"
                          onClick={() => {
                            const num = Number(easierDraft.valueRaw);
                            storageAdapter.applyHabitTargetDecision(habit.id, {
                              action: 'easier',
                              targetValue:
                                habit.kind === 'manual'
                                  ? 1
                                  : Number.isInteger(num) && num >= 1
                                  ? num
                                  : overload.easierTargetValue,
                              targetStepText:
                                easierDraft.stepText.trim() || overload.easierStepText,
                              effectiveFrom: overload.nextDueDate,
                              evaluatedWindowEnd: overload.evaluatedWindowEnd,
                            });
                            setEasierDrafts((prev) => {
                              const next = { ...prev };
                              delete next[habit.id];
                              return next;
                            });
                          }}
                        >
                          Save easier step for {overload.nextDueDate}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {isModalOpen && (
        <HabitCreationModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          initialStartedDate={todayLocal}
        />
      )}
    </section>
  );
};
