import React from 'react';
import {
  CATEGORY_META,
  FEATURE_ROWS,
  formatFeatureValue,
  getNormalizedBarRatio,
} from '../lib/model';
import { ScanPhase } from '../types';

interface MeasurementsTableProps {
  features: number[] | null;
  phase: ScanPhase;
  /** 0..30 measurements revealed so far */
  revealedCount: number;
}

const CATEGORY_GROUPS = [
  { category: 'size' as const, gridRow: '2 / span 3' },
  { category: 'surface' as const, gridRow: '5 / span 2' },
  { category: 'shape' as const, gridRow: '7 / span 5' },
];

export const MeasurementsTable: React.FC<MeasurementsTableProps> = ({
  features,
  phase,
  revealedCount,
}) => {
  const isCellRevealed = (rowIdx: number, colIdx: 0 | 1 | 2) => {
    if (phase === 'idle' || !features) return false;
    if (phase === 'done') return true;
    const cellOrder = rowIdx * 3 + colIdx; // 0..29
    return cellOrder < revealedCount;
  };

  return (
    <section className="card table-card" aria-label="Cell nuclei measurements">
      <div className="measurements-grid">
        {/* Header Row (row 1) */}
        <div style={{ gridRow: 1, gridColumn: 1 }} aria-hidden="true" />
        <div className="mg-header col-label" style={{ gridRow: 1, gridColumn: 2 }}>
          Bar: against the average
        </div>
        <div className="mg-header col-stat" style={{ gridRow: 1, gridColumn: 3 }}>
          Mean
        </div>
        <div className="mg-header col-stat" style={{ gridRow: 1, gridColumn: 4 }}>
          Std. error
        </div>
        <div className="mg-header col-stat" style={{ gridRow: 1, gridColumn: 5 }}>
          Worst
        </div>

        {/* Vertical Category Pills (column 1) */}
        {CATEGORY_GROUPS.map(({ category, gridRow }) => {
          const meta = CATEGORY_META[category];
          return (
            <div
              key={category}
              className="cat-pill-grid"
              style={{
                gridColumn: 1,
                gridRow,
                backgroundColor: meta.color,
              }}
            >
              {meta.label}
            </div>
          );
        })}

        {/* 10 Feature Rows (rows 2..11) */}
        {FEATURE_ROWS.map((row, rowIdx) => {
          const meta = CATEGORY_META[row.category];
          const gridRow = rowIdx + 2;
          const cols: Array<0 | 1 | 2> = [0, 1, 2];

          return (
            <React.Fragment key={row.id}>
              <div
                className="mg-row-label"
                style={{ gridRow, gridColumn: 2 }}
              >
                {row.label}
              </div>

              {cols.map((colIdx) => {
                const featureIdx = row.baseIndex + colIdx * 10;
                const revealed = isCellRevealed(rowIdx, colIdx);
                const val = features ? features[featureIdx] : 0;
                const ratio = revealed
                  ? getNormalizedBarRatio(val, featureIdx)
                  : 0;

                return (
                  <div
                    key={colIdx}
                    className="mg-stat-cell"
                    style={{ gridRow, gridColumn: colIdx + 3 }}
                  >
                    <span
                      className={`stat-value${revealed ? '' : ' placeholder'}`}
                    >
                      {revealed ? formatFeatureValue(val, colIdx, row) : '0.000'}
                    </span>
                    <span
                      className="stat-bar-track"
                      style={{ backgroundColor: meta.track }}
                    >
                      <span
                        className="stat-bar-fill"
                        style={{
                          display: 'block',
                          width: revealed ? `${Math.round(ratio * 100)}%` : '0%',
                          backgroundColor: meta.color,
                          opacity: revealed ? 1 : 0,
                        }}
                      />
                    </span>
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
    </section>
  );
};
