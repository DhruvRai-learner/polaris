import type { SkillEvent, SkillLevels, SkillsConfig } from './types';

/**
 * Computes levels and progression for all 6 skills over rolling time windows.
 * Pure function: takes events, configuration, and current time.
 * Enforces rule that levels are never below 1 and never invent arbitrary drops.
 */
export function computeSkills(
  events: readonly SkillEvent[],
  config: SkillsConfig,
  now: Date
): SkillLevels {
  const nowMs = now.getTime();
  const result: SkillLevels = {};

  for (const [skillKey, skillConfig] of Object.entries(config)) {
    const windowMs = skillConfig.windowDays * 86_400_000;
    const windowStartMs = nowMs - windowMs;

    // Filter events occurring within this skill's rolling window
    const eligibleEvents = events.filter((e) => {
      const eventMs = new Date(e.at).getTime();
      return eventMs >= windowStartMs && eventMs <= nowMs;
    });

    let totalPoints = 0;

    for (const event of eligibleEvents) {
      if (!skillConfig.eventKinds.includes(event.kind)) {
        continue;
      }

      // Check specific event filters
      if (skillKey === 'intelligence') {
        if (event.kind === 'question_answered' && event.payload['correct'] === true) {
          const marks = typeof event.payload['marks'] === 'number' ? event.payload['marks'] : 1;
          const basePoints = skillConfig.pointsPerEvent['question_answered'] ?? 10;
          totalPoints += basePoints * Math.max(1, marks);
        }
      } else if (skillKey === 'timeManagement') {
        if (
          event.kind === 'run_finished' &&
          event.payload['kind'] === 'mission' &&
          (event.payload['outcome'] === 'beat' || event.payload['outcome'] === 'met') &&
          event.payload['credit'] === 'full'
        ) {
          const points = event.payload['outcome'] === 'beat'
            ? (skillConfig.pointsPerEvent['run_finished_beat'] ?? 25)
            : (skillConfig.pointsPerEvent['run_finished_met'] ?? 15);
          totalPoints += points;
        }
      } else if (skillKey === 'selfDiscipline') {
        if (event.kind === 'study_day') {
          totalPoints += skillConfig.pointsPerEvent['study_day'] ?? 10;
        }
      } else if (skillKey === 'curiosity') {
        if (
          event.kind === 'run_started' &&
          event.payload['kind'] === 'mission' &&
          event.payload['topicWasNew'] === true
        ) {
          totalPoints += skillConfig.pointsPerEvent['run_started'] ?? 20;
        }
      } else if (skillKey === 'focus') {
        if (event.kind === 'run_finished') {
          const awayMs = typeof event.payload['awayMs'] === 'number' ? event.payload['awayMs'] : 0;
          // Clean session: away for under 60 seconds
          if (awayMs < 60_000) {
            totalPoints += skillConfig.pointsPerEvent['run_finished_clean'] ?? 15;
          }
        }
      } else if (skillKey === 'resilience') {
        if (event.kind === 'mistake_retried' && event.payload['correct'] === true) {
          totalPoints += skillConfig.pointsPerEvent['mistake_retried'] ?? 15;
        } else if (event.kind === 'comeback') {
          totalPoints += skillConfig.pointsPerEvent['comeback'] ?? 20;
        }
      } else {
        // Generic fallback for any additional skills
        const pts = skillConfig.pointsPerEvent[event.kind];
        if (typeof pts === 'number') {
          totalPoints += pts;
        }
      }
    }

    // Compute level from thresholds (1-indexed)
    const thresholds = skillConfig.levelThresholds;
    let level = 1;

    for (let i = 0; i < thresholds.length; i++) {
      const threshold = thresholds[i] ?? 0;
      if (totalPoints >= threshold) {
        level = i + 1;
      } else {
        break;
      }
    }

    const currentLevelThreshold = thresholds[level - 1] ?? 0;
    const nextLevelThreshold = thresholds[level] ?? currentLevelThreshold + 100;
    const pointsInLevel = Math.max(0, totalPoints - currentLevelThreshold);
    const pointsForNextLevel = Math.max(1, nextLevelThreshold - currentLevelThreshold);
    const progressPercent = Math.min(100, Math.round((pointsInLevel / pointsForNextLevel) * 100));

    result[skillKey] = {
      level,
      points: totalPoints,
      pointsInLevel,
      pointsForNextLevel,
      progressPercent,
      rollingWindowDays: skillConfig.windowDays,
    };
  }

  return result;
}
