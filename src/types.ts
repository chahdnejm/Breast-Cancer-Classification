export type Diagnosis = 'benign' | 'malignant';

export type FeatureCategory = 'size' | 'surface' | 'shape';

export interface FeatureRowDef {
  id: string;
  label: string;
  category: FeatureCategory;
  /** Index in sklearn WDBC 0..9 block (mean = idx, se = idx+10, worst = idx+20) */
  baseIndex: number;
  decimalsMean: number;
  decimalsSe: number;
  decimalsWorst: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface DetectedNucleus {
  id: number;
  contour: Point2D[];
  hull: Point2D[];
  centroid: Point2D;
  radiusPx: number;
  perimeterPx: number;
  areaPx: number;
  texture: number;
  smoothness: number;
  compactness: number;
  concavity: number;
  concavePoints: number;
  symmetry: number;
  fractalDimension: number;
  ringColor: 'amber' | 'teal' | 'pink';
}

export interface ImageAnalysisOptions {
  /** auto detects light vs dark background; user can override */
  polarity: 'auto' | 'dark-on-light' | 'light-on-dark';
  /** Manual threshold offset (-40 to +40) relative to Otsu threshold */
  thresholdOffset: number;
  /** Multiplier converting pixel lengths into WDBC scale units (default auto-calibrated) */
  scaleFactor: number;
  /** If true, auto-calibrates scaleFactor so median nucleus radius sits near WDBC scale when user hasn't locked it */
  autoScale: boolean;
}

export interface ImageAnalysisResult {
  width: number;
  height: number;
  detectedPolarity: 'dark-on-light' | 'light-on-dark';
  thresholdUsed: number;
  scaleFactorUsed: number;
  autoCalibrated: boolean;
  nuclei: DetectedNucleus[];
  features: number[]; // length 30, WDBC order
  warnings: string[];
}

export interface SampleCase {
  id: string;
  number: number;
  label: string;
  source: 'wdbc' | 'upload';
  /** 30 numeric measurements in sklearn WDBC order */
  features: number[];
  groundTruth?: Diagnosis;
  predicted: Diagnosis;
  benignProb: number;
  /** Only for uploaded real microscopy images */
  imageUrl?: string;
  analysis?: ImageAnalysisResult;
  /** Keeps last options used so user can fine-tune calibration/threshold */
  analysisOptions?: ImageAnalysisOptions;
}

export interface ModelData {
  name: string;
  dataset: string;
  totalSamples: number;
  trainSamples: number;
  testSamples: number;
  featureNames: string[];
  displayOrder: number[];
  accuracy: number;
  rocAuc: number;
  confusionMatrix: number[][];
  scalerMean: number[];
  scalerScale: number[];
  coef: number[];
  intercept: number;
  featureMinP1: number[];
  featureMaxP99: number[];
  featureAvg: number[];
  featureStd: number[];
}

export type ScanPhase = 'idle' | 'scanning' | 'done';
