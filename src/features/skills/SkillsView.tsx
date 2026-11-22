import React, { useState, useEffect } from 'react';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { computeSkills } from '@/domain/skills';
import { StarMarker } from '@/ui/StarMarker';
import { StateBlock } from '@/ui/StateBlock';
import type { SkillLevels } from '@/domain/types';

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

  return (
    <div className="skills-view">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 'var(--space-6)',
          borderBottom: '1px solid var(--line)',
          paddingBottom: 'var(--space-4)',
        }}
      >
        <div>
          <h1 style={{ fontSize: 'var(--font-h1-size)', marginBottom: 'var(--space-1)' }}>
            Skills
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)' }}>
            Derived from genuine study activity over rolling windows. Never arbitrarily reduced.
          </p>
        </div>
      </div>

      {/* Grid of 6 Skills */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 'var(--space-5)',
          marginBottom: 'var(--space-7)',
        }}
      >
        {Object.entries(config).map(([key, skillCfg]) => {
          const info = skillLevels[key] ?? {
            level: 1,
            points: 0,
            pointsInLevel: 0,
            pointsForNextLevel: 100,
            progressPercent: 0,
            rollingWindowDays: skillCfg.windowDays,
          };

          return (
            <div
              key={key}
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-5)',
                boxShadow: 'var(--shadow-lift)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: 'var(--space-3)',
                }}
              >
                <div>
                  <h2 style={{ fontSize: 'var(--font-h3-size)', margin: 0, color: 'var(--ink)' }}>
                    {skillCfg.name}
                  </h2>
                  <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>
                    {skillCfg.description}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 'var(--space-1)',
                    backgroundColor: 'var(--paper)',
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-pill)',
                    border: '1px solid var(--line)',
                  }}
                >
                  <StarMarker size={16} />
                  <span className="tabular-nums" style={{ fontWeight: 700, fontSize: 'var(--font-small-size)', color: 'var(--gold-text)' }}>
                    Lvl {info.level}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div style={{ marginBottom: 'var(--space-3)' }}>
                <div
                  style={{
                    height: '8px',
                    backgroundColor: 'var(--paper)',
                    borderRadius: 'var(--radius-pill)',
                    overflow: 'hidden',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${info.progressPercent}%`,
                      backgroundColor: 'var(--green)',
                      transition: 'width 300ms ease-out',
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 'var(--font-label-size)',
                  color: 'var(--muted)',
                }}
              >
                <span className="tabular-nums">
                  {info.pointsInLevel} / {info.pointsForNextLevel} pts to Lvl {info.level + 1}
                </span>
                <span className="tabular-nums">{info.rollingWindowDays}-day rolling window</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Activity Stream */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
        }}
      >
        <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-4)' }}>
          Recent Activity Stream
        </h2>

        {recentEvents.length === 0 ? (
          <StateBlock
            kind="empty"
            title="No study events logged yet"
            body="Complete a mission run or answer verified questions to earn skill points."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {recentEvents.map((ev) => (
              <div
                key={ev.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 'var(--space-3) var(--space-4)',
                  backgroundColor: 'var(--paper)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--line)',
                  fontSize: 'var(--font-small-size)',
                }}
              >
                <div>
                  <strong style={{ color: 'var(--ink)' }}>{ev.kind.replace('_', ' ').toUpperCase()}</strong>
                  <span style={{ color: 'var(--muted)', marginLeft: 'var(--space-2)' }}>
                    {ev.payload.topicId ? `Topic: ${ev.payload.topicId}` : ''}
                    {ev.payload.correct !== undefined ? (ev.payload.correct ? ' · Correct' : ' · Incorrect') : ''}
                    {ev.payload.outcome ? ` · Outcome: ${ev.payload.outcome}` : ''}
                  </span>
                </div>
                <span className="tabular-nums" style={{ color: 'var(--muted)', fontSize: 'var(--font-label-size)' }}>
                  {new Date(ev.at).toLocaleDateString()} {new Date(ev.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
