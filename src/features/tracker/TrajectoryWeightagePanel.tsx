import React, { useMemo, useState } from 'react';
import { SUBJECT_WEIGHTAGES } from '@/domain/gate-tracker-data';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { SprintTopic } from '@/domain/types';
import { Badge } from '@/ui/Badge';
import './TrackerView.css';

type SortKey = 'tenYearDesc' | 'fiveYearDesc' | 'deltaDesc' | 'progressAsc' | 'tierAsc';

interface TrajectoryWeightagePanelProps {
  sprintTopics: readonly SprintTopic[];
}

function formatDelta(delta: number): string {
  if (Math.abs(delta) < 0.05) {
    return '0.0M';
  }
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)}M`;
}

export const TrajectoryWeightagePanel: React.FC<TrajectoryWeightagePanelProps> = ({
  sprintTopics,
}) => {
  const [sortBy, setSortBy] = useState<SortKey>('tenYearDesc');

  const sprintBySubject = useMemo(() => {
    const map = new Map<
      string,
      { done: number; total: number; mastered: number; topicCount: number }
    >();

    for (const topic of sprintTopics) {
      const current = map.get(topic.subject) ?? {
        done: 0,
        total: 0,
        mastered: 0,
        topicCount: 0,
      };
      current.done += topic.done;
      current.total += topic.total;
      current.topicCount += 1;
      if (topic.status === 'Mastered') {
        current.mastered += 1;
      }
      map.set(topic.subject, current);
    }
    return map;
  }, [sprintTopics]);

  const rows = useMemo(() => {
    const enriched = SUBJECT_WEIGHTAGES.map((record) => {
      const stats = sprintBySubject.get(record.subject) ?? {
        done: 0,
        total: 0,
        mastered: 0,
        topicCount: 0,
      };
      const delta = Number((record.fiveYearAvg - record.tenYearAvg).toFixed(1));
      const lecturePct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;

      return {
        ...record,
        delta,
        done: stats.done,
        total: stats.total,
        lecturePct,
        mastered: stats.mastered,
        topicCount: stats.topicCount,
      };
    });

    enriched.sort((a, b) => {
      switch (sortBy) {
        case 'fiveYearDesc':
          return b.fiveYearAvg - a.fiveYearAvg || b.tenYearAvg - a.tenYearAvg;
        case 'deltaDesc':
          return b.delta - a.delta || b.fiveYearAvg - a.fiveYearAvg;
        case 'progressAsc':
          return a.lecturePct - b.lecturePct || b.tenYearAvg - a.tenYearAvg;
        case 'tierAsc':
          return a.tier.localeCompare(b.tier) || b.tenYearAvg - a.tenYearAvg;
        case 'tenYearDesc':
        default:
          return b.tenYearAvg - a.tenYearAvg;
      }
    });

    return enriched;
  }, [sortBy, sprintBySubject]);

  const totals = useMemo(() => {
    const tenYearSum = SUBJECT_WEIGHTAGES.reduce((sum, r) => sum + r.tenYearAvg, 0);
    const fiveYearSum = SUBJECT_WEIGHTAGES.reduce((sum, r) => sum + r.fiveYearAvg, 0);
    const w23Sum = SUBJECT_WEIGHTAGES.reduce((sum, r) => sum + r.w23, 0);
    const w24Sum = SUBJECT_WEIGHTAGES.reduce((sum, r) => sum + r.w24, 0);
    const w25Sum = SUBJECT_WEIGHTAGES.reduce((sum, r) => sum + r.w25, 0);
    const doneSum = sprintTopics.reduce((sum, t) => sum + t.done, 0);
    const totalSum = sprintTopics.reduce((sum, t) => sum + t.total, 0);
    const masteredSum = sprintTopics.filter((t) => t.status === 'Mastered').length;
    const lecturePct = totalSum > 0 ? Math.round((doneSum / totalSum) * 100) : 0;

    return {
      tenYearSum,
      fiveYearSum,
      deltaSum: Number((fiveYearSum - tenYearSum).toFixed(1)),
      w23Sum,
      w24Sum,
      w25Sum,
      doneSum,
      totalSum,
      lecturePct,
      masteredSum,
      topicCount: sprintTopics.length,
    };
  }, [sprintTopics]);

  return (
    <div className="tracker-panel">
      <section aria-labelledby="trajectory-heading">
        <h2 id="trajectory-heading" className="tracker-section-title">Score trajectory</h2>
        <p className="tracker-section-subtitle">Your recorded mock results, most recent first.</p>
        <div className="tracker-kpi-grid">
          {storageAdapter.getMocks().length === 0 && <p>Log your first mock to see your scores here.</p>}
          {storageAdapter.getMocks().slice().sort((a,b) => b.date.localeCompare(a.date)).slice(0,3).map(mock =>
            <article className="tracker-card" key={mock.id}>
              <Badge variant="status">{mock.date}</Badge>
              <h3>{mock.label}</h3>
              <div className="tracker-kpi-value tabular-nums">{mock.score} / {mock.maxScore}</div>
            </article>)}
        </div>
      </section>

      {/* Section 2: 11-Subject 10-Yr vs 5-Yr Weightage & Synced Progress */}
      <section aria-labelledby="weightage-heading">
        <div className="tracker-section-head tracker-section-head--spaced">
          <div>
            <h2 id="weightage-heading" className="tracker-section-title">
              Subject Weightages (10-Year vs 5-Year Avg)
            </h2>
            <p className="tracker-section-subtitle">
              All 11 GATE ECE subjects paired with live 40-Day Sprint lecture and mastery progress.
            </p>
          </div>

          <div className="tracker-filter-field tracker-filter-field--sort">
            <label htmlFor="weightage-sort" className="tracker-filter-label">
              Sort subjects by
            </label>
            <select
              id="weightage-sort"
              className="tracker-control"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
            >
              <option value="tenYearDesc">10-Yr Avg (High to Low)</option>
              <option value="fiveYearDesc">5-Yr Avg (High to Low)</option>
              <option value="deltaDesc">5-Yr vs 10-Yr Delta (High to Low)</option>
              <option value="progressAsc">Lecture Progress % (Low to High)</option>
              <option value="tierAsc">Tier Priority (Tier 1 to Tier 4)</option>
            </select>
          </div>
        </div>

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th scope="col">Subject</th>
                <th scope="col">Tier</th>
                <th scope="col">10-Yr Avg</th>
                <th scope="col">5-Yr Avg</th>
                <th scope="col">Delta (5-Yr - 10-Yr)</th>
                <th scope="col">2023 / 2024 / 2025</th>
                <th scope="col">Sprint Lectures</th>
                <th scope="col">Topics Mastered</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const deltaClass =
                  row.delta > 0
                    ? 'tracker-delta-pos'
                    : row.delta < 0
                    ? 'tracker-delta-neg'
                    : 'tracker-delta-flat';
                const clampedPct = Math.max(0, Math.min(100, row.lecturePct));

                return (
                  <tr key={row.id}>
                    <td className="tracker-cell-medium">{row.subject}</td>
                    <td>
                      <Badge variant="status">{row.tier}</Badge>
                    </td>
                    <td className="tabular-nums">{row.tenYearAvg.toFixed(1)}M</td>
                    <td className="tabular-nums">{row.fiveYearAvg.toFixed(1)}M</td>
                    <td className={`tabular-nums ${deltaClass}`}>{formatDelta(row.delta)}</td>
                    <td className="tabular-nums">
                      {row.w23} / {row.w24} / {row.w25}
                    </td>
                    <td className="tabular-nums tracker-col-progress">
                      <div className="tracker-progress-stack">
                        <span>
                          {row.done} / {row.total} ({row.lecturePct}%)
                        </span>
                        <div className="tracker-progress-track">
                          <div
                            className="tracker-progress-fill"
                            style={{ width: `${clampedPct}%` }}
                            role="progressbar"
                            aria-valuenow={clampedPct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${row.subject} lecture progress`}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="tabular-nums">
                      {row.mastered} / {row.topicCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total (11 Subjects)</th>
                <td>All Tiers</td>
                <td className="tabular-nums">{totals.tenYearSum.toFixed(1)}M</td>
                <td className="tabular-nums">{totals.fiveYearSum.toFixed(1)}M</td>
                <td className="tabular-nums">{formatDelta(totals.deltaSum)}</td>
                <td className="tabular-nums">
                  {totals.w23Sum} / {totals.w24Sum} / {totals.w25Sum}
                </td>
                <td className="tabular-nums">
                  {totals.doneSum} / {totals.totalSum} ({totals.lecturePct}%)
                </td>
                <td className="tabular-nums">
                  {totals.masteredSum} / {totals.topicCount}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};
