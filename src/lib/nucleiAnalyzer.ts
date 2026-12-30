import { DetectedNucleus, ImageAnalysisOptions, ImageAnalysisResult, Point2D } from '../types';

export const DEFAULT_ANALYSIS_OPTIONS: ImageAnalysisOptions = {
  polarity: 'auto',
  thresholdOffset: 0,
  scaleFactor: 1.0,
  autoScale: true,
};

const MAX_WORKING_DIM = 560;

/**
 * Compute Otsu threshold on a 0..255 grayscale/signal Uint8Array.
 */
function computeOtsuThreshold(values: Uint8Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < values.length; i++) hist[values[i]]++;
  const total = values.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i];

  let sumBg = 0;
  let weightBg = 0;
  let bestVar = -1;
  let bestT = 128;

  for (let t = 0; t < 256; t++) {
    weightBg += hist[t];
    if (weightBg === 0) continue;
    const weightFg = total - weightBg;
    if (weightFg === 0) break;

    sumBg += t * hist[t];
    const meanBg = sumBg / weightBg;
    const meanFg = (sumAll - sumBg) / weightFg;
    const diff = meanBg - meanFg;
    const betweenVar = weightBg * weightFg * diff * diff;
    if (betweenVar > bestVar) {
      bestVar = betweenVar;
      bestT = t;
    }
  }
  return bestT;
}

/** Fast separable 3x3 Gaussian blur (1,2,1)/4 */
function blur3x3(src: Uint8Array, w: number, h: number): Uint8Array {
  const tmp = new Uint8Array(w * h);
  const dst = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const l = x > 0 ? src[row + x - 1] : src[row + x];
      const c = src[row + x];
      const r = x < w - 1 ? src[row + x + 1] : src[row + x];
      tmp[row + x] = (l + (c << 1) + r + 2) >> 2;
    }
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const rowU = (y > 0 ? y - 1 : y) * w;
    const rowD = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      dst[row + x] = (tmp[rowU + x] + (tmp[row + x] << 1) + tmp[rowD + x] + 2) >> 2;
    }
  }
  return dst;
}

/** 3x3 binary erosion */
function erode3x3(src: Uint8Array, w: number, h: number): Uint8Array {
  const dst = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (
        src[idx] &&
        src[idx - 1] &&
        src[idx + 1] &&
        src[idx - w] &&
        src[idx + w] &&
        src[idx - w - 1] &&
        src[idx - w + 1] &&
        src[idx + w - 1] &&
        src[idx + w + 1]
      ) {
        dst[idx] = 1;
      }
    }
  }
  return dst;
}

/** 3x3 binary dilation */
function dilate3x3(src: Uint8Array, w: number, h: number): Uint8Array {
  const dst = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (
        src[idx] ||
        src[idx - 1] ||
        src[idx + 1] ||
        src[idx - w] ||
        src[idx + w] ||
        src[idx - w - 1] ||
        src[idx - w + 1] ||
        src[idx + w - 1] ||
        src[idx + w + 1]
      ) {
        dst[idx] = 1;
      }
    }
  }
  return dst;
}

/** Fill enclosed interior holes (e.g., bright nucleoli inside dark nuclei) */
function fillHoles(mask: Uint8Array, w: number, h: number): Uint8Array {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const push = (idx: number) => {
    if (!visited[idx] && mask[idx] === 0) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(idx - 1);
    if (x < w - 1) push(idx + 1);
    if (y > 0) push(idx - w);
    if (y < h - 1) push(idx + w);
  }

  const filled = new Uint8Array(mask);
  for (let i = 0; i < filled.length; i++) {
    if (mask[i] === 0 && !visited[i]) filled[i] = 1;
  }
  return filled;
}

