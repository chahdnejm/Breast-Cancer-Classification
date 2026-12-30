import { MODEL } from './model';
import { SampleCase } from '../types';

export type ShapGroup = 'Shape' | 'Size' | 'Texture';

export interface ShapFeatureDef {
  index: number;
  label: string;
  stat: 'mean' | 'error' | 'worst';
  group: ShapGroup;
}

/**
 * Exact top representative features from the trained Logistic Regression model,
 * grouped into Shape / Size / Texture matching the CellSense SHAP view.
 */
export const SHAP_BEESWARM_FEATURES: ShapFeatureDef[] = [
  { index: 27, label: 'Concave points', stat: 'worst', group: 'Shape' },
  { index: 28, label: 'Symmetry', stat: 'worst', group: 'Shape' },
  { index: 20, label: 'Radius', stat: 'worst', group: 'Size' },
  { index: 23, label: 'Area', stat: 'worst', group: 'Size' },
  { index: 21, label: 'Texture', stat: 'worst', group: 'Texture' },
];

export interface BeeswarmDot {
  caseId: string;
  caseLabel: string;
  value: number;
  /** 0..1 normalized feature value for blue -> purple -> magenta color ramp */
  normValue: number;
  /** Log-odds contribution toward MALIGNANT (+ right = malignant, - left = benign) */
  shapValue: number;
  /** Vertical pixel offset for beeswarm stacking (-1..+1 relative to row jitter amplitude) */
  jitterY: number;
}

export interface ShapRowData {
  def: ShapFeatureDef;
  dots: BeeswarmDot[];
  activeShap: number;
  activeValue: number;
  activeNormValue: number;
}

/**
 * Compute exact SHAP value in log-odds toward MALIGNANT for a single feature.
 * Because sklearn's LogisticRegression predicts P(benign), we negate coef_i so:
 *   negative => pushes toward BENIGN (left)
 *   positive => pushes toward MALIGNANT (right)
 */
export function computeFeatureShapMalignant(features: number[], index: number): number {
  const val = Number.isFinite(features[index]) ? features[index] : MODEL.scalerMean[index];
  const z = (val - MODEL.scalerMean[index]) / (MODEL.scalerScale[index] || 1);
  return -z * MODEL.coef[index];
}

/** Compute all 30 exact SHAP values (toward malignant) for a case */
export function computeAllShapMalignant(features: number[]): Array<{
  index: number;
  name: string;
  label: string;
  stat: string;
  value: number;
  shap: number;
  normValue: number;
}> {
  const baseLabels = [
    'Radius',
    'Texture',
    'Perimeter',
    'Area',
    'Smoothness',
    'Compactness',
    'Concavity',
    'Concave points',
    'Symmetry',
    'Fractal dim.',
  ];
  const statLabels = ['mean', 'error', 'worst'];

  return Array.from({ length: 30 }, (_, index) => {
    const val = Number.isFinite(features[index]) ? features[index] : MODEL.scalerMean[index];
    const min = MODEL.featureMinP1[index];
    const max = MODEL.featureMaxP99[index];
    const normValue = Math.max(0, Math.min(1, (val - min) / Math.max(1e-9, max - min)));
    return {
      index,
      name: MODEL.featureNames[index],
      label: baseLabels[index % 10],
      stat: statLabels[Math.floor(index / 10)],
      value: val,
      shap: computeFeatureShapMalignant(features, index),
      normValue,
    };
  });
}

/** Interpolate SHAP color ramp: cyan-blue (low) -> violet (mid) -> magenta-pink (high) */
export function shapColor(t: number): string {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.5) {
    const u = c * 2;
    const r = Math.round(0 + (123 - 0) * u);
    const g = Math.round(158 + (56 - 158) * u);
    const b = Math.round(255 + (232 - 255) * u);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const u = (c - 0.5) * 2;
  const r = Math.round(123 + (242 - 123) * u);
  const g = Math.round(56 + (28 - 56) * u);
  const b = Math.round(232 + (104 - 232) * u);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Simple deterministic beeswarm vertical packing so dots cluster organically around y=0 */
function packBeeswarm(points: Array<Omit<BeeswarmDot, 'jitterY'>>, maxAbsX: number): BeeswarmDot[] {
  const binCount = 34;
  const bins = new Array<number>(binCount).fill(0);
  const sorted = points.slice().sort((a, b) => Math.abs(a.shapValue) - Math.abs(b.shapValue));

  const packed = sorted.map((pt) => {
    const normX = Math.max(-1, Math.min(1, pt.shapValue / Math.max(1e-6, maxAbsX)));
    const binIdx = Math.max(0, Math.min(binCount - 1, Math.floor(((normX + 1) / 2) * binCount)));
    const stack = bins[binIdx];
    bins[binIdx] = stack + 1;
    // Alternate above and below baseline for classic beeswarm silhouette
    const sign = stack % 2 === 0 ? 1 : -1;
    const tier = Math.ceil(stack / 2);
    const jitterY = stack === 0 ? 0 : sign * Math.min(1, tier * 0.23);
    return { ...pt, jitterY };
  });

  return packed;
}

/** Build full beeswarm data across the 86 WDBC cohort + the currently selected case */
export function buildBeeswarmData(
  cohortCases: SampleCase[],
  activeCase: SampleCase
): { rows: ShapRowData[]; maxAbsShap: number } {
  let maxAbsShap = 2.5;

  const rawRows = SHAP_BEESWARM_FEATURES.map((def) => {
    const min = MODEL.featureMinP1[def.index];
    const max = MODEL.featureMaxP99[def.index];
    const span = Math.max(1e-9, max - min);

    const dotsRaw = cohortCases.map((c) => {
      const value = c.features[def.index];
      const normValue = Math.max(0, Math.min(1, (value - min) / span));
      const shapValue = computeFeatureShapMalignant(c.features, def.index);
      if (Math.abs(shapValue) > maxAbsShap) maxAbsShap = Math.abs(shapValue);
      return {
        caseId: c.id,
        caseLabel: c.label,
        value,
        normValue,
        shapValue,
      };
    });

    const activeValue = activeCase.features[def.index];
    const activeNormValue = Math.max(0, Math.min(1, (activeValue - min) / span));
    const activeShap = computeFeatureShapMalignant(activeCase.features, def.index);
    if (Math.abs(activeShap) > maxAbsShap) maxAbsShap = Math.abs(activeShap);

    return { def, dotsRaw, activeShap, activeValue, activeNormValue };
  });

  // Slightly pad axis domain so edge dots have breathing room
  const paddedMax = Math.min(6.5, maxAbsShap * 1.08);

  const rows: ShapRowData[] = rawRows.map((r) => ({
    def: r.def,
    dots: packBeeswarm(r.dotsRaw, paddedMax),
    activeShap: r.activeShap,
    activeValue: r.activeValue,
    activeNormValue: r.activeNormValue,
  }));

  return { rows, maxAbsShap: paddedMax };
}
