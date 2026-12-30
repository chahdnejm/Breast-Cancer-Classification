import React, { useEffect, useMemo, useState } from 'react';
import { X, ArrowLeft, ArrowRight } from 'lucide-react';
import {
  buildBeeswarmData,
  computeAllShapMalignant,
  shapColor,
  ShapGroup,
} from '../lib/shap';
import { SampleCase } from '../types';

interface ShapModalProps {
  open: boolean;
  onClose: () => void;
  cohortCases: SampleCase[];
  activeCase: SampleCase;
}

const GROUP_BRACKETS: Array<{ label: ShapGroup; startIdx: number; endIdx: number }> = [
  { label: 'Shape', startIdx: 0, endIdx: 1 },
  { label: 'Size', startIdx: 2, endIdx: 3 },
  { label: 'Texture', startIdx: 4, endIdx: 4 },
];

export const ShapModal: React.FC<ShapModalProps> = ({
  open,
  onClose,
  cohortCases,
  activeCase,
}) => {
  const [tab, setTab] = useState<'beeswarm' | 'case'>('beeswarm');
  const [hovered, setHovered] = useState<{
    x: number;
    y: number;
    title: string;
    detail: string;
    shap: number;
  } | null>(null);
  const [animReady, setAnimReady] = useState(false);

  useEffect(() => {
    if (!open) {
      setAnimReady(false);
      setHovered(null);
      return;
    }
    const id = requestAnimationFrame(() => setAnimReady(true));
    return () => cancelAnimationFrame(id);
  }, [open, activeCase.id, tab]);

  const { rows, maxAbsShap } = useMemo(
    () => buildBeeswarmData(cohortCases, activeCase),
    [cohortCases, activeCase]
  );

  const topDrivers = useMemo(() => {
    return computeAllShapMalignant(activeCase.features)
      .sort((a, b) => Math.abs(b.shap) - Math.abs(a.shap))
      .slice(0, 8);
  }, [activeCase.features]);

  const maxDriverAbs = useMemo(() => {
    return Math.max(1.2, ...topDrivers.map((d) => Math.abs(d.shap)));
  }, [topDrivers]);

  if (!open) return null;

  // SVG coordinate layout matching frame_07.png
  const svgW = 860;
  const svgH = 385;
  const plotLeft = 228;
  const plotRight = 760;
  const plotMid = (plotLeft + plotRight) / 2;
  const halfSpan = (plotRight - plotLeft) / 2;
  const rowStartY = 58;
  const rowStep = 66;
  const rowJitterAmp = 19;

  const mapX = (shapVal: number) => {
    const clamped = Math.max(-maxAbsShap, Math.min(maxAbsShap, shapVal));
    return plotMid + (clamped / maxAbsShap) * halfSpan;
  };

  const formatNum = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(3));
  const verdictLabel = activeCase.predicted === 'benign' ? 'Likely benign' : 'Likely malignant';
  const verdictColor = activeCase.predicted === 'benign' ? '#36C9BF' : '#F2487E';

  return (
    <div
      className="shap-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="SHAP prediction explanation"
    >
      <div className="shap-card" onClick={(e) => e.stopPropagation()}>
        <div className="shap-header">
          <div>
            <div className="shap-eyebrow">
              <span>{activeCase.label}</span>
              <span className="shap-dot-sep">·</span>
              <span style={{ color: verdictColor, fontWeight: 700 }}>{verdictLabel}</span>
            </div>
            <h2 className="shap-title">What drove this assessment</h2>
          </div>

          <div className="shap-header-actions">
            <div className="shap-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'beeswarm'}
                className={`shap-tab${tab === 'beeswarm' ? ' active' : ''}`}
                onClick={() => setTab('beeswarm')}
              >
                SHAP summary
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'case'}
                className={`shap-tab${tab === 'case' ? ' active' : ''}`}
                onClick={() => setTab('case')}
              >
                This case
              </button>
            </div>

            <button
              type="button"
              className="shap-close"
              onClick={onClose}
              aria-label="Close SHAP explanation"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {tab === 'beeswarm' ? (
          <div className="shap-plot-wrap" onMouseLeave={() => setHovered(null)}>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="shap-svg"
              aria-label="SHAP beeswarm summary plot"
            >
              <defs>
                <linearGradient id="shapLegendGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#009EFF" />
                  <stop offset="48%" stopColor="#7B38E8" />
                  <stop offset="100%" stopColor="#F21C68" />
                </linearGradient>
                <filter id="activeGlow" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Center zero line */}
              <line
                x1={plotMid}
                y1={rowStartY - 28}
                x2={plotMid}
                y2={rowStartY + (rows.length - 1) * rowStep + 26}
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.4"
              />

              {/* Horizontal row guide lines + labels + cohort dots */}
              {rows.map((row, rIdx) => {
                const cy = rowStartY + rIdx * rowStep;
                const activeX = mapX(row.activeShap);
                const delayBase = rIdx * 70;

                return (
                  <g key={row.def.index}>
                    {/* Subtle dotted guide */}
                    <line
                      x1={plotLeft}
                      y1={cy}
                      x2={plotRight}
                      y2={cy}
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="2 5"
                    />

                    {/* Feature name (left) */}
                    <text
                      x={plotLeft - 28}
                      y={cy - 2}
                      textAnchor="end"
                      fill="#EDF4F6"
                      fontSize="18"
                      fontWeight="600"
                    >
                      {row.def.label}
                    </text>
                    <text
                      x={plotLeft - 28}
                      y={cy + 16}
                      textAnchor="end"
                      fill="rgba(210,224,228,0.5)"
                      fontSize="13"
                      fontWeight="500"
                    >
                      {row.def.stat}
                    </text>

                    {/* 86 cohort dots */}
                    {row.dots.map((dot, dIdx) => {
                      const cx = mapX(dot.shapValue);
                      const dotCy = cy + dot.jitterY * rowJitterAmp;
                      const isCurrent = dot.caseId === activeCase.id;
                      const color = shapColor(dot.normValue);
                      return (
                        <circle
                          key={`${dot.caseId}-${rIdx}`}
                          cx={cx}
                          cy={dotCy}
                          r={isCurrent ? 0 : 4.2}
                          fill={color}
                          opacity={animReady ? 0.72 : 0}
                          style={{
                            transition: `opacity 0.38s ease ${delayBase + (dIdx % 12) * 18}ms`,
                            cursor: 'pointer',
                          }}
                          onMouseEnter={() =>
                            setHovered({
                              x: (cx / svgW) * 100,
                              y: (dotCy / svgH) * 100,
                              title: `${dot.caseLabel} · ${row.def.label} (${row.def.stat})`,
                              detail: `Value: ${formatNum(dot.value)}`,
                              shap: dot.shapValue,
                            })
                          }
                        />
                      );
                    })}

                    {/* Highlighted marker for the active case */}
                    <g
                      filter="url(#activeGlow)"
                      style={{
                        opacity: animReady ? 1 : 0,
                        transition: `opacity 0.45s ease ${delayBase + 160}ms`,
                        cursor: 'pointer',
                      }}
                      onMouseEnter={() =>
                        setHovered({
                          x: (activeX / svgW) * 100,
                          y: (cy / svgH) * 100,
                          title: `${activeCase.label} (selected) · ${row.def.label}`,
                          detail: `Value: ${formatNum(row.activeValue)}`,
                          shap: row.activeShap,
                        })
                      }
                    >
                      <circle
                        cx={activeX}
                        cy={cy}
                        r={8}
                        fill={shapColor(row.activeNormValue)}
                        stroke="#FFFFFF"
                        strokeWidth={2.5}
                      />
                    </g>
                  </g>
                );
              })}

              {/* Right-side vertical Shape / Size / Texture brackets matching frame_07.png */}
              {GROUP_BRACKETS.map(({ label, startIdx, endIdx }) => {
                const y1 = rowStartY + startIdx * rowStep - 22;
                const y2 = rowStartY + endIdx * rowStep + 22;
                const midY = (y1 + y2) / 2;
                const x = plotRight + 32;
                return (
                  <g key={label}>
                    <line
                      x1={x}
                      y1={y1}
                      x2={x}
                      y2={y2}
                      stroke="#DF3E6F"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <text
                      x={x + 20}
                      y={midY}
                      textAnchor="middle"
                      fill="#E5EDF0"
                      fontSize="14.5"
                      fontWeight="600"
                      transform={`rotate(90 ${x + 20} ${midY})`}
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Axis direction labels */}
              <g transform={`translate(${plotMid}, ${svgH - 22})`}>
                <text
                  x={-16}
                  y={0}
                  textAnchor="end"
                  fill="rgba(225,235,238,0.78)"
                  fontSize="15"
                  fontWeight="500"
                >
                  ← benign
                </text>
                <text
                  x={16}
                  y={0}
                  textAnchor="start"
                  fill="rgba(225,235,238,0.78)"
                  fontSize="15"
                  fontWeight="500"
                >
                  malignant →
                </text>
              </g>

              {/* Color ramp legend */}
              <g transform={`translate(${plotRight - 140}, ${svgH - 28})`}>
                <text
                  x={-10}
                  y={9}
                  textAnchor="end"
                  fill="rgba(215,228,232,0.72)"
                  fontSize="13.5"
                  fontWeight="500"
                >
                  low
                </text>
                <rect x={0} y={-2} width={104} height={11} rx={5.5} fill="url(#shapLegendGrad)" />
                <text
                  x={114}
                  y={9}
                  textAnchor="start"
                  fill="rgba(215,228,232,0.72)"
                  fontSize="13.5"
                  fontWeight="500"
                >
                  high value
                </text>
              </g>
            </svg>

            {hovered && (
              <div
                className="shap-tooltip"
                style={{
                  left: `${Math.min(82, Math.max(18, hovered.x))}%`,
                  top: `${Math.max(10, hovered.y - 12)}%`,
                }}
              >
                <div className="shap-tt-title">{hovered.title}</div>
                <div className="shap-tt-row">
                  <span>{hovered.detail}</span>
                  <span style={{ color: hovered.shap > 0 ? '#FF6B98' : '#4CD5CC', fontWeight: 700 }}>
                    {hovered.shap > 0 ? '+' : ''}
                    {hovered.shap.toFixed(2)} log-odds
                  </span>
                </div>
              </div>
            )}

            <p className="shap-caption">
              Dots show all 86 WDBC test cases. The <strong>glowing white-ringed dot</strong> marks{' '}
              <strong>{activeCase.label}</strong> — exact log-odds SHAP from the model weights.
            </p>
          </div>
        ) : (
          <div className="shap-case-list">
            <div className="shap-case-axis">
              <span>
                <ArrowLeft size={13} /> pushes toward benign
              </span>
              <span>
                pushes toward malignant <ArrowRight size={13} />
              </span>
            </div>

            {topDrivers.map((d, idx) => {
              const pct = Math.min(100, (Math.abs(d.shap) / maxDriverAbs) * 100);
              const isMal = d.shap >= 0;
              return (
                <div key={d.index} className="shap-bar-row">
                  <div className="shap-bar-meta">
                    <span className="shap-bar-name">
                      {d.label} <em>({d.stat})</em>
                    </span>
                    <span className="shap-bar-val">{formatNum(d.value)}</span>
                  </div>

                  <div className="shap-bar-track">
                    <div className="shap-bar-half left">
                      {!isMal && (
                        <div
                          className="shap-bar-fill benign"
                          style={{
                            width: animReady ? `${pct}%` : '0%',
                            transitionDelay: `${idx * 45}ms`,
                          }}
                        />
                      )}
                    </div>
                    <div className="shap-bar-center-line" />
                    <div className="shap-bar-half right">
                      {isMal && (
                        <div
                          className="shap-bar-fill malignant"
                          style={{
                            width: animReady ? `${pct}%` : '0%',
                            transitionDelay: `${idx * 45}ms`,
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <div
                    className="shap-bar-score"
                    style={{ color: isMal ? '#FF6B98' : '#4CD5CC' }}
                  >
                    {isMal ? '+' : ''}
                    {d.shap.toFixed(2)}
                  </div>
                </div>
              );
            })}

            <p className="shap-caption">
              Top 8 individual feature contributions (log-odds) explaining why{' '}
              <strong>{activeCase.label}</strong> was assessed as{' '}
              <strong style={{ color: verdictColor }}>{verdictLabel.toLowerCase()}</strong>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
