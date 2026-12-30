import React, { useRef } from 'react';
import { Check, AlertCircle, Upload } from 'lucide-react';
import { Diagnosis, SampleCase } from '../types';
import { LogoMark } from './LogoMark';

interface SidebarProps {
  cases: SampleCase[];
  uploadedCases: SampleCase[];
  activeCaseId: string | null;
  completedResults: Record<string, Diagnosis>;
  onSelectCase: (c: SampleCase) => void;
  onUploadFile: (file: File) => void;
}

/** Mini stylized cell cluster thumbnail matching the video sidebar icons */
const MiniClusterIcon: React.FC<{ seed: number }> = ({ seed }) => {
  const s = (seed * 37) % 10;
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
      <rect width="34" height="34" rx="10" fill="#F5CFE1" />
      <circle cx={9 + (s % 3)} cy={10 + (s % 2)} r={5.2} fill="#7B3E9D" />
      <circle cx={23 - (s % 2)} cy={11 + (s % 3)} r={4.4} fill="#6E3591" />
      <circle cx={12 + (s % 2)} cy={24 - (s % 2)} r={5.0} fill="#713A94" />
      <circle cx={24 - (s % 3)} cy={24 - (s % 3)} r={4.0} fill="#8847AA" />
      <circle cx={17} cy={17} r={2.2} fill="#5C2B7C" opacity={0.65} />
    </svg>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  cases,
  uploadedCases,
  activeCaseId,
  completedResults,
  onSelectCase,
  onUploadFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  const renderCaseRow = (c: SampleCase) => {
    const isActive = c.id === activeCaseId;
    const verdict = completedResults[c.id];
    return (
      <button
        key={c.id}
        type="button"
        className={`case-item${isActive ? ' active' : ''}`}
        onClick={() => onSelectCase(c)}
        title={c.label}
      >
        <span className="case-thumb">
          {c.imageUrl ? (
            <img src={c.imageUrl} alt={c.label} />
          ) : (
            <MiniClusterIcon seed={c.number} />
          )}
        </span>
        <span className="case-label">{c.label}</span>
        {verdict && (
          <span
            className={`case-badge ${verdict}`}
            aria-label={verdict === 'benign' ? 'Likely benign' : 'Likely malignant'}
          >
            {verdict === 'benign' ? (
              <Check size={13} strokeWidth={3} />
            ) : (
              <AlertCircle size={14} strokeWidth={2.6} />
            )}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="sidebar" aria-label="Cases">
      <div className="sidebar-brand">
        <LogoMark variant="light" size={44} />
        <span className="sidebar-brand-text">CellSense</span>
      </div>

      <div className="sidebar-heading">
        <h2 className="sidebar-title">Cases</h2>
        <p className="sidebar-subtitle">{cases.length} test samples</p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      <button
        type="button"
        className="upload-btn"
        onClick={() => fileInputRef.current?.click()}
      >
        <Upload size={14} strokeWidth={2.4} />
        Upload nuclei image
      </button>

      <div className="sidebar-list">
        {uploadedCases.length > 0 && (
          <>
            <div className="sidebar-section-label">Uploaded images</div>
            {uploadedCases.map(renderCaseRow)}
            <div className="sidebar-section-label">WDBC test set</div>
          </>
        )}
        {cases.map(renderCaseRow)}
      </div>
    </aside>
  );
};
