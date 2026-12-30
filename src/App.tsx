import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { loadWdbcCases, predictFromFeatures } from './lib/model';
import {
  analyzeNucleiImage,
  DEFAULT_ANALYSIS_OPTIONS,
  loadImageElement,
} from './lib/nucleiAnalyzer';
import { Diagnosis, ImageAnalysisOptions, SampleCase, ScanPhase } from './types';
import { Sidebar } from './components/Sidebar';
import { SampleViewer } from './components/SampleViewer';
import { MeasurementsTable } from './components/MeasurementsTable';
import { AssessmentBar } from './components/AssessmentBar';
import { InfoModal } from './components/InfoModal';
import { ShapModal } from './components/ShapModal';

const SCAN_DURATION_MS = 2300;

export function App() {
  const wdbcCases = useMemo(() => loadWdbcCases(), []);
  const [uploadedCases, setUploadedCases] = useState<SampleCase[]>([]);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [completedResults, setCompletedResults] = useState<Record<string, Diagnosis>>({});
  const [reviewedMap, setReviewedMap] = useState<Record<string, boolean>>({});
  const [phase, setPhase] = useState<ScanPhase>('idle');
  const [scanProgress, setScanProgress] = useState(0);
  const [scannedCount, setScannedCount] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);
  const [shapOpen, setShapOpen] = useState(false);

  const rafRef = useRef<number | null>(null);
  const uploadCounterRef = useRef(1);

  const activeCase = useMemo(() => {
    if (!activeCaseId) return null;
    return (
      uploadedCases.find((c) => c.id === activeCaseId) ??
      wdbcCases.find((c) => c.id === activeCaseId) ??
      null
    );
  }, [activeCaseId, uploadedCases, wdbcCases]);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const runScan = useCallback(
    (sample: SampleCase) => {
      stopAnimation();
      setActiveCaseId(sample.id);
      setPhase('scanning');
      setScanProgress(0);
      setScannedCount(0);

      const start = performance.now();
      const tick = (now: number) => {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / SCAN_DURATION_MS);
        setScanProgress(t);
        setScannedCount(Math.min(30, Math.floor(t * 30)));
        if (t < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          setScannedCount(30);
          setPhase('done');
          setCompletedResults((prev) => ({
            ...prev,
            [sample.id]: sample.predicted,
          }));
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [stopAnimation]
  );

  useEffect(() => stopAnimation, [stopAnimation]);

  const handleUploadFile = useCallback(
    async (file: File) => {
      try {
        const imageUrl = URL.createObjectURL(file);
        const img = await loadImageElement(imageUrl);
        const options: ImageAnalysisOptions = { ...DEFAULT_ANALYSIS_OPTIONS };
        const analysis = analyzeNucleiImage(img, options);
        const { predicted, benignProb } = predictFromFeatures(analysis.features);

        const idx = uploadCounterRef.current++;
        const cleanName = file.name.replace(/\.[^.]+$/, '') || `Upload ${idx}`;
        const newCase: SampleCase = {
          id: `upload-${idx}-${Date.now()}`,
          number: 1000 + idx,
          label: cleanName,
          source: 'upload',
          features: analysis.features,
          predicted,
          benignProb,
          imageUrl,
          analysis,
          analysisOptions: options,
        };

        setUploadedCases((prev) => [newCase, ...prev]);
        runScan(newCase);
      } catch (err) {
        alert(err instanceof Error ? err.message : 'Failed to analyze image.');
      }
    },
    [runScan]
  );

  const handleReanalyze = useCallback(
    async (sample: SampleCase, options: ImageAnalysisOptions) => {
      if (!sample.imageUrl) return;
      const img = await loadImageElement(sample.imageUrl);
      const analysis = analyzeNucleiImage(img, options);
      const { predicted, benignProb } = predictFromFeatures(analysis.features);
      const updated: SampleCase = {
        ...sample,
        features: analysis.features,
        predicted,
        benignProb,
        analysis,
        analysisOptions: options,
      };
      setUploadedCases((prev) =>
        prev.map((c) => (c.id === sample.id ? updated : c))
      );
      setCompletedResults((prev) => ({
        ...prev,
        [sample.id]: predicted,
      }));
      setPhase('done');
      setScanProgress(1);
      setScannedCount(30);
    },
    []
  );

  const handleToggleReview = useCallback(() => {
    if (!activeCase) return;
    setReviewedMap((prev) => ({
      ...prev,
      [activeCase.id]: !prev[activeCase.id],
    }));
  }, [activeCase]);

  return (
    <div className="app-shell">
      <Sidebar
        cases={wdbcCases}
        uploadedCases={uploadedCases}
        activeCaseId={activeCaseId}
        completedResults={completedResults}
        onSelectCase={runScan}
        onUploadFile={handleUploadFile}
      />

      <main className="workspace">
        <header className="topbar">
          <h1 className="page-title">
            {activeCase ? activeCase.label : 'New assessment'}
            {activeCase?.source === 'upload' && (
              <span className="upload-tag">Real image analysis</span>
            )}
          </h1>

          <button
            type="button"
            className="prototype-pill"
            onClick={() => setInfoOpen(true)}
          >
            <Info size={13} />
            Research prototype
          </button>
        </header>

        <div className="content-grid">
          <SampleViewer
            activeCase={activeCase}
            phase={phase}
            scanProgress={scanProgress}
            onUploadFile={handleUploadFile}
            onReanalyze={handleReanalyze}
          />

          <MeasurementsTable
            features={activeCase ? activeCase.features : null}
            phase={phase}
            revealedCount={scannedCount}
          />
        </div>

        <AssessmentBar
          phase={phase}
          scannedCount={scannedCount}
          verdict={activeCase ? activeCase.predicted : null}
          benignProb={activeCase ? activeCase.benignProb : null}
          reviewed={activeCase ? Boolean(reviewedMap[activeCase.id]) : false}
          nucleiDetected={activeCase?.analysis?.nuclei.length}
          isUpload={activeCase?.source === 'upload'}
          onToggleReview={handleToggleReview}
          onOpenShap={() => setShapOpen(true)}
        />
      </main>

      <InfoModal open={infoOpen} onClose={() => setInfoOpen(false)} />
      {activeCase && (
        <ShapModal
          open={shapOpen}
          onClose={() => setShapOpen(false)}
          cohortCases={wdbcCases}
          activeCase={activeCase}
        />
      )}
    </div>
  );
}

export default App;