/** Fast 2-pass Chamfer 3-4 distance transform on binary foreground mask */
function distanceTransform(mask: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e6;
  const dist = new Float32Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    dist[i] = mask[i] ? INF : 0;
  }

  // Forward pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x > 0 && dist[idx - 1] + 1 < d) d = dist[idx - 1] + 1;
      if (y > 0) {
        if (dist[idx - w] + 1 < d) d = dist[idx - w] + 1;
        if (x > 0 && dist[idx - w - 1] + 1.4142 < d) d = dist[idx - w - 1] + 1.4142;
        if (x < w - 1 && dist[idx - w + 1] + 1.4142 < d) d = dist[idx - w + 1] + 1.4142;
      }
      dist[idx] = d;
    }
  }

  // Backward pass
  for (let y = h - 1; y >= 0; y--) {
    const row = y * w;
    for (let x = w - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx];
      if (d === 0) continue;
      if (x < w - 1 && dist[idx + 1] + 1 < d) d = dist[idx + 1] + 1;
      if (y < h - 1) {
        if (dist[idx + w] + 1 < d) d = dist[idx + w] + 1;
        if (x > 0 && dist[idx + w - 1] + 1.4142 < d) d = dist[idx + w - 1] + 1.4142;
        if (x < w - 1 && dist[idx + w + 1] + 1.4142 < d) d = dist[idx + w + 1] + 1.4142;
      }
      dist[idx] = d;
    }
  }
  return dist;
}

/** Label connected components using BFS, then split touching components using distance peaks */
function segmentComponents(mask: Uint8Array, w: number, h: number): { labels: Int32Array; count: number } {
  const rawLabels = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  let nextLabel = 1;
  const compPixels: number[][] = [[]]; // 1-indexed

  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || rawLabels[i] !== 0) continue;
    const label = nextLabel++;
    const pixels: number[] = [];
    rawLabels[i] = label;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;

    while (head < tail) {
      const idx = queue[head++];
      pixels.push(idx);
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0 && mask[idx - 1] && !rawLabels[idx - 1]) {
        rawLabels[idx - 1] = label;
        queue[tail++] = idx - 1;
      }
      if (x < w - 1 && mask[idx + 1] && !rawLabels[idx + 1]) {
        rawLabels[idx + 1] = label;
        queue[tail++] = idx + 1;
      }
      if (y > 0 && mask[idx - w] && !rawLabels[idx - w]) {
        rawLabels[idx - w] = label;
        queue[tail++] = idx - w;
      }
      if (y < h - 1 && mask[idx + w] && !rawLabels[idx + w]) {
        rawLabels[idx + w] = label;
        queue[tail++] = idx + w;
      }
    }
    compPixels.push(pixels);
  }

  // Distance-peak splitting for touching blobs
  const dist = distanceTransform(mask, w, h);
  const finalLabels = new Int32Array(w * h);
  let outLabel = 1;

  for (let c = 1; c < compPixels.length; c++) {
    const pixels = compPixels[c];
    if (pixels.length < 36) continue;

    // Bounding box & max distance
    let maxD = 0;
    for (let k = 0; k < pixels.length; k++) {
      const d = dist[pixels[k]];
      if (d > maxD) maxD = d;
    }

    // Only attempt splitting if blob is reasonably big
    const minPeakDist = Math.max(8, Math.min(18, maxD * 0.72));
    const minPeakVal = Math.max(4.5, maxD * 0.42);
    const candidates: Array<{ x: number; y: number; d: number }> = [];

    if (pixels.length > 260 && maxD >= 6) {
      for (let k = 0; k < pixels.length; k++) {
        const idx = pixels[k];
        const d = dist[idx];
        if (d < minPeakVal) continue;
        const x = idx % w;
        const y = (idx - x) / w;
        let isLocalMax = true;
        for (let dy = -3; dy <= 3 && isLocalMax; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          const nRow = ny * w;
          for (let dx = -3; dx <= 3; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            if (dist[nRow + nx] > d + 0.001) {
              isLocalMax = false;
              break;
            }
          }
        }
        if (isLocalMax) candidates.push({ x, y, d });
      }
    }

    // Greedy non-max suppression on peaks
    candidates.sort((a, b) => b.d - a.d);
    const peaks: Array<{ x: number; y: number; d: number }> = [];
    for (const cand of candidates) {
      let ok = true;
      for (const p of peaks) {
        const dx = cand.x - p.x;
        const dy = cand.y - p.y;
        if (Math.hypot(dx, dy) < minPeakDist) {
          ok = false;
          break;
        }
        // Verify there's an actual neck/valley between the two peaks so elongated single nuclei aren't split
        const steps = 10;
        let minAlongLine = Infinity;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const lx = Math.round(p.x + (cand.x - p.x) * t);
          const ly = Math.round(p.y + (cand.y - p.y) * t);
          const ld = dist[ly * w + lx];
          if (ld < minAlongLine) minAlongLine = ld;
        }
        if (minAlongLine > Math.min(p.d, cand.d) * 0.8) {
          ok = false;
          break;
        }
      }
      if (ok) peaks.push(cand);
      if (peaks.length >= 12) break;
    }

    if (peaks.length <= 1) {
      const lbl = outLabel++;
      for (let k = 0; k < pixels.length; k++) finalLabels[pixels[k]] = lbl;
    } else {
      const baseLbl = outLabel;
      outLabel += peaks.length;
      for (let k = 0; k < pixels.length; k++) {
        const idx = pixels[k];
        const x = idx % w;
        const y = (idx - x) / w;
        let best = 0;
        let bestScore = Infinity;
        for (let pIdx = 0; pIdx < peaks.length; pIdx++) {
          const p = peaks[pIdx];
          const dx = x - p.x;
          const dy = y - p.y;
          // Weighted Euclidean so larger nuclei claim slightly wider territory
          const score = (dx * dx + dy * dy) / Math.max(1, p.d * p.d);
          if (score < bestScore) {
            bestScore = score;
            best = pIdx;
          }
        }
        finalLabels[idx] = baseLbl + best;
      }
    }
  }

  return { labels: finalLabels, count: outLabel - 1 };
}

