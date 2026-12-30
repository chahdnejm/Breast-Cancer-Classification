import React, { useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Upload, AlertTriangle } from 'lucide-react';
import { generateProceduralCells } from '../lib/sampleArtwork';
import { DEFAULT_ANALYSIS_OPTIONS } from '../lib/nucleiAnalyzer';
import { ImageAnalysisOptions, Point2D, SampleCase, ScanPhase } from '../types';
import { LogoMark } from './LogoMark';

interface SampleViewerProps {
  activeCase: SampleCase | null;
  phase: ScanPhase;
  /** 0..1 progress of horizontal scanning beam */
  scanProgress: number;
  onUploadFile: (file: File) => void;
  onReanalyze: (sample: SampleCase, options: ImageAnalysisOptions) => void;
}

const RING_HEX = {
  amber: '#E89B22',
  teal: '#1F9B94',
  pink: '#D63E76',
};

function pointsToSvgPath(pts: Point2D[]): string {
  if (pts.length === 0) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  return d + ' Z';
}

export const SampleViewer: React.FC<SampleViewerProps> = ({
  activeCase,
  phase,
  scanProgress,
  onUploadFile,
  onReanalyze,
}) => {
  const [dragOver, setDragOver] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const proceduralCells = useMemo(() => {
    if (!activeCase || activeCase.source !== 'wdbc') return [];
    return generateProceduralCells(activeCase.number, activeCase.features, 480, 420);
  }, [activeCase]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onUploadFile(file);
    }
  };

  const opts: ImageAnalysisOptions = activeCase?.analysisOptions ?? DEFAULT_ANALYSIS_OPTIONS;

  const updateOpt = (patch: Partial<ImageAnalysisOptions>) => {
    if (!activeCase || activeCase.source !== 'upload') return;
    onReanalyze(activeCase, { ...opts, ...patch });
  };

  const isUpload = activeCase?.source === 'upload' && !!activeCase.imageUrl;

  return (
    <section
      className={`card viewer-card${dragOver ? ' drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      aria-label="Sample microscopy viewer"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onUploadFile(file);
            e.target.value = '';
          }
        }}
      />

      {dragOver && (
        <div className="drop-overlay">
          <Upload size={28} />
          <span>Drop nuclei image to analyze</span>
        </div>
      )}

      {!activeCase ? (
        <div className="viewer-inner empty">
          <LogoMark variant="empty" size={118} />
          <p className="empty-label">Select a case</p>
          <button
            type="button"
            className="empty-hint-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={13} />
            or drop / upload a nuclei photo
          </button>
        </div>
      ) : isUpload && activeCase.analysis ? (
        <div className="viewer-inner photo-mode">
          <div className="viewer-photo-stage">
            <div className="viewer-photo-frame">
              <img
                src={activeCase.imageUrl}
                alt={activeCase.label}
                className="viewer-photo-img"
              />
              <svg
                className="viewer-photo-overlay"
                viewBox={`0 0 ${activeCase.analysis.width} ${activeCase.analysis.height}`}
                preserveAspectRatio="xMidYMid meet"
              >
                {activeCase.analysis.nuclei.map((n) => {
                  const yNorm = n.centroid.y / activeCase.analysis!.height;
                  const visible = phase === 'done' || yNorm <= scanProgress;
                  if (!visible) return null;
                  const color = RING_HEX[n.ringColor];
                  return (
                    <g key={n.id}>
                      <path
                        d={pointsToSvgPath(n.contour)}
                        fill={color}
                        fillOpacity={0.12}
                        stroke={color}
                        strokeWidth={Math.max(1.8, activeCase.analysis!.width / 210)}
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {phase === 'scanning' && (
            <div
              className="scan-beam"
              style={{ top: `${Math.min(100, scanProgress * 100)}%` }}
            />
          )}

          <button
            type="button"
            className="adjust-toggle"
            onClick={() => setShowAdjust((v) => !v)}
          >
            <SlidersHorizontal size={12} />
            Tune detection
          </button>

          {showAdjust && (
            <div className="adjust-popover">
              <div className="adjust-field">
                <label>
                  <span>Background polarity</span>
                  <span style={{ color: '#6b7f84', fontWeight: 500 }}>
                    ({activeCase.analysis.detectedPolarity === 'dark-on-light' ? 'light' : 'dark'})
                  </span>
                </label>
                <select
                  value={opts.polarity}
                  onChange={(e) =>
                    updateOpt({ polarity: e.target.value as ImageAnalysisOptions['polarity'] })
                  }
                >
                  <option value="auto">Auto detect</option>
                  <option value="dark-on-light">Dark nuclei on light bg</option>
                  <option value="light-on-dark">Bright nuclei on dark bg</option>
                </select>
              </div>

              <div className="adjust-field">
                <label>
                  <span>Threshold offset</span>
                  <span>{opts.thresholdOffset >= 0 ? `+${opts.thresholdOffset}` : opts.thresholdOffset}</span>
                </label>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={2}
                  value={opts.thresholdOffset}
                  onChange={(e) => updateOpt({ thresholdOffset: Number(e.target.value) })}
                />
              </div>

              <label className="adjust-checkbox">
                <input
                  type="checkbox"
                  checked={opts.autoScale}
                  onChange={(e) =>
                    updateOpt({
                      autoScale: e.target.checked,
                      scaleFactor: e.target.checked ? 1 : activeCase.analysis!.scaleFactorUsed,
                    })
                  }
                />
                Auto-calibrate scale to WDBC
              </label>

              {!opts.autoScale && (
                <div className="adjust-field">
                  <label>
                    <span>Scale factor (WDBC / px)</span>
                    <span>×{opts.scaleFactor.toFixed(2)}</span>
                  </label>
                  <input
                    type="range"
                    min={0.2}
                    max={3.0}
                    step={0.05}
                    value={opts.scaleFactor}
                    onChange={(e) => updateOpt({ scaleFactor: Number(e.target.value) })}
                  />
                </div>
              )}
            </div>
          )}

          {activeCase.analysis.warnings.length > 0 && phase === 'done' && (
            <div className="viewer-warning-chip">
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1, color: '#F5BA54' }} />
              <span>{activeCase.analysis.warnings[0]}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="viewer-inner">
          <svg
            className="viewer-svg"
            viewBox="0 0 480 420"
            preserveAspectRatio="xMidYMid slice"
          >
            <rect width="480" height="420" fill="#FDEAF2" />
            {proceduralCells.map((cell, idx) => {
              const yNorm = cell.cy / 420;
              const ringVisible = phase === 'done' || (phase === 'scanning' && yNorm <= scanProgress);
              return (
                <g key={idx}>
                  {/* Soft pale pink cytoplasm halo */}
                  <path d={cell.haloPath} fill="#F9CFE1" opacity={0.8} />
                  {/* Colored feature contour ring revealed during scan */}
                  {ringVisible && (
                    <path
                      d={cell.haloPath}
                      fill="none"
                      stroke={cell.ringColor}
                      strokeWidth={cell.ringStrokeWidth}
                      strokeOpacity={0.92}
                    />
                  )}
                  {/* Purple stained nucleus */}
                  <path d={cell.path} fill="#7B43A0" stroke="#5E2E80" strokeWidth={1.6} />
                  {/* Chromatin / nucleoli dots */}
                  {cell.dots.map((d, dIdx) => (
                    <circle key={dIdx} cx={d.cx} cy={d.cy} r={d.r} fill="#4D216B" opacity={0.78} />
                  ))}
                </g>
              );
            })}
          </svg>

          {phase === 'scanning' && (
            <div
              className="scan-beam"
              style={{ top: `${Math.min(100, scanProgress * 100)}%` }}
            />
          )}
        </div>
      )}
    </section>
  );
};
