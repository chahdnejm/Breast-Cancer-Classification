import modelJson from '../data/model.json';
import casesJson from '../data/cases.json';
import { Diagnosis, FeatureCategory, FeatureRowDef, ModelData, SampleCase } from '../types';

export const MODEL: ModelData = modelJson as ModelData;

/**
 * Exact 10 rows displayed in the CellSense UI, grouped into Size, Surface, Shape.
 * baseIndex maps directly to sklearn WDBC ordering:
 *   0 radius, 1 texture, 2 perimeter, 3 area, 4 smoothness,
 *   5 compactness, 6 concavity, 7 concave points, 8 symmetry, 9 fractal dimension
 */
export const FEATURE_ROWS: FeatureRowDef[] = [
  { id: 'radius', label: 'Radius', category: 'size', baseIndex: 0, decimalsMean: 1, decimalsSe: 3, decimalsWorst: 1 },
  { id: 'perimeter', label: 'Perimeter', category: 'size', baseIndex: 2, decimalsMean: 1, decimalsSe: 2, decimalsWorst: 1 },
  { id: 'area', label: 'Area', category: 'size', baseIndex: 3, decimalsMean: 0, decimalsSe: 1, decimalsWorst: 0 },
  { id: 'texture', label: 'Texture', category: 'surface', baseIndex: 1, decimalsMean: 1, decimalsSe: 3, decimalsWorst: 1 },
  { id: 'smoothness', label: 'Smoothness', category: 'surface', baseIndex: 4, decimalsMean: 3, decimalsSe: 4, decimalsWorst: 3 },
  { id: 'compactness', label: 'Compactness', category: 'shape', baseIndex: 5, decimalsMean: 3, decimalsSe: 4, decimalsWorst: 3 },
  { id: 'concavity', label: 'Concavity', category: 'shape', baseIndex: 6, decimalsMean: 3, decimalsSe: 3, decimalsWorst: 3 },
  { id: 'concave-points', label: 'Concave points', category: 'shape', baseIndex: 7, decimalsMean: 3, decimalsSe: 4, decimalsWorst: 3 },
  { id: 'symmetry', label: 'Symmetry', category: 'shape', baseIndex: 8, decimalsMean: 3, decimalsSe: 3, decimalsWorst: 3 },
  { id: 'fractal-dimension', label: 'Fractal dimension', category: 'shape', baseIndex: 9, decimalsMean: 3, decimalsSe: 4, decimalsWorst: 3 },
];

export const CATEGORY_META: Record<FeatureCategory, { label: string; color: string; softBg: string; track: string; rowSpan: number }> = {
  size: { label: 'Size', color: '#E89B22', softBg: '#FEF5E6', track: '#FAE2B8', rowSpan: 3 },
  surface: { label: 'Surface', color: '#1F9B94', softBg: '#E6F5F4', track: '#BFE4E1', rowSpan: 2 },
  shape: { label: 'Shape', color: '#D63E76', softBg: '#FBEBF1', track: '#F4C4D6', rowSpan: 5 },
};

/** Exact browser inference using exported StandardScaler + Logistic Regression weights */
export function predictFromFeatures(features: number[]): { predicted: Diagnosis; benignProb: number } {
  let z = MODEL.intercept;
  for (let i = 0; i < 30; i++) {
    const val = Number.isFinite(features[i]) ? features[i] : MODEL.scalerMean[i];
    const scaled = (val - MODEL.scalerMean[i]) / (MODEL.scalerScale[i] || 1);
    z += scaled * MODEL.coef[i];
  }
  const clampedZ = Math.max(-50, Math.min(50, z));
  const benignProb = 1 / (1 + Math.exp(-clampedZ));
  return {
    predicted: benignProb >= 0.5 ? 'benign' : 'malignant',
    benignProb,
  };
}

/** Normalized bar width (0..1) comparing a feature value against the dataset average & P1-P99 range */
export function getNormalizedBarRatio(value: number, featureIndex: number): number {
  const min = MODEL.featureMinP1[featureIndex];
  const max = MODEL.featureMaxP99[featureIndex];
  const avg = MODEL.featureAvg[featureIndex];
  if (!Number.isFinite(value) || max <= min) return 0.5;
  // Smooth mapping anchored so dataset average sits near ~0.5
  if (value <= avg) {
    const span = Math.max(1e-9, avg - min);
    return Math.max(0.08, Math.min(0.5, 0.08 + 0.42 * ((value - min) / span)));
  }
  const span = Math.max(1e-9, max - avg);
  return Math.max(0.5, Math.min(1, 0.5 + 0.5 * ((value - avg) / span)));
}

/** Format numbers cleanly like the video (e.g. 12.7, 490, 0.077, 0.0068) */
export function formatFeatureValue(value: number, colIndex: 0 | 1 | 2, row: FeatureRowDef): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (row.id === 'area') {
    if (abs >= 100) return value.toFixed(0);
    return value.toFixed(1);
  }
  if (row.id === 'perimeter' || row.id === 'radius' || row.id === 'texture') {
    if (abs >= 100) return value.toFixed(0);
    if (abs >= 10) return value.toFixed(1);
    if (abs >= 1) return value.toFixed(2);
    return value.toFixed(3);
  }
  const dec = colIndex === 0 ? row.decimalsMean : colIndex === 1 ? row.decimalsSe : row.decimalsWorst;
  return value.toFixed(dec);
}

/** All 86 preloaded WDBC test samples */
export function loadWdbcCases(): SampleCase[] {
  const raw = casesJson as Array<{
    id: string;
    number: number;
    label: string;
    features: number[];
    groundTruth: Diagnosis;
    predicted: Diagnosis;
    benignProb: number;
  }>;
  return raw.map((c) => ({
    ...c,
    source: 'wdbc' as const,
  }));
}

/**
 * Pick a default shortlist of featured cases for the top of the sidebar (so Sample 3, 9, 12, 18, 72, 77
 * look balanced, while still making all 86 scrollable right below!).
 */
export function orderDisplayCases(cases: SampleCase[]): SampleCase[] {
  return cases;
}