/** Trace outer contour of a single labeled component using Moore-Neighbor tracing */
function traceContour(
  labels: Int32Array,
  targetLabel: number,
  w: number,
  h: number,
  startIdx: number
): Point2D[] {
  const sx = startIdx % w;
  const sy = (startIdx - sx) / w;
  const isFg = (x: number, y: number) =>
    x >= 0 && x < w && y >= 0 && y < h && labels[y * w + x] === targetLabel;

  // 8 clockwise neighbors starting from West
  const dirs = [
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
  ];

  const raw: Point2D[] = [];
  let cx = sx;
  let cy = sy;
  let backDir = 0; // came from West (outside)
  const maxSteps = Math.max(2000, (w + h) * 8);

  for (let step = 0; step < maxSteps; step++) {
    raw.push({ x: cx, y: cy });
    let found = false;
    for (let i = 1; i <= 8; i++) {
      const d = (backDir + i) & 7;
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (isFg(nx, ny)) {
        cx = nx;
        cy = ny;
        backDir = (d + 4) & 7;
        found = true;
        break;
      }
    }
    if (!found) break;
    if (cx === sx && cy === sy && step > 2) break;
  }

  return raw;
}

/** Subsample contour evenly to maxPts for smooth rendering and stable curvature metrics */
function resampleContour(pts: Point2D[], maxPts: number): Point2D[] {
  if (pts.length <= maxPts) return pts;
  const out: Point2D[] = [];
  const step = pts.length / maxPts;
  for (let i = 0; i < maxPts; i++) {
    out.push(pts[Math.floor(i * step)]);
  }
  return out;
}

/** Andrew's monotone chain 2D convex hull (CCW) */
function convexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points.slice();
  const pts = points.slice().sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Distance from point p to line segment ab */
