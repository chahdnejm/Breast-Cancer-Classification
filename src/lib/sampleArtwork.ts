/**
 * Deterministic seeded PRNG + organic cell nucleus SVG path builder.
 * Generates the exact CellSense-style stylized FNA nuclei artwork for the 86 WDBC
 * preset samples, driven by each sample's real Radius, Concavity, Smoothness & Symmetry.
 */

export interface ProceduralCell {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  path: string;
  haloPath: string;
  ringColor: '#E89B22' | '#1F9B94' | '#D63E76';
  ringStrokeWidth: number;
  dots: Array<{ cx: number; cy: number; r: number }>;
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function buildOrganicPath(
  cx: number,
  cy: number,
  baseR: number,
  wobble: number,
  lobes: number,
  phase: number,
  stretchX: number,
  stretchY: number,
  pts = 28
): string {
  const coords: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const mod =
      1 +
      wobble * 0.65 * Math.sin(a * lobes + phase) +
      wobble * 0.4 * Math.cos(a * (lobes + 2) - phase * 1.3) +
      wobble * 0.25 * Math.sin(a * (lobes + 4) + phase * 0.7);
    coords.push({
      x: cx + Math.cos(a) * baseR * mod * stretchX,
      y: cy + Math.sin(a) * baseR * mod * stretchY,
    });
  }

  let d = '';
  for (let i = 0; i < pts; i++) {
    const p0 = coords[(i - 1 + pts) % pts];
    const p1 = coords[i];
    const p2 = coords[(i + 1) % pts];
    const p3 = coords[(i + 2) % pts];
    if (i === 0) {
      d += `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} `;
    }
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += `C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} `;
  }
  return d + 'Z';
}

export function generateProceduralCells(
  seed: number,
  features: number[],
  width = 480,
  height = 420
): ProceduralCell[] {
  const rand = mulberry32(seed * 7919 + 17);
  const meanRadius = features[0] ?? 14;
  const meanConcavity = features[6] ?? 0.08;
  const meanSmoothness = features[4] ?? 0.095;
  const meanSymmetry = features[8] ?? 0.18;

  // Map WDBC measurements into visual parameters
  const scaleFactor = Math.max(0.75, Math.min(2.15, meanRadius / 12.2));
  const irregularity = Math.max(0.02, Math.min(0.24, meanConcavity * 0.95 + (meanSmoothness - 0.08) * 0.9));
  const stretchSpread = Math.max(0.05, Math.min(0.24, (meanSymmetry - 0.14) * 1.4));
  const targetCount = meanRadius > 16.5 ? 24 : meanRadius > 13.5 ? 32 : 42;
  const palette: Array<'#E89B22' | '#1F9B94' | '#D63E76'> = ['#E89B22', '#1F9B94', '#D63E76'];

  const placed: ProceduralCell[] = [];
  let attempts = 0;

  while (placed.length < targetCount && attempts < 1400) {
    attempts++;
    const r = (16 + rand() * 14) * scaleFactor * (0.72 + (meanRadius > 16 ? rand() * 0.52 : rand() * 0.18));
    const cx = r * 0.4 + rand() * (width - r * 0.8);
    const cy = r * 0.4 + rand() * (height - r * 0.8);

    // Light collision avoidance so nuclei look densely packed yet distinct
    let overlaps = false;
    for (const c of placed) {
      const dist = Math.hypot(cx - c.cx, cy - c.cy);
      if (dist < (r + c.rx) * 1.06) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    const stretchX = 1 + (rand() - 0.5) * stretchSpread;
    const stretchY = 1 + (rand() - 0.5) * stretchSpread;
    const lobes = Math.floor(3 + rand() * 4);
    const phase = rand() * Math.PI * 2;
    const localWobble = irregularity * (0.55 + rand() * 0.9);
    const path = buildOrganicPath(cx, cy, r, localWobble, lobes, phase, stretchX, stretchY);
    const haloPath = buildOrganicPath(cx, cy, r * 1.18, localWobble * 0.45, lobes, phase, stretchX, stretchY);

    // Add 2-4 tiny dark chromatin/nucleoli dots inside each nucleus
    const dotCount = 2 + Math.floor(rand() * 3);
    const dots: Array<{ cx: number; cy: number; r: number }> = [];
    for (let d = 0; d < dotCount; d++) {
      const da = rand() * Math.PI * 2;
      const dist = rand() * r * 0.42;
      dots.push({
        cx: cx + Math.cos(da) * dist,
        cy: cy + Math.sin(da) * dist,
        r: Math.max(1.8, r * (0.09 + rand() * 0.08)),
      });
    }

    placed.push({
      cx,
      cy,
      rx: r * stretchX,
      ry: r * stretchY,
      path,
      haloPath,
      ringColor: palette[placed.length % 3],
      ringStrokeWidth: 2.8,
      dots,
    });
  }

  return placed.sort((a, b) => a.cy - b.cy);
}
