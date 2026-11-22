import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { daysRemaining, getLocalTodayDate } from '@/domain/days-remaining';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { contentLoader } from '@/data/content/loader';
import { Button } from '@/ui/Button';
import { StarMarker } from '@/ui/StarMarker';
import { Badge } from '@/ui/Badge';
import type { ExamTarget } from '@/domain/types';

export const CountdownView: React.FC = () => {
  const [target, setTarget] = useState<ExamTarget | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editPaperDay, setEditPaperDay] = useState('');

  const reloadTarget = () => {
    const t = storageAdapter.getTarget('gate-ece');
    setTarget(t);
    if (t) {
      setEditDate(t.date);
      setEditLabel(t.label);
      setEditPaperDay(t.paperDay || '');
    }
  };

  useEffect(() => {
    reloadTarget();
    return storageAdapter.subscribe(reloadTarget);
  }, []);

  const todayLocal = getLocalTodayDate();
  const effectiveTargetDate = target?.paperDay || target?.date || '2027-02-06';
  const remaining = target ? daysRemaining(todayLocal, effectiveTargetDate) : 0;

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDate) return;

    storageAdapter.setTarget({
      examId: 'gate-ece',
      date: editDate,
      label: editLabel.trim() || 'Exam window opens',
      source: 'student',
      paperDay: editPaperDay.trim() || undefined,
      updatedAt: new Date().toISOString(),
    });

    setIsEditing(false);
  };

  const topicProgress = storageAdapter.getAllProgress();
  const allTopics = contentLoader.getSyllabus('gate-ece')?.topics ?? [];
  const masteredCount = Object.values(topicProgress).filter((t) => t.status === 'mastered').length;
  const inProgressCount = Object.values(topicProgress).filter((t) => t.status === 'in-progress').length;

  let rowLecturesDone = 0;
  let rowLecturesTotal = 0;
  for (const t of allTopics) {
    const p = topicProgress[t.id];
    rowLecturesTotal += t.lectureTotal;
    if (p) {
      rowLecturesDone += p.lecturesDone;
    }
  }
  const remainingLectures = Math.max(0, rowLecturesTotal - rowLecturesDone);
  const daysLeft = Math.max(1, remaining);
  const requiredPace = (remainingLectures / daysLeft).toFixed(2);

  return (
    <div className="countdown-view">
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
            Today
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)' }}>
            GATE Electronics and Communication Engineering 2027
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={() => setIsEditing(!isEditing)}
          style={{ minHeight: '44px' }}
        >
          {isEditing ? 'Cancel' : 'Edit Target Date'}
        </Button>
      </div>

      {isEditing && (
        <form
          onSubmit={handleSaveTarget}
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-5)',
            marginBottom: 'var(--space-6)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-4)',
            maxWidth: '560px',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-h3-size)' }}>Target Date Settings</h2>

          <div>
            <label
              htmlFor="target-date"
              style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
            >
              Official Window Start Date (YYYY-MM-DD)
            </label>
            <input
              id="target-date"
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label
              htmlFor="target-label"
              style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
            >
              Label
            </label>
            <input
              id="target-label"
              type="text"
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              placeholder="e.g. Exam window opens"
              style={{ width: '100%' }}
            />
          </div>

          <div>
            <label
              htmlFor="target-paper-day"
              style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
            >
              Your Specific Paper Day (Overrides window once scheduled)
            </label>
            <input
              id="target-paper-day"
              type="date"
              value={editPaperDay}
              onChange={(e) => setEditPaperDay(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <Button type="submit" variant="primary">
              Save Target
            </Button>
            <Button type="button" variant="quiet" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {/* Main Countdown Hero Block */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-7) var(--space-6)',
          marginBottom: 'var(--space-6)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-6)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
            <StarMarker size={20} />
            <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--gold-text)', fontWeight: 600 }}>
              EXAM TARGET
            </span>
            <Badge variant={target?.paperDay ? 'verified' : 'default'}>
              {target?.paperDay ? 'Paper Day Set' : target?.label || 'Window Opens'}
            </Badge>
          </div>

          <div
            className="tabular-nums"
            style={{
              fontSize: 'var(--font-display-size)',
              lineHeight: 'var(--font-display-line)',
              fontFamily: 'var(--font-serif)',
              color: 'var(--green)',
              fontWeight: 600,
              margin: 'var(--space-2) 0',
            }}
          >
            {remaining === 0 ? 'Today' : remaining > 0 ? `${remaining} days remaining` : 'Passed'}
          </div>

          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', margin: 0 }}>
            Target Date: <strong>{effectiveTargetDate}</strong> · Current Date: <strong>{todayLocal}</strong>
          </p>

          <div
            style={{
              marginTop: 'var(--space-3)',
              padding: 'var(--space-2) var(--space-4)',
              backgroundColor: 'var(--sage)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--line)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--ink)' }}>
              Required Daily Pace:
            </span>
            <strong className="tabular-nums" style={{ color: 'var(--green)', fontSize: 'var(--font-body-size)' }}>
              {requiredPace} lectures / day
            </strong>
            <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>
              ({remainingLectures} lectures left across {daysLeft} {daysLeft === 1 ? 'day' : 'days'})
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', minWidth: '220px' }}>
          <Link to="/missions" style={{ textDecoration: 'none' }}>
            <Button variant="primary" fullWidth style={{ minHeight: '48px' }}>
              Draw Next Mission
            </Button>
          </Link>
          <Link to="/practice" style={{ textDecoration: 'none' }}>
            <Button variant="secondary" fullWidth style={{ minHeight: '44px' }}>
              Solve PYQs
            </Button>
          </Link>
        </div>
      </div>

      {/* Focal Action Card: What to study next */}
      <article
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 'var(--space-4)',
        }}
        aria-label="Next study move"
      >
        <div>
          <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-1)' }}>
            {storageAdapter.getActiveRun() ? 'Timer running' : 'What to study next'}
          </h2>
          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)', margin: 0 }}>
            {storageAdapter.getActiveRun()
              ? `Active session: ${storageAdapter.getActiveRun()?.taskLabel ?? storageAdapter.getActiveRun()?.kind}.`
              : 'Draw an unmastered syllabus topic and set a deadline limit.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          {storageAdapter.getActiveRun() ? (
            <Link to="/focus" style={{ textDecoration: 'none' }}>
              <Button variant="primary">Return to Focus timer</Button>
            </Link>
          ) : (
            <Link to="/missions" style={{ textDecoration: 'none' }}>
              <Button variant="primary">Draw a topic</Button>
            </Link>
          )}
          <Link to="/practice" style={{ textDecoration: 'none' }}>
            <Button variant="secondary">Open PYQ practice</Button>
          </Link>
        </div>
      </article>

      {/* Quick Status Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 'var(--space-4)',
        }}
      >
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-5)',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', margin: '0 0 var(--space-2) 0' }}>
            Syllabus Mastery
          </h2>
          <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--ink)' }}>
            {masteredCount} <span style={{ fontSize: 'var(--font-body-size)', color: 'var(--muted)', fontWeight: 400 }}>/ {allTopics.length} topics</span>
          </div>
          <p style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginTop: 'var(--space-1)', marginBottom: 0 }}>
            {inProgressCount} in progress · {allTopics.length - masteredCount - inProgressCount} not started
          </p>
        </div>

        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-5)',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', margin: '0 0 var(--space-2) 0' }}>
            Latest Mock Score
          </h2>
          {storageAdapter.getMocks().length > 0 ? (
            <div>
              <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--ink)' }}>
                {storageAdapter.getMocks()[0]?.score ?? 0}{' '}
                <span style={{ fontSize: 'var(--font-body-size)', color: 'var(--muted)', fontWeight: 400 }}>
                  / {storageAdapter.getMocks()[0]?.maxScore ?? 100}
                </span>
              </div>
              <p style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginTop: 'var(--space-1)', marginBottom: 0 }}>
                {storageAdapter.getMocks()[0]?.label} ({storageAdapter.getMocks()[0]?.date})
              </p>
            </div>
          ) : (
            <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', margin: 0 }}>
              No mock tests recorded yet.
            </p>
          )}
        </div>

        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-5)',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', margin: '0 0 var(--space-2) 0' }}>
            Active Run
          </h2>
          {storageAdapter.getActiveRun() ? (
            <div>
              <div style={{ color: 'var(--green)', fontWeight: 600, fontSize: 'var(--font-body-size)' }}>
                Session in progress
              </div>
              <Link to="/focus" style={{ fontSize: 'var(--font-small-size)', marginTop: 'var(--space-1)', display: 'inline-block' }}>
                View deadline timer →
              </Link>
            </div>
          ) : (
            <div>
              <div style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)' }}>
                No active session
              </div>
              <Link to="/focus" style={{ fontSize: 'var(--font-small-size)', marginTop: 'var(--space-1)', display: 'inline-block' }}>
                Start a focus timer →
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
