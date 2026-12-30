import React from 'react';
import { Check, BarChart3 } from 'lucide-react';
import { Diagnosis, ScanPhase } from '../types';

interface AssessmentBarProps {
  phase: ScanPhase;
  scannedCount: number; // 0..30
  verdict: Diagnosis | null;
  benignProb: number | null;
  reviewed: boolean;
  nucleiDetected?: number;
  isUpload?: boolean;
  onToggleReview: () => void;
  onOpenShap: () => void;
}

/**
 * 30-segment radial ring matching CellSense video:
 * 9 amber (Size), 6 teal (Surface), 15 pink (Shape) = 30 measurements
 */
const RadialGauge: React.FC<{ count: number; phase: ScanPhase; verdict: Diagnosis | null }> = ({
  count,
  phase,
  verdict,
}) => {
  const total = 30;
  const cx = 36;
  const cy = 36;
  const innerR = 23.5;
  const outerR = 31;

  const colorForIndex = (i: number) => {
    if (i < 9) return '#E89B22'; // Size (3 x 3)
    if (i < 15) return '#1F9B94'; // Surface (2 x 3)
    return '#D63E76'; // Shape (5 x 3)
  };

  return (
    <div className="gauge-wrap">
      <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
        {Array.from({ length: total }).map((_, i) => {
          const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
          const x1 = cx + Math.cos(angle) * innerR;
          const y1 = cy + Math.sin(angle) * innerR;
          const x2 = cx + Math.cos(angle) * outerR;
          const y2 = cy + Math.sin(angle) * outerR;
          const lit = i < count;
          return (
            <line
              key={i}
              x1={x1.toFixed(2)}
              y1={y1.toFixed(2)}
              x2={x2.toFixed(2)}
              y2={y2.toFixed(2)}
              stroke={lit ? colorForIndex(i) : '#DCE4E5'}
              strokeWidth={3.6}
              strokeLinecap="butt"
              style={{ transition: 'stroke 0.14s ease' }}
            />
          );
        })}
      </svg>

      <div className="gauge-center">
        {phase === 'done' && verdict ? (
          <div className={`gauge-status-icon ${verdict}`}>
            {verdict === 'benign' ? (
              <Check size={23} strokeWidth={3.2} />
            ) : (
              <span style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>!</span>
            )}
          </div>
        ) : (
          <span>{count}</span>
        )}
      </div>
    </div>
  );
};

export const AssessmentBar: React.FC<AssessmentBarProps> = ({
  phase,
  scannedCount,
  verdict,
  benignProb,
  reviewed,
  nucleiDetected,
  isUpload,
  onToggleReview,
  onOpenShap,
}) => {
  const barTone = phase === 'done' && verdict ? verdict : '';
  const confidence =
    benignProb === null
      ? null
      : verdict === 'benign'
      ? Math.round(benignProb * 100)
      : Math.round((1 - benignProb) * 100);

  return (
    <section className={`assessment-bar ${barTone}`} aria-live="polite">
      <RadialGauge count={scannedCount} phase={phase} verdict={verdict} />

      <div className="assessment-copy">
        {phase === 'idle' && (
          <h3 className="assessment-title">Waiting for a case</h3>
        )}
        {phase === 'scanning' && (
          <h3 className="assessment-title">Reading measurements</h3>
        )}
        {phase === 'done' && verdict && (
          <>
            <h3 className={`assessment-title ${verdict}`}>
              {verdict === 'benign' ? 'Likely benign' : 'Likely malignant'}
            </h3>
            <p className="assessment-subtitle">
              <span>
                {isUpload && nucleiDetected !== undefined
                  ? `Assessment from 30 measurements · ${nucleiDetected} nuclei detected`
                  : 'Assessment from 30 measurements'}
              </span>
              {confidence !== null && (
                <span className="prob-chip">{confidence}% model confidence</span>
              )}
            </p>
          </>
        )}
      </div>

      {phase === 'done' && verdict && (
        <div className="assessment-actions">
          <button
            type="button"
            className="shap-trigger-btn"
            onClick={onOpenShap}
          >
            <BarChart3 size={16} strokeWidth={2.3} />
            Why? (SHAP)
          </button>

          <button
            type="button"
            className={`review-btn${reviewed ? ' reviewed' : ''}`}
            onClick={onToggleReview}
          >
            {reviewed ? (
              <>
                <span className="review-check-dot">
                  <Check size={13} strokeWidth={3.2} />
                </span>
                With the doctor
              </>
            ) : (
              'Send for review'
            )}
          </button>
        </div>
      )}
    </section>
  );
};