function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function closedPerimeter(pts: Point2D[], stride = 1): number {
  const n = pts.length;
  if (n < 3) return 0;
  let perim = 0;
  let i = 0;
  while (i < n) {
    const j = (i + stride) % n;
    perim += Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
    i += stride;
  }
  return perim;
}

/** Compute mean, standard error of mean, and worst (mean of top 3) per WDBC spec */
function aggregateStats(vals: number[]): { mean: number; se: number; worst: number } {
  const n = vals.length;
  if (n === 0) return { mean: 0, se: 0, worst: 0 };
  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const variance = vals.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / Math.max(1, n);
  const std = Math.sqrt(variance);
  const se = std / Math.sqrt(Math.max(1, n));
  const sorted = vals.slice().sort((a, b) => b - a);
  const topK = Math.min(3, n);
  const worst = sorted.slice(0, topK).reduce((a, b) => a + b, 0) / topK;
  return { mean, se, worst };
}

/**
 * Analyze an HTMLImageElement directly in the browser and extract real WDBC-compatible
 * 30 features + exact pixel contours for every detected nucleus.
 */
export function analyzeNucleiImage(
  img: HTMLImageElement,
  options: ImageAnalysisOptions = DEFAULT_ANALYSIS_OPTIONS
): ImageAnalysisResult {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const ratio = Math.min(1, MAX_WORKING_DIM / Math.max(natW, natH));
  const w = Math.max(64, Math.round(natW * ratio));
  const h = Math.max(64, Math.round(natH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context is not available in this browser.');

  ctx.drawImage(img, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const total = w * h;

  const gray = new Uint8Array(total);
  const purpleBias = new Float32Array(total);
  let colorChromaSum = 0;

  for (let i = 0; i < total; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    // H&E / hematoxylin nuclei tend to absorb green strongly relative to blue/red
    purpleBias[i] = (r * 0.35 + b * 0.65) - g * 0.9;
    colorChromaSum += Math.max(r, g, b) - Math.min(r, g, b);
  }

  // Decide polarity (brightfield dark-on-light vs fluorescence light-on-dark)
  let detectedPolarity: 'dark-on-light' | 'light-on-dark';
  if (options.polarity === 'auto') {
    let borderSum = 0;
    let borderCount = 0;
    const stepX = Math.max(1, Math.floor(w / 60));
    const stepY = Math.max(1, Math.floor(h / 60));
    for (let x = 0; x < w; x += stepX) {
      borderSum += gray[x] + gray[(h - 1) * w + x];
      borderCount += 2;
    }
    for (let y = 0; y < h; y += stepY) {
      borderSum += gray[y * w] + gray[y * w + (w - 1)];
      borderCount += 2;
    }
    const borderMean = borderSum / Math.max(1, borderCount);
    const totalMean = gray.reduce((a, b) => a + b, 0) / total;
    detectedPolarity = borderMean >= Math.min(255, totalMean + 6) || borderMean > 135
      ? 'dark-on-light'
      : 'light-on-dark';
  } else {
    detectedPolarity = options.polarity;
  }

  // Build foreground intensity signal (high = nucleus)
  const signal = new Uint8Array(total);
  const meanChroma = colorChromaSum / total;
  const isStainedBrightfield = detectedPolarity === 'dark-on-light' && meanChroma > 18;

  for (let i = 0; i < total; i++) {
    let v = detectedPolarity === 'dark-on-light' ? 255 - gray[i] : gray[i];
    if (isStainedBrightfield) {
      // Gently enhance purple/blue hematoxylin nuclei against pink eosin cytoplasm/background
      v = Math.max(0, Math.min(255, Math.round(v * 0.72 + Math.max(0, purpleBias[i] + 40) * 0.85)));
    }
    signal[i] = v;
  }

  const smoothed = blur3x3(signal, w, h);
  const otsu = computeOtsuThreshold(smoothed);
  const thresholdUsed = Math.max(15, Math.min(240, Math.round(otsu + options.thresholdOffset)));

  let mask: Uint8Array = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    mask[i] = smoothed[i] >= thresholdUsed ? 1 : 0;
  }

  // Cleanup: open (remove speckles) + close (smooth notches) + fill holes
  mask = erode3x3(mask, w, h);
  mask = dilate3x3(mask, w, h);
  mask = dilate3x3(mask, w, h);
  mask = erode3x3(mask, w, h);
  mask = fillHoles(mask, w, h);

  const { labels, count } = segmentComponents(mask, w, h);

  // Collect pixels & first boundary pixel per component
  const compPixels: number[][] = Array.from({ length: count + 1 }, () => []);
  const compFirst: number[] = new Array(count + 1).fill(-1);
  const compTouchesEdge: boolean[] = new Array(count + 1).fill(false);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const idx = row + x;
      const lbl = labels[idx];
      if (lbl === 0) continue;
      compPixels[lbl].push(idx);
      if (compFirst[lbl] === -1) compFirst[lbl] = idx;
      if (x <= 1 || x >= w - 2 || y <= 1 || y >= h - 2) {
        compTouchesEdge[lbl] = true;
      }
    }
  }

  const minArea = Math.max(55, Math.round(total * 0.00022));
  const maxArea = Math.round(total * 0.22);

  // Keep non-edge nuclei if there are enough; otherwise allow edge ones too
  const validCandidates: number[] = [];
  const interiorCandidates: number[] = [];
  for (let lbl = 1; lbl <= count; lbl++) {
    const area = compPixels[lbl].length;
    if (area < minArea || area > maxArea) continue;
    validCandidates.push(lbl);
    if (!compTouchesEdge[lbl]) interiorCandidates.push(lbl);
  }
  const chosenLabels = interiorCandidates.length >= 3 ? interiorCandidates : validCandidates;

  const warnings: string[] = [];
  const rawNuclei: Omit<DetectedNucleus, 'ringColor'>[] = [];

  for (const lbl of chosenLabels) {
    const pixels = compPixels[lbl];
    const areaPx = pixels.length;

    // Centroid + grayscale texture (std dev inside nucleus mask)
    let sumX = 0;
    let sumY = 0;
    let sumG = 0;
    for (let k = 0; k < areaPx; k++) {
      const idx = pixels[k];
      const x = idx % w;
      const y = (idx - x) / w;
      sumX += x;
      sumY += y;
      sumG += gray[idx];
    }
    const cx = sumX / areaPx;
    const cy = sumY / areaPx;
    const meanG = sumG / areaPx;

    let varG = 0;
    for (let k = 0; k < areaPx; k++) {
      const diff = gray[pixels[k]] - meanG;
      varG += diff * diff;
    }
    const texture = Math.sqrt(varG / areaPx);

    // Trace exact boundary
    const rawContour = traceContour(labels, lbl, w, h, compFirst[lbl]);
    if (rawContour.length < 16) continue;

    // Filter out extreme line-like streaks via bounding-box aspect ratio / solidity
    const contour = resampleContour(rawContour, 96);
    const hull = convexHull(contour);

    // Perimeter (using raw contour smoothed stride to avoid pixel-staircase inflation)
    const perimRaw = closedPerimeter(rawContour, Math.max(1, Math.floor(rawContour.length / 72)));
    const perimCircleEq = Math.sqrt(4 * Math.PI * areaPx);
    const perimeterPx = Math.max(perimCircleEq * 0.99, perimRaw);

    // Radial lengths
    const radii = contour.map((p) => Math.hypot(p.x - cx, p.y - cy));
    const radiusPx = radii.reduce((a, b) => a + b, 0) / radii.length;
    if (radiusPx < 3) continue;

    // Smoothness: local radial variation normalized by radius using wider step
    // to suppress pixel-staircase inflation on smaller circles
    let radialDiffSum = 0;
    const m = radii.length;
    const smoothStep = Math.max(2, Math.round(m / 24));
    for (let i = 0; i < m; i++) {
      const prev = radii[(i - smoothStep + m) % m];
      const next = radii[(i + smoothStep) % m];
      radialDiffSum += Math.abs(radii[i] - (prev + next) * 0.5);
    }
    // Scale to WDBC smoothness range (~0.06..0.16)
    const smoothness = Math.max(0.055, Math.min(0.18, 0.072 + (radialDiffSum / m / radiusPx) * 1.15));

    // Compactness: P^2 / (4*pi*A) - 1.0 (exact WDBC normalized formula)
    const compactnessRaw = (perimeterPx * perimeterPx) / (4 * Math.PI * areaPx) - 1;
    const compactness = Math.max(0.02, Math.min(0.45, compactnessRaw));

    // Concavity & concave points relative to convex hull
    // Threshold ignores sub-pixel discretization bumps (< 1px or < 8% of radius)
    const concaveThresholdPx = Math.max(1.15, radiusPx * 0.085);
    let maxConcaveDepth = 0;
    let concaveSum = 0;
    let concaveVertexCount = 0;
    let concaveRuns = 0;
    let inConcave = false;

    for (let i = 0; i < contour.length; i++) {
      const p = contour[i];
      let minDist = Infinity;
      for (let hIdx = 0; hIdx < hull.length; hIdx++) {
        const a = hull[hIdx];
        const b = hull[(hIdx + 1) % hull.length];
        const d = pointToSegmentDist(p, a, b);
        if (d < minDist) minDist = d;
      }
      if (minDist > concaveThresholdPx) {
        const normDepth = minDist / radiusPx;
        concaveVertexCount++;
        concaveSum += normDepth;
        if (normDepth > maxConcaveDepth) maxConcaveDepth = normDepth;
        if (!inConcave) {
          concaveRuns++;
          inConcave = true;
        }
      } else {
        inConcave = false;
      }
    }
    const concavity = Math.max(0, Math.min(0.45, (concaveSum / contour.length) * 2.2 + maxConcaveDepth * 0.16));
    const concavePoints = Math.max(
      0,
      Math.min(0.22, (concaveVertexCount / contour.length) * 0.34 + concaveRuns * 0.008)
    );

    // Symmetry: radial opposition asymmetry around centroid across 12 angles
    const nBins = 24;
    const maxRByBin = new Float32Array(nBins);
    for (let i = 0; i < contour.length; i++) {
      const angle = Math.atan2(contour[i].y - cy, contour[i].x - cx);
      const bin = Math.floor(((angle + Math.PI) / (2 * Math.PI)) * nBins) % nBins;
      if (radii[i] > maxRByBin[bin]) maxRByBin[bin] = radii[i];
    }
    let asymSum = 0;
    let asymCount = 0;
    for (let i = 0; i < nBins / 2; i++) {
      const a = maxRByBin[i] || radiusPx;
      const b = maxRByBin[i + nBins / 2] || radiusPx;
      asymSum += Math.abs(a - b) / Math.max(1e-6, a + b);
      asymCount++;
    }
    const symmetry = Math.max(0.11, Math.min(0.32, 0.145 + (asymSum / Math.max(1, asymCount)) * 0.55));

    // Fractal dimension: coastline approximation across step sizes
    const strides = [1, 2, 4, 8].filter((s) => rawContour.length >= s * 6);
    let fractalDimension = 0.062;
    if (strides.length >= 2) {
      const xs = strides.map((s) => Math.log(s));
      const ys = strides.map((s) => Math.log(Math.max(1, closedPerimeter(rawContour, s))));
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const my = ys.reduce((a, b) => a + b, 0) / ys.length;
      let num = 0;
      let den = 0;
      for (let i = 0; i < xs.length; i++) {
        num += (xs[i] - mx) * (ys[i] - my);
        den += (xs[i] - mx) * (xs[i] - mx);
      }
      const slope = den > 1e-9 ? num / den : -0.06;
      fractalDimension = Math.max(0.048, Math.min(0.11, 0.048 + Math.max(0, -slope) * 0.25));
    }

    // Reject extreme elongated/thin artifacts (e.g., dust fibers)
    if (compactnessRaw > 1.6) continue;

    rawNuclei.push({
      id: rawNuclei.length + 1,
      contour,
      hull,
      centroid: { x: cx, y: cy },
      radiusPx,
      perimeterPx,
      areaPx,
      texture,
      smoothness,
      compactness,
      concavity,
      concavePoints,
      symmetry,
      fractalDimension,
    });
  }

  // Fallback warning if very few nuclei detected
  if (rawNuclei.length === 0) {
    warnings.push('No clear nuclei detected. Try adjusting polarity (light/dark background) or threshold offset.');
  } else if (rawNuclei.length < 4) {
    warnings.push(`Only ${rawNuclei.length} nuclei detected. Standard error and worst metrics are less stable with small counts.`);
  }

  // Sort top-to-bottom so ring colors alternate cleanly like CellSense
  rawNuclei.sort((a, b) => a.centroid.y - b.centroid.y);
  const ringColors: Array<'amber' | 'teal' | 'pink'> = ['amber', 'teal', 'pink'];
  const nuclei: DetectedNucleus[] = rawNuclei.map((n, idx) => ({
    ...n,
    ringColor: ringColors[idx % 3],
  }));

  // Scale calibration: if autoScale is active and median nucleus pixel radius is far outside
  // standard WDBC digitized scale (~8..22), gently normalize it into the WDBC range.
  let scaleFactorUsed = options.scaleFactor;
  let autoCalibrated = false;
  if (options.autoScale && nuclei.length > 0) {
    const sortedR = nuclei.map((n) => n.radiusPx).sort((a, b) => a - b);
    const medianR = sortedR[Math.floor(sortedR.length / 2)];
    if (medianR < 9 || medianR > 23) {
      scaleFactorUsed = 14.0 / medianR;
      autoCalibrated = true;
      warnings.push(
        `Scale auto-calibrated (×${scaleFactorUsed.toFixed(2)}) from pixel radius ${medianR.toFixed(1)}px. Adjust calibration manually if you know the slide magnification.`
      );
    }
  }

  // Build the 30 WDBC features: [mean(0..9), se(10..19), worst(20..29)]
  const features = new Array<number>(30).fill(0);
  if (nuclei.length > 0) {
    const baseLists: number[][] = [
      nuclei.map((n) => n.radiusPx * scaleFactorUsed), // 0 radius
      nuclei.map((n) => n.texture), // 1 texture
      nuclei.map((n) => n.perimeterPx * scaleFactorUsed), // 2 perimeter
      nuclei.map((n) => n.areaPx * scaleFactorUsed * scaleFactorUsed), // 3 area
      nuclei.map((n) => n.smoothness), // 4 smoothness
      nuclei.map((n) => n.compactness), // 5 compactness
      nuclei.map((n) => n.concavity), // 6 concavity
      nuclei.map((n) => n.concavePoints), // 7 concave points
      nuclei.map((n) => n.symmetry), // 8 symmetry
      nuclei.map((n) => n.fractalDimension), // 9 fractal dimension
    ];

    for (let i = 0; i < 10; i++) {
      const s = aggregateStats(baseLists[i]);
      features[i] = s.mean;
      features[i + 10] = s.se;
      features[i + 20] = s.worst;
    }
  }

  return {
    width: w,
    height: h,
    detectedPolarity,
    thresholdUsed,
    scaleFactorUsed,
    autoCalibrated,
    nuclei,
    features,
    warnings,
  };
}

/** Load a File/URL into an HTMLImageElement */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file. Use PNG, JPEG, WebP, or BMP.'));
    img.src = src;
  });
}
