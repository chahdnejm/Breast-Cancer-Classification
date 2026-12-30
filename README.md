# CellSense — Breast Cell Nuclei Assessment Demo

A **100% browser-based** interactive prototype inspired by the CellSense clinical research UI. It classifies breast cell nuclei samples as **Likely benign** or **Likely malignant**, displays all 30 morphological measurements, analyzes **real uploaded nuclei microscopy images** entirely in the browser, and explains predictions with an interactive **dark-mode SHAP** graph.

> **Research & Demo Only:** This project is an educational/research prototype, **not** a medical diagnostic device.

---

## Features

- **Exact CellSense UI:** Dark teal case sidebar, animated scanning beam with colored contour rings, progressive 10 × 3 measurement table (**Size**, **Surface**, **Shape**), 30-segment radial progress gauge, and doctor review workflow (`Send for review` → `With the doctor`).
- **86 Preloaded WDBC Test Samples:** Real Logistic Regression classifier (`StandardScaler` + L2 `LogisticRegression`) trained offline on the **Breast Cancer Wisconsin (Diagnostic)** dataset (`97.67%` test accuracy, `0.9942` ROC-AUC) running directly in JavaScript with zero backend server.
- **Real In-Browser Microscopy Image Analysis:** Drag and drop or upload **PNG, JPEG, WebP, or BMP** nuclei images. Runs client-side via Canvas 2D:
  - Auto-detects light (brightfield H&E) vs. dark (fluorescence) backgrounds
  - Gaussian smoothing, Otsu thresholding, morphological open/close & hole filling
  - Distance-peak splitting of touching nuclei
  - Moore-Neighbor contour tracing & convex-hull concavity geometry
  - Extracts all 30 WDBC-compatible features (**Mean**, **Std. error**, **Worst**)
  - Built-in **Tune detection** popover for polarity, threshold offset, and scale calibration
- **Interactive Dark-Mode SHAP Explanation:** Click **`Why? (SHAP)`** after any scan to inspect:
  - **SHAP summary (beeswarm):** Top 5 model features grouped under **Shape**, **Size**, and **Texture** across all 86 WDBC test cases, with a glowing white-ringed marker highlighting the current case (including uploaded photos)
  - **This case:** Top 8 diverging log-odds feature contributions pushing toward `← benign` or `malignant →`

---

## Quick Start (Windows — One Click)

Double-click **`setup_and_run.bat`**.

The script automatically:
1. Checks for **Node.js** (installs Node.js LTS via `winget` if missing).
2. Runs `npm install` to download all dependencies.
3. Starts the dev server and opens `http://localhost:5173` in your browser.

*(The trained model weights, 86 test cases, and sample test images are already included — Python is **not** required to run the app.)*

---

## Manual Setup (Linux / macOS / Windows)

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

---

## Included Sample Images

Test real image uploads immediately using the files in `public/sample-images/`:
- `benign_nuclei_demo.png` (brightfield H&E-style, benign)
- `malignant_nuclei_demo.png` (brightfield H&E-style, malignant)
- `fluorescence_benign_demo.png` (dark-background fluorescence, benign)

For real public cytology/nuclei datasets, see **BreaKHis (400×)**, **TNBC Nuclei Segmentation**, **BBBC038 (2018 Data Science Bowl)**, or **BBBC039**.

---

## Optional: Retrain Model / Regenerate Test Images

If you want to re-run the offline Python scripts:

```bash
pip install -r scripts/requirements.txt
python scripts/train_export.py
python scripts/generate_test_images.py
```

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite 6, Lucide Icons, custom CSS Grid layout
- **ML Inference & Explainability:** Client-side standardized Logistic Regression + exact linear SHAP log-odds attribution
- **Image Analysis:** Pure Canvas 2D segmentation & contour-geometry pipeline (no backend)
- **Offline Training:** Python (`scikit-learn`, `numpy`, `pillow`)
