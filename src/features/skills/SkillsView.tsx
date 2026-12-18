import React, { useState, useEffect } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { computeSkills } from '@/domain/skills';
import { StarMarker } from '@/ui/StarMarker';
import { StateBlock } from '@/ui/StateBlock';
import type { SkillEventKind, SkillLevels } from '@/domain/types';
import './SkillsView.css';

const ACTIVITY_KIND_LABELS: Record<SkillEventKind, string> = {
  run_finished: 'Run finished',
  study_day: 'Study day',
  run_started: 'Run started',
  question_answered: 'Question answered',
  mistake_retried: 'Mistake retried',
  run_abandoned: 'Run abandoned',
  comeback: 'Comeback',
};

const SKILL_ACTIONS: Record<string, { label: string; to: string }> = {
  intelligence: { label: 'Practice a question', to: '/practice' },
  timeManagement: { label: 'Start a timed mission', to: '/missions' },
  selfDiscipline: { label: 'Start a focus session', to: '/focus' },
  curiosity: { label: 'Draw a topic', to: '/missions' },
  focus: { label: 'Open Focus', to: '/focus' },
  resilience: { label: 'Revisit mistakes', to: '/practice?tab=mistakes' },
};

function SkillAction({ to, label }: { to: string; label: string }) {
  return useInRouterContext()
    ? <Link className="skill-action" to={to}>{label}</Link>
    : <a className="skill-action" href={to}>{label}</a>;
}

function formatActivityKind(kind: SkillEventKind | string): string {
  if (kind in ACTIVITY_KIND_LABELS) {
    return ACTIVITY_KIND_LABELS[kind as SkillEventKind];
  }
  const normalized = kind.replace(/_/g, ' ').trim().toLowerCase();
  if (!normalized) return '';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export const SkillsView: React.FC = () => {
  const [skillLevels, setSkillLevels] = useState<SkillLevels>({});

  const reloadSkills = () => {
    const events = storageAdapter.getEvents();
    const config = contentLoader.getSkillsConfig();
    const computed = computeSkills(events, config, new Date());
    setSkillLevels(computed);
  };

  useEffect(() => {
    reloadSkills();
    return storageAdapter.subscribe(reloadSkills);
  }, []);

  const config = contentLoader.getSkillsConfig();
  const recentEvents = storageAdapter.getEvents().slice(-8).reverse();
  const syllabusTopics = contentLoader.getSyllabus('gate-ece')?.topics ?? [];
  const workspaceTopics = storageAdapter.getTrackWorkspaceState().topics;

  function activityTopic(topicId: unknown): string {
    if (typeof topicId !== 'string') return '';
    const title = syllabusTopics.find((topic) => topic.id === topicId)?.name
      ?? workspaceTopics.get(topicId)?.name;
    return title ? `Topic: ${title}` : 'Topic unavailable';
  }

  return (
    <div className="skills-view">
      <div className="skills-header">
        <div>
          <h1 className="skills-title">Skills</h1>
          <p className="skills-subtitle">
            See which study habits build each skill and pick your next activity.
          </p>
        </div>
      </div>

      <div className="skills-grid" data-grid="fibonacci">
        {/* Grid of 6 Skills */}
        <div className="skills-cards-grid">
          {Object.entries(config).map(([key, skillCfg]) => {
            const action = contentLoader.getPapers('gate-ece').length ? SKILL_ACTIONS[key]
              : key==='intelligence' ? {label:'Log outside practice',to:'/practice?tab=log'}
              : key==='resilience' ? {label:'Review flagged questions',to:'/practice?tab=flags'}
              : SKILL_ACTIONS[key];
            const info = skillLevels[key] ?? {
              level: 1,
              points: 0,
              pointsInLevel: 0,
              pointsForNextLevel: 100,
              progressPercent: 0,
              rollingWindowDays: skillCfg.windowDays,
            };

            return (
              <div key={key} className="skills-card">
                <div className="skills-card-header">
                  <div>
                    <h2 className="skills-card-name">{skillCfg.name}</h2>
                    <span className="skills-card-desc">{skillCfg.description}</span>
                  </div>

                  <div className="skills-level-pill">
                    <StarMarker size={16} />
                    <span className="skills-level-text font-mono tabular-nums">
                      Lvl {info.level}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="skills-progress-wrap">
                  <div className="skills-progress-track">
                    <div
                      className="skills-progress-fill"
                      style={{ width: `${info.progressPercent}%` }}
                    />
                  </div>
                </div>

                <div className="skills-card-footer font-mono tabular-nums">
                  <span>
                    {info.pointsInLevel} / {info.pointsForNextLevel} pts to Lvl {info.level + 1}
                  </span>
                  <span>{info.rollingWindowDays}-day rolling window</span>
                </div>
                {action && <SkillAction {...action} />}
              </div>
            );
          })}
        </div>

        {/* Recent Activity Stream */}
        <section className="skills-activity-panel">
          <h2 className="skills-activity-title">Recent Activity Stream</h2>

          {recentEvents.length === 0 ? (
            <StateBlock
              kind="empty"
              title="No study events logged yet"
              body="Complete a mission run or answer verified questions to earn skill points."
              action={<SkillAction to="/missions" label="Start a mission" />}
            />
          ) : (
            <div className="skills-activity-list">
              {recentEvents.map((ev) => (
                <div key={ev.id} className="skills-activity-row">
                  <div>
                    <strong className="skills-activity-kind">{formatActivityKind(ev.kind)}</strong>
                    <span className="skills-activity-meta">
                      {activityTopic(ev.payload.topicId)}
                      {ev.payload.correct !== undefined ? (ev.payload.correct ? ' · Correct' : ' · Incorrect') : ''}
                      {ev.payload.outcome ? ` · Outcome: ${ev.payload.outcome}` : ''}
                    </span>
                  </div>
                  <span className="skills-activity-time font-mono tabular-nums">
                    {new Date(ev.at).toLocaleDateString()}{' '}
                    {new Date(ev.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
