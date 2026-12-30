import React from 'react';
import { X } from 'lucide-react';
import { MODEL } from '../lib/model';

interface InfoModalProps {
  open: boolean;
  onClose: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ open, onClose }) => {
  if (!open) return null;
  const [[tn, fp], [fn, tp]] = MODEL.confusionMatrix;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="About CellSense">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">CellSense Research Prototype</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p>
            Runs <strong>100% locally in your browser</strong> with zero backend server.
            Predictions use a <strong>{MODEL.name}</strong> classifier trained offline on the{' '}
            <strong>{MODEL.dataset}</strong> dataset ({MODEL.trainSamples} train / {MODEL.testSamples} test samples).
          </p>

          <div className="metrics-grid">
            <div className="metric-tile">
              <div className="metric-val">{(MODEL.accuracy * 100).toFixed(1)}%</div>
              <div className="metric-lbl">Test accuracy</div>
            </div>
            <div className="metric-tile">
              <div className="metric-val">{MODEL.rocAuc.toFixed(3)}</div>
              <div className="metric-lbl">ROC-AUC</div>
            </div>
            <div className="metric-tile">
              <div className="metric-val">
                {tn + tp}/{tn + tp + fn + fp}
              </div>
              <div className="metric-lbl">Correct cases</div>
            </div>
          </div>

          <p>
            <strong>Uploaded nuclei images (PNG, JPEG, WebP, BMP):</strong> segmented in-browser via
            hematoxylin/intensity enhancement, Otsu thresholding, hole filling, distance-peak splitting,
            Moore-Neighbor contour tracing, and convex-hull geometry to extract all 30 WDBC-compatible
            measurements directly from your image.
          </p>

          <div className="modal-note">
            <strong>Disclaimer &amp; calibration note:</strong> For research and demonstration only — not a medical
            diagnostic device. Because arbitrary microscopy photos vary in magnification, resolution, and staining,
            uploaded images use automatic scale normalization by default. You can fine-tune polarity, threshold, and
            scale calibration inside the image viewer.
          </div>
        </div>
      </div>
    </div>
  );
};
