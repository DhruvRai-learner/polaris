import React, { useEffect, useMemo, useState } from 'react';
import {TopicMastery} from './TopicMastery';
import { Link, useInRouterContext } from 'react-router-dom';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  EXAM_TRACK_IDS,
  SHARED_STUDY_STATES,
  getExamTrackMeta,
  getRevisionSheetsForSharedTopic,
  getSelectedTracksCoveringTopic,
  getStageForTopicInTrack,
  getTopicPracticeStatsByExam,
  getTopicsForTrack,
  getTrackProgressSummary,
} from '@/domain/exam-tracks';
import { getLocalTodayDate } from '@/domain/days-remaining';
import type { ExamTrackId, SharedStudyState, SharedTopicViewItem } from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { StateBlock } from '@/ui/StateBlock';
import './MultiTrackChecklistPanel.css';

interface MultiTrackChecklistPanelProps {
  initialExamId?: ExamTrackId;
  id?: string;
  role?: string;
  ariaLabelledBy?: string;
}

export const MultiTrackChecklistPanel: React.FC<MultiTrackChecklistPanelProps> = ({
  initialExamId,
  id,
  role,
  ariaLabelledBy,
}) => {
  const inRouter = useInRouterContext();
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [workspace, setWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());

  const [selectedExam, setSelectedExam] = useState<ExamTrackId>(
    () => initialExamId ?? workspace.selectedTracks[0] ?? 'gate-ec',
  );
  const [stageFilter, setStageFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'All' | SharedStudyState>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCustomize, setShowCustomize] = useState<boolean>(false);
  const [showHidden, setShowHidden] = useState<boolean>(false);

  // Add custom topic state
  const [newTopicName, setNewTopicName] = useState<string>('');
  const [newTopicExam, setNewTopicExam] = useState<ExamTrackId>(
    () => initialExamId ?? workspace.selectedTracks[0] ?? 'gate-ec',
  );
  const [addError, setAddError] = useState<string | undefined>(undefined);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Inline rename / split editor state
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState<'rename' | 'split' | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [splitFirstDraft, setSplitFirstDraft] = useState<string>('');
  const [splitSecondDraft, setSplitSecondDraft] = useState<string>('');
  const [rowError, setRowError] = useState<string | undefined>(undefined);

  // Inline topic practice logger state
  const [practiceTopicId, setPracticeTopicId] = useState<string | null>(null);
  const [practiceExam, setPracticeExam] = useState<string>('');
  const [practiceStage, setPracticeStage] = useState<string>('');
  const [practiceLabel, setPracticeLabel] = useState<string>('');
  const [practiceDate, setPracticeDate] = useState<string>(() => getLocalTodayDate());
  const [practiceCountRaw, setPracticeCountRaw] = useState<string>('10');
  const [practiceCorrectRaw, setPracticeCorrectRaw] = useState<string>('');
  const [practiceErrors, setPracticeErrors] = useState<{
    exam?: string;
    label?: string;
    count?: string;
    correct?: string;
  }>({});

  useEffect(() => {
    const sync = () => setWorkspace(storageAdapter.getTrackWorkspaceState());
    sync();
    return storageAdapter.subscribe(sync);
  }, []);

  useEffect(() => {
    if (initialExamId) {
      setSelectedExam(initialExamId);
      setNewTopicExam(initialExamId);
      setStageFilter('');
    }
  }, [initialExamId]);

  const trackMeta = useMemo(
    () => getExamTrackMeta(catalog, selectedExam) ?? catalog.tracks[0]!,
    [catalog, selectedExam],
  );

  const isTrackSelected = workspace.selectedTracks.includes(trackMeta.id);

  const handleExamChange = (nextExam: ExamTrackId) => {
    setSelectedExam(nextExam);
    setNewTopicExam(nextExam);
    const nextMeta = getExamTrackMeta(catalog, nextExam);
    if (
      stageFilter !== '' &&
      stageFilter !== 'shared' &&
      !nextMeta?.stages.some((st) => st.name === stageFilter)
    ) {
      setStageFilter('');
    }
  };

  const trackProgress = useMemo(
    () => getTrackProgressSummary(catalog, workspace, trackMeta.id),
    [catalog, workspace, trackMeta.id],
  );

  const stageTopics = useMemo(
    () =>
      getTopicsForTrack(catalog, workspace, trackMeta.id, stageFilter, {
        includeHidden: showHidden,
      }),
    [catalog, workspace, trackMeta.id, stageFilter, showHidden],
  );

  const hiddenInTrackCount = useMemo(() => {
    const allWithHidden = getTopicsForTrack(catalog, workspace, trackMeta.id, stageFilter, {
      includeHidden: true,
    });
    return allWithHidden.filter((t) => workspace.hiddenTopicIds.has(t.id)).length;
  }, [catalog, workspace, trackMeta.id, stageFilter]);

  const filteredTopics = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return stageTopics.filter((topic) => {
      const studyState = workspace.studyStates.get(topic.id) ?? 'Not started';
      if (statusFilter !== 'All' && studyState !== statusFilter) {
        return false;
      }
      if (needle) {
        const matchName = topic.name.toLowerCase().includes(needle);
        const matchGroup = topic.group.toLowerCase().includes(needle);
        if (!matchName && !matchGroup) return false;
      }
      return true;
    });
  }, [stageTopics, workspace.studyStates, statusFilter, searchQuery]);

  const groupedTopics = useMemo(() => {
    const groups = new Map<string, SharedTopicViewItem[]>();
    for (const topic of filteredTopics) {
      const bucket = groups.get(topic.group);
      if (bucket) {
        bucket.push(topic);
      } else {
        groups.set(topic.group, [topic]);
      }
    }
    return [...groups.entries()];
  }, [filteredTopics]);

  const handleToggleTrackSelected = () => {
    if (isTrackSelected && workspace.selectedTracks.length === 1) {
      setStatusNotice('Keep at least one active exam track selected.');
      return;
    }
    storageAdapter.setTrackSelected(trackMeta.id, !isTrackSelected);
    setStatusNotice(
      !isTrackSelected
        ? `Added ${trackMeta.name} to your active exam tracks.`
        : `Removed ${trackMeta.name} from active exam tracks.`,
    );
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTopicName.trim();
    if (!trimmed) {
      setAddError('Enter a topic name before adding.');
      return;
    }
    storageAdapter.customizeSharedTopic({
      action: 'add',
      exam: newTopicExam,
      name: trimmed,
    });
    setAddError(undefined);
    setNewTopicName('');
    setStatusNotice(`Added "${trimmed}" to ${getExamTrackMeta(catalog, newTopicExam)?.name ?? newTopicExam}.`);
  };

  const openInlineRename = (topic: SharedTopicViewItem) => {
    setEditingTopicId(topic.id);
    setEditMode('rename');
    setRenameDraft(topic.name);
    setRowError(undefined);
  };

  const openInlineSplit = (topic: SharedTopicViewItem) => {
    setEditingTopicId(topic.id);
    setEditMode('split');
    setSplitFirstDraft(`${topic.name} (Part 1)`);
    setSplitSecondDraft(`${topic.name} (Part 2)`);
    setRowError(undefined);
  };

  const openTopicPractice = (topic: SharedTopicViewItem) => {
    if (practiceTopicId === topic.id) {
      setPracticeTopicId(null);
      return;
    }
    const coveringTracks = getSelectedTracksCoveringTopic(catalog, workspace, topic.id);
    const mustAskExam = coveringTracks.length > 1;
    const defaultExam = mustAskExam
      ? ''
      : stageFilter === 'shared'
      ? coveringTracks[0] ?? trackMeta.id
      : trackMeta.id;
    const resolvedStage =
      !defaultExam ? '' : stageFilter && stageFilter !== 'shared'
        ? stageFilter
        : defaultExam
        ? getStageForTopicInTrack(
            catalog,
            defaultExam as ExamTrackId,
            topic.id,
            workspace.customTopics,
          )
        : '';
    setPracticeTopicId(topic.id);
    setPracticeExam(defaultExam);
    setPracticeStage(resolvedStage);
    setPracticeLabel('');
    setPracticeDate(getLocalTodayDate());
    setPracticeCountRaw('10');
    setPracticeCorrectRaw('');
    setPracticeErrors({});
  };

  const handleSaveTopicPractice = (e: React.FormEvent, topic: SharedTopicViewItem) => {
    e.preventDefault();
    const errs: typeof practiceErrors = {};
    if (!practiceExam) {
      errs.exam = 'Choose which exam this practice belongs to.';
    }
    const trimmedLabel = practiceLabel.trim();
    if (!trimmedLabel) {
      errs.label = 'Enter a source, workbook, or practice set name.';
    }
    const countVal = Number(practiceCountRaw);
    if (!Number.isInteger(countVal) || countVal <= 0) {
      errs.count = 'Attempted count must be a positive whole number.';
    }
    let correctVal: number | undefined;
    if (practiceCorrectRaw.trim() !== '') {
      const parsedCor = Number(practiceCorrectRaw);
      if (!Number.isInteger(parsedCor) || parsedCor < 0) {
        errs.correct = 'Correct count must be a non-negative whole number.';
      } else if (!errs.count && parsedCor > countVal) {
        errs.correct = 'Correct count cannot exceed attempted count.';
      } else {
        correctVal = parsedCor;
      }
    }
    if (Object.keys(errs).length > 0) {
      setPracticeErrors(errs);
      return;
    }
    const chosenExam = practiceExam as ExamTrackId;
    const stageToSave =
      practiceStage.trim() ||
      getStageForTopicInTrack(catalog, chosenExam, topic.id, workspace.customTopics);
    storageAdapter.addOutsidePracticeLog({
      exam: chosenExam,
      stage: stageToSave,
      label: trimmedLabel,
      date: practiceDate || getLocalTodayDate(),
      type: 'Questions',
      count: countVal,
      ...(correctVal !== undefined ? { correct: correctVal } : {}),
      topic: topic.id,
    });
    const examTitle = getExamTrackMeta(catalog, chosenExam)?.name ?? chosenExam;
    setStatusNotice(`Logged ${countVal} questions for "${topic.name}" under ${examTitle}.`);
    setPracticeTopicId(null);
    setPracticeErrors({});
  };

  const closeInlineEditor = () => {
    setEditingTopicId(null);
    setEditMode(null);
    setRowError(undefined);
  };

  const handleSaveInlineEdit = (e: React.FormEvent, topicId: string) => {
    e.preventDefault();
    if (editMode === 'rename') {
      const trimmed = renameDraft.trim();
      if (!trimmed) {
        setRowError('Topic name cannot be empty.');
        return;
      }
      storageAdapter.customizeSharedTopic({ action: 'rename', topicId, name: trimmed });
      setStatusNotice(`Renamed topic to "${trimmed}".`);
      closeInlineEditor();
    } else if (editMode === 'split') {
      const first = splitFirstDraft.trim();
      const second = splitSecondDraft.trim();
      if (!first || !second) {
        setRowError('Enter names for both split topics.');
        return;
      }
      storageAdapter.customizeSharedTopic({
        action: 'split',
        topicId,
        firstName: first,
        secondName: second,
      });
      setStatusNotice(`Split topic into "${first}" and "${second}".`);
      closeInlineEditor();
    }
  };

  const masteredCount=getTopicsForTrack(catalog,workspace,trackMeta.id).filter(topic=>{
    const decision=workspace.mastery?.get(trackMeta.id+'/'+topic.id);
    return decision==='accepted' || decision==='manual';
  }).length;
  const studiedPct =
    trackProgress.totalCount > 0
      ? Math.round((trackProgress.studiedCount / trackProgress.totalCount) * 100)
      : 0;

  return (
    <div id={id} role={role} aria-labelledby={ariaLabelledBy} className="shared-checklist-panel">
      {/* Track Summary & Official Sources */}
      <section className="shared-track-header" aria-label={`${trackMeta.name} overview`}>
        <div className="shared-track-title-row">
          <div>
            <div className="shared-track-badges">
              <Badge variant={isTrackSelected ? 'verified' : 'status'}>
                {isTrackSelected ? 'Active Track' : 'Previewing'}
              </Badge>
              <span className="shared-track-cycle font-mono tabular-nums">{trackMeta.cycle}</span>
            </div>
            <h2 className="shared-track-title">{trackMeta.title}</h2>
            <p className="shared-track-note">{trackMeta.note}</p>
          </div>

          <div className="shared-track-actions">
            <div className="shared-track-progress-box">
              <span className="shared-track-progress-label">Track Coverage</span>
              <strong className="shared-track-progress-value font-mono tabular-nums">
                {trackProgress.studiedCount} / {trackProgress.totalCount} ({studiedPct}%)
              </strong>
              <span className="shared-readiness">{masteredCount} mastered for {trackMeta.name}</span>
              <div className="shared-track-bar" aria-hidden="true">
                <div className="shared-track-bar-fill" style={{ width: `${studiedPct}%` }} />
              </div>
            </div>

            <Button
              variant={isTrackSelected ? 'secondary' : 'primary'}
              onClick={handleToggleTrackSelected}
            >
              {isTrackSelected ? 'Active in My Tracks' : 'Add to My Tracks'}
            </Button>
          </div>
        </div>

        {trackMeta.sources.length > 0 && (
          <div className="shared-track-sources">
            <span className="shared-sources-label">Official sources:</span>
            {trackMeta.sources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shared-source-link"
              >
                {src.label}
              </a>
            ))}
          </div>
        )}
      </section>

      {/* Filter & Customize Controls */}
      <div className="shared-controls-bar">
        <div className="shared-filter-field">
          <label htmlFor="shared-exam-select" className="shared-filter-label">
            Exam Track
          </label>
          <select
            id="shared-exam-select"
            className="shared-control"
            value={trackMeta.id}
            onChange={(e) => handleExamChange(e.target.value as ExamTrackId)}
          >
            {EXAM_TRACK_IDS.map((trackId) => {
              const def = catalog.tracks.find((t) => t.id === trackId);
              const active = workspace.selectedTracks.includes(trackId);
              return (
                <option key={trackId} value={trackId}>
                  {def?.name ?? trackId}
                  {active ? ' (Selected)' : ''}
                </option>
              );
            })}
          </select>
        </div>

        <div className="shared-filter-field">
          <label htmlFor="shared-stage-select" className="shared-filter-label">
            Stage / List
          </label>
          <select
            id="shared-stage-select"
            className="shared-control"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">All stages ({trackProgress.totalCount})</option>
            {trackMeta.stages.map((st) => (
              <option key={st.name} value={st.name}>
                {st.name} ({st.topics.length})
              </option>
            ))}
            <option value="shared">Shared ECE starter list (55)</option>
          </select>
        </div>

        <div className="shared-filter-field">
          <label htmlFor="shared-status-filter" className="shared-filter-label">
            Study State
          </label>
          <select
            id="shared-status-filter"
            className="shared-control"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | SharedStudyState)}
          >
            <option value="All">All states</option>
            {SHARED_STUDY_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="shared-filter-field shared-filter-field--search">
          <label htmlFor="shared-search" className="shared-filter-label">
            Search Topics
          </label>
          <input
            id="shared-search"
            type="search"
            className="shared-control"
            placeholder="Filter by topic or group..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="shared-customize-triggers">
          <Button
            variant={showCustomize ? 'primary' : 'secondary'}
            aria-expanded={showCustomize}
            onClick={() => setShowCustomize((prev) => !prev)}
          >
            {showCustomize ? 'Done Customizing' : 'Customize my checklist'}
          </Button>

          {(showCustomize || hiddenInTrackCount > 0) && (
            <label className="shared-hidden-toggle">
              <input
                type="checkbox"
                checked={showHidden}
                onChange={(e) => setShowHidden(e.target.checked)}
              />
              <span>
                Show hidden (<span className="font-mono tabular-nums">{hiddenInTrackCount}</span>)
              </span>
            </label>
          )}
        </div>
      </div>

      {statusNotice && (
        <div role="status" aria-live="polite" className="shared-status-notice">
          {statusNotice}
        </div>
      )}

      {/* Customize Drawer */}
      {showCustomize && (
        <section className="shared-customize-drawer" aria-label="Add custom topic">
          <div className="shared-customize-head">
            <h3 className="shared-customize-title">Customize My Checklist</h3>
            <p className="shared-customize-copy">
              Add a custom topic to an exam track, or rename, split, and hide existing topics inline below.
            </p>
          </div>
          <form noValidate onSubmit={handleAddTopic} className="shared-add-form">
            <div className="shared-add-field">
              <label htmlFor="shared-add-topic-name" className="shared-filter-label">
                New Topic Name
              </label>
              <input
                id="shared-add-topic-name"
                type="text"
                className="shared-control"
                placeholder="e.g. Radar & Telemetry Links"
                value={newTopicName}
                onChange={(e) => {
                  setNewTopicName(e.target.value);
                  if (addError) setAddError(undefined);
                }}
                {...getFieldValidationProps(addError, 'shared-add-topic-error')}
              />
              <FieldError id="shared-add-topic-error" error={addError} />
            </div>

            <div className="shared-add-exam-field">
              <label htmlFor="shared-add-topic-exam" className="shared-filter-label">
                Target Exam Track
              </label>
              <select
                id="shared-add-topic-exam"
                className="shared-control"
                value={newTopicExam}
                onChange={(e) => setNewTopicExam(e.target.value as ExamTrackId)}
              >
                {catalog.tracks.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.name}
                  </option>
                ))}
              </select>
            </div>

            <Button type="submit" variant="primary" className="shared-add-submit">
              Add Topic
            </Button>
          </form>
        </section>
      )}

      {/* Grouped Topic Checklist */}
      {groupedTopics.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No checklist topics match these filters"
          body="Clear your search text, switch stage filters, or show hidden items."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setStageFilter('');
                setStatusFilter('All');
                setSearchQuery('');
              }}
            >
              Reset Checklist Filters
            </Button>
          }
        />
      ) : (
        <div className="shared-groups-list">
          {groupedTopics.map(([groupName, groupItems]) => {
            const groupStudied = groupItems.filter(
              (item) => workspace.studyStates.get(item.id) === 'Studied',
            ).length;
            return (
              <section key={groupName} className="shared-group-block">
                <div className="shared-group-head">
                  <h3 className="shared-group-title">{groupName}</h3>
                  <span className="shared-group-count font-mono tabular-nums">
                    {groupStudied} / {groupItems.length} studied
                  </span>
                </div>

                <ul className="shared-topic-list">
                  {groupItems.map((topic) => {
                    const studyState = workspace.studyStates.get(topic.id) ?? 'Not started';
                    const revCount = workspace.revisions.get(topic.id) ?? 0;
                    const latestRevAt = workspace.latestRevisionAt.get(topic.id);
                    const linkedSheets = getRevisionSheetsForSharedTopic(topic.id);
                    const isHidden = workspace.hiddenTopicIds.has(topic.id);
                    const isEditing = editingTopicId === topic.id;
                    const isLoggingPractice = practiceTopicId === topic.id;
                    const statsByExam = getTopicPracticeStatsByExam(workspace.practice, topic.id);
                    const coveringTracks = getSelectedTracksCoveringTopic(
                      catalog,
                      workspace,
                      topic.id,
                    );
                    const mustAskExam = coveringTracks.length > 1;

                    return (
                      <li
                        key={topic.id}
                        className={`shared-topic-row ${isHidden ? 'shared-topic-row--hidden' : ''}`}
                      >
                        <div className="shared-topic-main">
                          <div className="shared-topic-title-line">
                            <span className="shared-topic-name">{topic.name}</span>
                            {topic.isCustom && <Badge variant="status">Custom</Badge>}
                            {isHidden && <Badge variant="needs-review">Hidden</Badge>}
                          </div>

                          {statsByExam.size > 0 && (
                            <div className="shared-topic-attempts">
                              {[...statsByExam.entries()].map(([exId, st]) => {
                                const exName = getExamTrackMeta(catalog, exId)?.name ?? exId;
                                return (
                                  <span
                                    key={exId}
                                    className="shared-attempt-chip font-mono tabular-nums"
                                  >
                                    {exName}: {st.attempted} attempted
                                    {st.scored > 0 && ` · ${st.correct}/${st.scored} correct`}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          <TopicMastery workspace={workspace} exam={selectedExam} topic={topic.id}/>
                          {linkedSheets.length > 0 && (
                            <div className="shared-topic-sheets">
                              {linkedSheets.map((sheet) =>
                                inRouter ? (
                                  <Link
                                    key={sheet.id}
                                    to={`/sheets/${sheet.id}`}
                                    className="shared-sheet-link"
                                  >
                                    Sheet: {sheet.title}
                                  </Link>
                                ) : (
                                  <a
                                    key={sheet.id}
                                    href={`/sheets/${sheet.id}`}
                                    className="shared-sheet-link"
                                  >
                                    Sheet: {sheet.title}
                                  </a>
                                ),
                              )}
                            </div>
                          )}
                        </div>

                        <div className="shared-topic-controls">
                          <div
                            className="shared-state-group"
                            role="group"
                            aria-label={`Study state for ${topic.name}`}
                          >
                            {SHARED_STUDY_STATES.map((st) => {
                              const active = studyState === st;
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => storageAdapter.setSharedTopicState(topic.id, st)}
                                  className={`shared-state-btn ${
                                    active
                                      ? st === 'Studied'
                                        ? 'shared-state-btn--studied'
                                        : st === 'Studying'
                                        ? 'shared-state-btn--studying'
                                        : 'shared-state-btn--active'
                                      : ''
                                  }`}
                                >
                                  {st}
                                </button>
                              );
                            })}
                          </div>

                          <div className="shared-rev-box">
                            <span className="shared-rev-count font-mono tabular-nums">
                              Revs: {revCount}
                              {latestRevAt ? ` · Latest ${latestRevAt.slice(0, 10)}` : ''}
                            </span>
                            <Button
                              variant="secondary"
                              onClick={() => {
                                storageAdapter.incrementSharedTopicRevision(topic.id);
                                setStatusNotice(`Logged revision #${revCount + 1} for "${topic.name}".`);
                              }}
                              aria-label={`Add revision for ${topic.name}`}
                            >
                              +1 Rev
                            </Button>
                            <Button
                              variant="quiet"
                              disabled={revCount === 0}
                              onClick={() => {
                                const undone = storageAdapter.undoLatestSharedTopicRevision(topic.id);
                                if (undone) {
                                  setStatusNotice(`Undid latest revision for "${topic.name}".`);
                                }
                              }}
                              aria-label={`Undo latest revision for ${topic.name}`}
                            >
                              Undo rev
                            </Button>
                            <Button
                              variant={isLoggingPractice ? 'primary' : 'secondary'}
                              onClick={() => openTopicPractice(topic)}
                              aria-expanded={isLoggingPractice}
                              aria-label={`Log practice for ${topic.name}`}
                            >
                              Log practice
                            </Button>
                          </div>

                          {showCustomize && (
                            <div className="shared-row-customize">
                              <Button variant="secondary" onClick={() => openInlineRename(topic)}>
                                Rename
                              </Button>
                              <Button variant="secondary" onClick={() => openInlineSplit(topic)}>
                                Split into two
                              </Button>
                              <Button
                                variant="secondary"
                                onClick={() => {
                                  storageAdapter.customizeSharedTopic({
                                    action: 'toggleHide',
                                    topicId: topic.id,
                                  });
                                  setStatusNotice(
                                    isHidden
                                      ? `Restored "${topic.name}".`
                                      : `Hidden "${topic.name}" from active checklist.`,
                                  );
                                }}
                              >
                                {isHidden ? 'Restore' : 'Hide'}
                              </Button>
                            </div>
                          )}
                        </div>

                        {isEditing && editMode && (
                          <form
                            noValidate
                            onSubmit={(e) => handleSaveInlineEdit(e, topic.id)}
                            className="shared-inline-editor"
                          >
                            {editMode === 'rename' ? (
                              <div className="shared-inline-fields">
                                <label htmlFor={`rename-${topic.id}`} className="shared-filter-label">
                                  New Name
                                </label>
                                <input
                                  id={`rename-${topic.id}`}
                                  type="text"
                                  className="shared-control"
                                  value={renameDraft}
                                  onChange={(e) => {
                                    setRenameDraft(e.target.value);
                                    if (rowError) setRowError(undefined);
                                  }}
                                />
                              </div>
                            ) : (
                              <div className="shared-inline-split-grid">
                                <div className="shared-inline-fields">
                                  <label
                                    htmlFor={`split-1-${topic.id}`}
                                    className="shared-filter-label"
                                  >
                                    First Split Topic
                                  </label>
                                  <input
                                    id={`split-1-${topic.id}`}
                                    type="text"
                                    className="shared-control"
                                    value={splitFirstDraft}
                                    onChange={(e) => {
                                      setSplitFirstDraft(e.target.value);
                                      if (rowError) setRowError(undefined);
                                    }}
                                  />
                                </div>
                                <div className="shared-inline-fields">
                                  <label
                                    htmlFor={`split-2-${topic.id}`}
                                    className="shared-filter-label"
                                  >
                                    Second Split Topic
                                  </label>
                                  <input
                                    id={`split-2-${topic.id}`}
                                    type="text"
                                    className="shared-control"
                                    value={splitSecondDraft}
                                    onChange={(e) => {
                                      setSplitSecondDraft(e.target.value);
                                      if (rowError) setRowError(undefined);
                                    }}
                                  />
                                </div>
                              </div>
                            )}

                            <FieldError id={`row-edit-err-${topic.id}`} error={rowError} />

                            <div className="shared-inline-actions">
                              <Button type="button" variant="secondary" onClick={closeInlineEditor}>
                                Cancel
                              </Button>
                              <Button type="submit" variant="primary">
                                {editMode === 'rename' ? 'Save Name' : 'Split Topic'}
                              </Button>
                            </div>
                          </form>
                        )}

                        {isLoggingPractice && (
                          <form
                            noValidate
                            onSubmit={(e) => handleSaveTopicPractice(e, topic)}
                            className="shared-inline-editor shared-practice-drawer"
                          >
                            <div className="shared-inline-split-grid">
                              <div className="shared-inline-fields">
                                <label
                                  htmlFor={`topic-prac-exam-${topic.id}`}
                                  className="shared-filter-label"
                                >
                                  Which exam was this practice for?
                                </label>
                                <select
                                  id={`topic-prac-exam-${topic.id}`}
                                  className="shared-control"
                                  value={practiceExam}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPracticeExam(val);
                                    setPracticeErrors((prev) => ({ ...prev, exam: undefined }));
                                    if (val) {
                                      setPracticeStage(
                                        getStageForTopicInTrack(
                                          catalog,
                                          val as ExamTrackId,
                                          topic.id,
                                          workspace.customTopics,
                                        ),
                                      );
                                    } else {
                                      setPracticeStage('');
                                    }
                                  }}
                                  {...getFieldValidationProps(
                                    practiceErrors.exam,
                                    `topic-prac-exam-err-${topic.id}`,
                                  )}
                                >
                                  {mustAskExam && <option value="">Select exam track...</option>}
                                  {(mustAskExam && stageFilter === 'shared' ? coveringTracks : EXAM_TRACK_IDS).map((exId) => (
                                    <option key={exId} value={exId}>
                                      {getExamTrackMeta(catalog, exId)?.name ?? exId}
                                    </option>
                                  ))}
                                </select>
                                <FieldError
                                  id={`topic-prac-exam-err-${topic.id}`}
                                  error={practiceErrors.exam}
                                />
                              </div>

                              <div className="shared-inline-fields">
                                <label
                                  htmlFor={`topic-prac-stage-${topic.id}`}
                                  className="shared-filter-label"
                                >
                                  Exam Stage
                                </label>
                                <input
                                  id={`topic-prac-stage-${topic.id}`}
                                  type="text"
                                  className="shared-control"
                                  value={practiceStage}
                                  placeholder="Optional stage"
                                  onChange={(e) => setPracticeStage(e.target.value)}
                                />
                              </div>

                              <div className="shared-inline-fields">
                                <label
                                  htmlFor={`topic-prac-label-${topic.id}`}
                                  className="shared-filter-label"
                                >
                                  Topic Practice Label
                                </label>
                                <input
                                  id={`topic-prac-label-${topic.id}`}
                                  type="text"
                                  className="shared-control"
                                  placeholder="e.g. Workbook Ch.2"
                                  value={practiceLabel}
                                  onChange={(e) => {
                                    setPracticeLabel(e.target.value);
                                    setPracticeErrors((prev) => ({ ...prev, label: undefined }));
                                  }}
                                  {...getFieldValidationProps(
                                    practiceErrors.label,
                                    `topic-prac-label-err-${topic.id}`,
                                  )}
                                />
                                <FieldError
                                  id={`topic-prac-label-err-${topic.id}`}
                                  error={practiceErrors.label}
                                />
                              </div>

                              <div className="shared-inline-fields">
                                <label
                                  htmlFor={`topic-prac-count-${topic.id}`}
                                  className="shared-filter-label"
                                >
                                  Attempted Questions
                                </label>
                                <input
                                  id={`topic-prac-count-${topic.id}`}
                                  type="number"
                                  className="shared-control outside-control--mono tabular-nums"
                                  value={practiceCountRaw}
                                  onChange={(e) => {
                                    setPracticeCountRaw(e.target.value);
                                    setPracticeErrors((prev) => ({ ...prev, count: undefined }));
                                  }}
                                  {...getFieldValidationProps(
                                    practiceErrors.count,
                                    `topic-prac-count-err-${topic.id}`,
                                  )}
                                />
                                <FieldError
                                  id={`topic-prac-count-err-${topic.id}`}
                                  error={practiceErrors.count}
                                />
                              </div>

                              <div className="shared-inline-fields">
                                <label
                                  htmlFor={`topic-prac-correct-${topic.id}`}
                                  className="shared-filter-label"
                                >
                                  Correct Answers (Optional)
                                </label>
                                <input
                                  id={`topic-prac-correct-${topic.id}`}
                                  type="number"
                                  className="shared-control outside-control--mono tabular-nums"
                                  placeholder="Optional"
                                  value={practiceCorrectRaw}
                                  onChange={(e) => {
                                    setPracticeCorrectRaw(e.target.value);
                                    setPracticeErrors((prev) => ({ ...prev, correct: undefined }));
                                  }}
                                  {...getFieldValidationProps(
                                    practiceErrors.correct,
                                    `topic-prac-correct-err-${topic.id}`,
                                  )}
                                />
                                <FieldError
                                  id={`topic-prac-correct-err-${topic.id}`}
                                  error={practiceErrors.correct}
                                />
                              </div>

                              <div className="shared-inline-fields">
                                <label
                                  htmlFor={`topic-prac-date-${topic.id}`}
                                  className="shared-filter-label"
                                >
                                  Practice Date
                                </label>
                                <input
                                  id={`topic-prac-date-${topic.id}`}
                                  type="date"
                                  className="shared-control outside-control--mono tabular-nums"
                                  value={practiceDate}
                                  onChange={(e) => setPracticeDate(e.target.value)}
                                />
                              </div>
                            </div>

                            <div className="shared-inline-actions">
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setPracticeTopicId(null)}
                              >
                                Cancel
                              </Button>
                              <Button type="submit" variant="primary">
                                Save Topic Practice
                              </Button>
                            </div>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
