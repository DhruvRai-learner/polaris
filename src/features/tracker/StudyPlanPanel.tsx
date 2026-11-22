import { useState } from 'react';
import {
  applySchedulePreset,
  clampPlannedMinutes,
  generateStudyPlanDraft,
  SCHEDULE_PRESETS,
  type SavedStudyPlan,
  type StudyPlanConfig,
  type StudyPlanDayTask,
  type WeekdayIndex,
} from '@/domain/study-plan';
import { Button } from '@/ui/Button';

const PLAN_STORAGE_KEY = 'polaris.studyPlan.v1';
const DAY_LABELS: readonly { idx: WeekdayIndex; label: string }[] = [
  { idx: 1, label: 'Mon' },
  { idx: 2, label: 'Tue' },
  { idx: 3, label: 'Wed' },
  { idx: 4, label: 'Thu' },
  { idx: 5, label: 'Fri' },
  { idx: 6, label: 'Sat' },
  { idx: 0, label: 'Sun' },
];

function loadSavedPlan(): SavedStudyPlan | null {
  try {
    const raw = window.localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedStudyPlan;
    if (!parsed || !Array.isArray(parsed.tasks)) return null;
    const repairedTasks = parsed.tasks.map((t) => ({
      ...t,
      plannedMinutes: clampPlannedMinutes(t.plannedMinutes, 30),
    }));
    return { ...parsed, tasks: repairedTasks };
  } catch {
    return null;
  }
}

