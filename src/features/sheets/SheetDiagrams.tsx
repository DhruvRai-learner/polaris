import React, { useId } from 'react';
import type { RevisionSheetDiagram, SvgPrimitive } from '@/domain/types';
import { MathMarkdown } from '@/ui/MathMarkdown';

function renderSvgPrimitive(
  el: SvgPrimitive,
  index: number,
  markerIdMap: Map<string, string>,
): React.ReactNode {
  switch (el.tag) {
    case 'line': {
      const markerUrl = el.markerEnd
        ? `url(#${markerIdMap.get(el.markerEnd) ?? el.markerEnd})`
        : undefined;
      return (
        <line
          key={`el-${index}`}
          x1={el.x1}
          y1={el.y1}
          x2={el.x2}
          y2={el.y2}
          className={el.className}
          markerEnd={markerUrl}
        />
      );
    }
    case 'path':
      return <path key={`el-${index}`} d={el.d} className={el.className} />;
    case 'circle':
      return (
        <circle
          key={`el-${index}`}
          cx={el.cx}
          cy={el.cy}
          r={el.r}
          className={el.className}
        />
      );
    case 'rect':
      return (
        <rect
          key={`el-${index}`}
          x={el.x}
          y={el.y}
          width={el.width}
          height={el.height}
          className={el.className}
        />
      );
    case 'polygon':
      return (
        <polygon key={`el-${index}`} points={el.points} className={el.className} />
      );
    case 'text':
      return (
        <text
          key={`el-${index}`}
          x={el.x}
          y={el.y}
          textAnchor={el.textAnchor}
          className={el.className}
        >
          {el.runs.map((run, runIdx) =>
            run.dy !== undefined || run.fontSize !== undefined ? (
              <tspan key={`run-${runIdx}`} dy={run.dy} fontSize={run.fontSize}>
                {run.text}
              </tspan>
            ) : (
              <React.Fragment key={`run-${runIdx}`}>{run.text}</React.Fragment>
            ),
          )}
        </text>
      );
  }
}

export interface SheetDiagramFigureProps {
  diagram: RevisionSheetDiagram;
}

export const SheetDiagramFigure: React.FC<SheetDiagramFigureProps> = ({
  diagram,
}) => {
  const rawUid = useId();
  const safeUid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '') || 'diag';
  const titleId = `sheet-diag-${diagram.id}-${safeUid}-title`;
  const descId = `sheet-diag-${diagram.id}-${safeUid}-desc`;

  const markerIdMap = new Map<string, string>();
  for (const marker of diagram.markers) {
    markerIdMap.set(marker.id, `sheet-diag-${diagram.id}-${safeUid}-m-${marker.id}`);
  }

  return (
    <figure className="sheet-fig">
      <h3 className="sheet-fig-headline">
        <MathMarkdown content={diagram.headline} inline />
      </h3>
      <div
        className="sheet-fig-scroll"
        tabIndex={0}
        role="region"
        aria-label={diagram.title}
      >
        <svg
          className="sheet-fig-svg"
          viewBox={diagram.viewBox}
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
        >
          <title id={titleId}>{diagram.title}</title>
          <desc id={descId}>{diagram.desc}</desc>
          {diagram.markers.length > 0 && (
            <defs>
              {diagram.markers.map((marker) => {
                const scopedId = markerIdMap.get(marker.id) ?? marker.id;
                return (
                  <marker
                    key={scopedId}
                    id={scopedId}
                    className={marker.className}
                    viewBox={marker.viewBox}
                    refX={marker.refX}
                    refY={marker.refY}
                    markerWidth={marker.markerWidth}
                    markerHeight={marker.markerHeight}
                    orient={marker.orient}
                  >
                    <path d={marker.d} />
                  </marker>
                );
              })}
            </defs>
          )}
          {diagram.elements.map((el, idx) =>
            renderSvgPrimitive(el, idx, markerIdMap),
          )}
        </svg>
      </div>
      <figcaption className="sheet-fig-caption">
        <MathMarkdown content={diagram.caption} inline />
      </figcaption>
    </figure>
  );
};

export interface SheetDiagramsProps {
  diagrams: readonly RevisionSheetDiagram[];
}

export const SheetDiagrams: React.FC<SheetDiagramsProps> = ({ diagrams }) => {
  return (
    <div className="sheet-diagrams">
      {diagrams.map((diagram) => (
        <SheetDiagramFigure key={diagram.id} diagram={diagram} />
      ))}
    </div>
  );
};
