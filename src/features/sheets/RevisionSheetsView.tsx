import { FormulaAtlas } from './FormulaAtlas';
import { WorkedNotes } from './WorkedNotes';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { contentLoader, getRevisionSheet, getRevisionSheets } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getSharedTopicForRevisionSheet } from '@/domain/exam-tracks';
import type { RevisionSheet, RevisionSheetBlock } from '@/domain/types';
import { ActiveRecall, ActiveRecallGroup } from '@/ui/ActiveRecall';
import { Button } from '@/ui/Button';
import { KaTeXView } from '@/ui/KaTeXView';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { StateBlock } from '@/ui/StateBlock';
import { countTopicProgress, TopicProgressBar } from '@/ui/StudyMetrics';
import { usePolarisReducedMotion } from '@/ui/motion';
import { SheetDiagrams } from './SheetDiagrams';
import './RevisionSheetsView.css';

function renderSectionBlock(block: RevisionSheetBlock, index: number): React.ReactNode {
  switch (block.kind) {
    case 'prose':
      return (
        <div key={`block-${index}`} className="sheet-prose">
          <MathMarkdown content={block.content} />
        </div>
      );
    case 'equations': {
      const eqClass = [
        'sheet-eq',
        block.variant === 'key' ? 'sheet-eq--key' : '',
        block.variant === 'worked' ? 'sheet-eq--worked' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return (
        <div key={`block-${index}`} className={eqClass}>
          {block.lines.map((line, lineIdx) => (
            <div key={`eq-${lineIdx}`} className="sheet-ml">
              <KaTeXView content={`$$\n${line}\n$$`} />
            </div>
          ))}
        </div>
      );
    }
    case 'shortcut':
      return (
        <div key={`block-${index}`} className="sheet-short">
          <MathMarkdown content={block.content} />
        </div>
      );
    case 'worked-prose':
      return (
        <div key={`block-${index}`} className="sheet-worked">
          <MathMarkdown content={block.content} />
        </div>
      );
  }
}

function renderTablesContent(sheet: RevisionSheet): React.ReactNode {
  return sheet.tables.map((table) => (
    <div key={table.heading} className="sheet-table-group">
      <h3 className="sheet-table-heading">{table.heading}</h3>
      <div
        className="sheet-tbl"
        tabIndex={0}
        role="region"
        aria-label={table.heading}
      >
        <table>
          <thead>
            <tr>
              {table.headers.map((header) => (
                <th key={header} scope="col">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIdx) => (
              <tr key={`row-${rowIdx}`}>
                <th scope="row">
                  <MathMarkdown content={row.rowHeader} inline />
                </th>
                {row.cells.map((cell, cellIdx) => {
                  const cellClass = [
                    cell.hot ? 'sheet-cell--hot' : '',
                    cell.nowrap ? 'sheet-cell--nw' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <td key={`cell-${cellIdx}`} className={cellClass || undefined}>
                      <MathMarkdown content={cell.content} inline />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  ));
}

function readSheetProgress() {
  return { progress: storageAdapter.getAllProgress(), workspace: storageAdapter.getTrackWorkspaceState() };
}

export const RevisionSheetsView: React.FC = () => {
  const { sheetId } = useParams<{ sheetId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const prefersReducedMotion = usePolarisReducedMotion();

  const allSheets = getRevisionSheets();
  const topics = contentLoader.getSyllabus('gate-ece')?.topics ?? [];
  const [{ progress, workspace }, setProgress] = useState(readSheetProgress);
  useEffect(() => {
    const refresh = () => setProgress(readSheetProgress());
    const unsubscribe = storageAdapter.subscribe(refresh);
    refresh();
    return unsubscribe;
  }, []);
  const requestedId = sheetId ?? searchParams.get('sheet') ?? undefined;

  const activeSheet: RevisionSheet | null = requestedId
    ? getRevisionSheet(requestedId)
    : (allSheets[0] ?? null);
  const sharedTopicId = activeSheet && getSharedTopicForRevisionSheet(activeSheet.id);
  const sharedTopic = sharedTopicId && workspace.topics.get(sharedTopicId);
  const revisions = sharedTopic ? workspace.revisions.get(sharedTopic.id) ?? 0 : 0;

  const handleTocClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    targetId: string,
  ) => {
    const target = document.getElementById(targetId);
    if (!target) return;
    event.preventDefault();
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  if (allSheets.length === 0) {
    return (
      <div className="revision-sheets-view">
        <StateBlock
          kind="empty"
          title="No revision sheets available"
          body="Engineering Mathematics formula tear-sheets could not be loaded."
          action={
            <Button variant="primary" onClick={() => navigate('/')}>
              Return to Today
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="revision-sheets-view">
      <div className="sheets-heading"><strong>Revision sheets</strong>
        {activeSheet && <a href="#recall" onClick={e=>handleTocClick(e,'recall')}>Jump to recall ↓</a>}
      </div>
      <WorkedNotes/>
      <FormulaAtlas/>
      <nav className="sheet-selector" aria-label="Revision sheets">
        {allSheets.map((s) => {
          const isCurrent = activeSheet?.id === s.id;
          const related = topics.filter((topic) => s.relatedTopicIds.includes(topic.id));
          const counts = countTopicProgress(related, progress);
          return (
            <Link
              key={s.id}
              to={`/sheets/${s.id}`}
              aria-labelledby={'sheet-title-' + s.id}
              aria-describedby={counts.lectures > 0 ? 'sheet-lectures-' + s.id : undefined}
              aria-current={isCurrent ? 'page' : undefined}
              className={[
                'sheet-selector-link',
                isCurrent ? 'sheet-selector-link--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span id={'sheet-title-' + s.id}>{s.title}</span>
              {counts.lectures > 0 && (
                <span className="sheet-selector-progress" id={'sheet-lectures-' + s.id}>
                  {counts.lecturesDone} / {counts.lectures} topic lectures
                  <TopicProgressBar done={counts.lecturesDone} total={counts.lectures}
                    label={s.title + ' topic lectures completed'} />
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {!activeSheet ? (
        <StateBlock
          kind="empty"
          title="Revision sheet not found"
          body={`No Engineering Mathematics tear-sheet matches "${requestedId ?? ''}". Choose a sheet above or return to the default index.`}
          action={
            <Button variant="primary" onClick={() => navigate('/sheets')}>
              Open Linear Algebra sheet
            </Button>
          }
        />
      ) : (
        <article className="sheet-article" aria-labelledby="sheet-hero-heading">
          <header className="sheet-hero">
            <h1 id="sheet-hero-heading" className="sheet-hero-title">
              <MathMarkdown content={activeSheet.heroHeadline} inline />
            </h1>
            <p className="sheet-lede">
              <MathMarkdown content={activeSheet.lede} inline />
            </p>
            <div className="sheet-model">
              <h2>Core mental model</h2>
              <MathMarkdown content={activeSheet.mentalModel} />
            </div>

            <div className="sheet-strip" aria-label="Sheet summary">
              {activeSheet.specStrip.map((item) => (
                <div key={item.label} className="sheet-strip-cell">
                  <div className="sheet-k">{item.label}</div>
                  <div className="sheet-v">
                    <MathMarkdown content={item.content} inline />
                  </div>
                </div>
              ))}
            </div>

            <nav className="sheet-toc" aria-label="On this page">
              {activeSheet.sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="sheet-toc-link"
                  onClick={(e) => handleTocClick(e, sec.id)}
                >
                  {sec.tocLabel}
                </a>
              ))}
              <a
                href="#diagrams"
                className="sheet-toc-link"
                onClick={(e) => handleTocClick(e, 'diagrams')}
              >
                {activeSheet.diagramsTocLabel}
              </a>
              <a
                href="#matrices"
                className="sheet-toc-link"
                onClick={(e) => handleTocClick(e, 'matrices')}
              >
                {activeSheet.tablesTocLabel}
              </a>
              <a
                href="#traps"
                className="sheet-toc-link"
                onClick={(e) => handleTocClick(e, 'traps')}
              >
                {activeSheet.trapsTocLabel}
              </a>
              <a
                href="#recall"
                className="sheet-toc-link"
                onClick={(e) => handleTocClick(e, 'recall')}
              >
                {activeSheet.recallTocLabel}
              </a>
            </nav>
          </header>

          {activeSheet.sections.map((section) => (
            <section key={section.id} className="sheet-section">
              <div className="sheet-grid sheet-sec">
                <div className="sheet-c4">
                  <h2 id={section.id} className="sheet-sec-heading">
                    <MathMarkdown content={section.heading} inline />
                  </h2>
                </div>
                <div className="sheet-c8">
                  {section.blocks.map((block, bIdx) =>
                    renderSectionBlock(block, bIdx),
                  )}
                </div>
              </div>
            </section>
          ))}

          <section className="sheet-section">
            <div className="sheet-grid sheet-sec">
              <div className="sheet-c4">
                <h2 id="diagrams" className="sheet-sec-heading">
                  {activeSheet.diagramsHeading}
                </h2>
              </div>
              <div className="sheet-c8">
                <SheetDiagrams diagrams={activeSheet.diagrams} />
              </div>
            </div>
          </section>

          <section className="sheet-section">
            <div className="sheet-grid sheet-sec">
              {activeSheet.tablesLayout === 'split' ? (
                <>
                  <div className="sheet-c4">
                    <h2 id="matrices" className="sheet-sec-heading">
                      {activeSheet.tablesHeading}
                    </h2>
                  </div>
                  <div
                    className={[
                      'sheet-c8',
                      'sheet-tables',
                      activeSheet.tablesWideMinWidth
                        ? 'sheet-tables--wide-min'
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {renderTablesContent(activeSheet)}
                  </div>
                </>
              ) : (
                <>
                  <div className="sheet-c12">
                    <h2 id="matrices" className="sheet-sec-heading">
                      {activeSheet.tablesHeading}
                    </h2>
                  </div>
                  <div
                    className={[
                      'sheet-wide',
                      'sheet-tables',
                      activeSheet.tablesWideMinWidth
                        ? 'sheet-tables--wide-min'
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {renderTablesContent(activeSheet)}
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="sheet-band" aria-labelledby="traps">
            <div className="sheet-grid sheet-sec sheet-sec--band">
              <div className="sheet-c12">
                <h2 id="traps" className="sheet-sec-heading">
                  {activeSheet.trapsHeading}
                </h2>
              </div>
              <div className="sheet-c12 sheet-traps">
                {activeSheet.traps.map((trap) => (
                  <article key={trap.title} className="sheet-trap">
                    <h3>{trap.title}</h3>
                    <MathMarkdown content={trap.body} />
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section className="sheet-section">
            <div className="sheet-grid sheet-sec">
              <div className="sheet-c4">
                <h2 id="recall" className="sheet-sec-heading">
                  {activeSheet.recallHeading}
                </h2>
              </div>
              <div className="sheet-c8">
                <ActiveRecallGroup showToolbar className="sheet-recall-group">
                  <div className="sheet-qs">
                    {activeSheet.recallItems.map((item) => (
                      <div key={item.number} className="sheet-qc-item">
                        <div className="sheet-qc-q">
                          <span className="sheet-qc-num tabular-nums">
                            {item.number}
                          </span>
                          <div className="sheet-qc-prompt">
                            <MathMarkdown content={item.question} />
                          </div>
                        </div>
                        <ActiveRecall
                          label={`Answer ${item.number}`}
                          className="sheet-qc-recall"
                        >
                          <p className="sheet-qc-a">
                            <span className="tabular-nums">{item.number}: </span>
                            <MathMarkdown content={item.answer} inline />
                          </p>
                          <p className="sheet-qc-w">
                            <MathMarkdown content={item.working} inline />
                          </p>
                        </ActiveRecall>
                      </div>
                    ))}
                  </div>
                </ActiveRecallGroup>
                {sharedTopic && (
                  <div className="sheet-revision-action">
                    <Button variant="primary" onClick={() => storageAdapter.incrementSharedTopicRevision(sharedTopic.id)}>
                      Mark sheet revised
                    </Button>
                    {revisions>0 && <Button variant="quiet" onClick={()=>storageAdapter.undoLatestSharedTopicRevision(sharedTopic.id)}>
                      Undo last revision
                    </Button>}
                    <span role="status">
                      {sharedTopic.name} · {revisions} {revisions === 1 ? 'revision' : 'revisions'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </section>
        </article>
      )}
    </div>
  );
};

export default RevisionSheetsView;