export function StudyPlanPanel({
  defaultExamDate,
  topicNames,
}: {
  defaultExamDate: string | null;
  topicNames: readonly string[];
}) {
  const [savedPlan, setSavedPlan] = useState<SavedStudyPlan | null>(() => loadSavedPlan());
  const [config, setConfig] = useState<StudyPlanConfig>(
    () =>
      savedPlan?.config ?? {
        goal: '',
        examDate: defaultExamDate,
        dailyMinutes: 60,
        studyDays: [1, 2, 3, 4, 5],
        notes: '',
      },
  );
  const [draftTasks, setDraftTasks] = useState<StudyPlanDayTask[] | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handlePreset = (presetId: 'light' | 'weekday' | 'weekend') => {
    setConfig((prev) => applySchedulePreset(prev, presetId));
    setStatusMessage('Preset applied to minutes and study days only. Review draft before saving.');
  };

  const handlePreviewDraft = () => {
    const tasks = generateStudyPlanDraft(config, topicNames, new Date());
    setDraftTasks(tasks);
    setStatusMessage(`Draft ready (${tasks.length} study days). Review and click Save plan to keep it.`);
  };

  const handleSavePlan = () => {
    if (!draftTasks) return;
    if (savedPlan) {
      const ok = window.confirm('Replace your saved 30-day study plan with this draft?');
      if (!ok) return;
    }
    const next: SavedStudyPlan = {
      config,
      tasks: draftTasks,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
    setSavedPlan(next);
    setDraftTasks(null);
    setStatusMessage('Study plan saved.');
  };

  const toggleDay = (idx: WeekdayIndex) => {
    setConfig((prev) => {
      const exists = prev.studyDays.includes(idx);
      const nextDays = exists
        ? prev.studyDays.filter((d) => d !== idx)
        : [...prev.studyDays, idx];
      return { ...prev, studyDays: nextDays };
    });
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--surface)',
        border: '1px solid var(--line)',
        borderRadius: 'var(--radius-lg)',
        padding: 'var(--space-6)',
        marginBottom: 'var(--space-6)',
      }}
    >
      <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-2)' }}>
        30-Day Study Rhythm & Presets
      </h2>
      <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-5)' }}>
        Optional starting presets change only daily minutes and study days. Your goal, exam date,
        and notes stay untouched.
      </p>

      {/* Preset Buttons */}
      <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', marginBottom: 'var(--space-5)' }}>
        {SCHEDULE_PRESETS.map((preset) => (
          <Button
            key={preset.id}
            variant="secondary"
            onClick={() => handlePreset(preset.id)}
            title={preset.description}
          >
            {preset.name} ({preset.dailyMinutes}m)
          </Button>
        ))}
      </div>

      {/* Configuration Form */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div>
          <label htmlFor="plan-goal" style={{ display: 'block', fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginBottom: 'var(--space-1)' }}>
            Goal
          </label>
          <input
            id="plan-goal"
            type="text"
            value={config.goal}
            onChange={(e) => setConfig((c) => ({ ...c, goal: e.target.value }))}
            placeholder="Finish Signals and Digital revision"
            style={{
              width: '100%',
              minHeight: '36px',
              padding: '6px 10px',
              backgroundColor: 'var(--paper)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--ink)',
            }}
          />
        </div>

        <div>
          <label htmlFor="plan-date" style={{ display: 'block', fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginBottom: 'var(--space-1)' }}>
            Exam Date
          </label>
          <input
            id="plan-date"
            type="date"
            value={config.examDate ?? ''}
            onChange={(e) => setConfig((c) => ({ ...c, examDate: e.target.value || null }))}
            style={{
              width: '100%',
              minHeight: '36px',
              padding: '6px 10px',
              backgroundColor: 'var(--paper)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--ink)',
            }}
          />
        </div>

        <div>
          <label htmlFor="plan-mins" style={{ display: 'block', fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginBottom: 'var(--space-1)' }}>
            Daily Minutes (1 to 1440)
          </label>
          <input
            id="plan-mins"
            type="number"
            min={1}
            max={1440}
            className="tabular-nums"
            value={config.dailyMinutes}
            onChange={(e) =>
              setConfig((c) => ({
                ...c,
                dailyMinutes: clampPlannedMinutes(Number(e.target.value), c.dailyMinutes),
              }))
            }
            style={{
              width: '100%',
              minHeight: '36px',
              padding: '6px 10px',
              backgroundColor: 'var(--paper)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--ink)',
            }}
          />
        </div>
      </div>

      {/* Study Days Checkboxes */}
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <span style={{ display: 'block', fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginBottom: 'var(--space-2)' }}>
          Active Study Days
        </span>
        <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          {DAY_LABELS.map((d) => (
            <label
              key={d.idx}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
                cursor: 'pointer',
                fontSize: 'var(--font-small-size)',
                padding: '4px 8px',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: config.studyDays.includes(d.idx) ? 'var(--sage)' : 'transparent',
              }}
            >
              <input
                type="checkbox"
                checked={config.studyDays.includes(d.idx)}
                onChange={() => toggleDay(d.idx)}
              />
              <span>{d.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
        <Button variant="secondary" onClick={handlePreviewDraft}>
          Preview 30-day draft
        </Button>
        {draftTasks ? (
          <Button variant="primary" onClick={handleSavePlan}>
            Save plan
          </Button>
        ) : null}
      </div>

      {statusMessage ? (
        <p
          role="status"
          style={{
            fontSize: 'var(--font-small-size)',
            color: 'var(--green)',
            marginBottom: 'var(--space-4)',
          }}
        >
          {statusMessage}
        </p>
      ) : null}

      {/* Draft Table or Summary */}
      {draftTasks ? (
        <div className="table-container" style={{ marginTop: 'var(--space-4)' }}>
          <table>
            <thead>
              <tr>
                <th scope="col">Date (Draft)</th>
                <th scope="col">Topic</th>
                <th scope="col">Planned Minutes</th>
              </tr>
            </thead>
            <tbody>
              {draftTasks.slice(0, 10).map((task) => (
                <tr key={task.date}>
                  <td className="tabular-nums">{task.date}</td>
                  <td>{task.topicName}</td>
                  <td className="tabular-nums">{task.plannedMinutes} min</td>
                </tr>
              ))}
            </tbody>
          </table>
          {draftTasks.length > 10 && (
            <p style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginTop: 'var(--space-2)' }}>
              Showing first 10 of {draftTasks.length} study days in draft.
            </p>
          )}
        </div>
      ) : savedPlan ? (
        <p className="tabular-nums" style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', marginTop: 'var(--space-2)' }}>
          Active Saved Plan: {savedPlan.tasks.length} study days ({savedPlan.config.dailyMinutes} min/day).
        </p>
      ) : null}
    </div>
  );
}
