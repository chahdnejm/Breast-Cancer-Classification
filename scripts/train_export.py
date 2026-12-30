import json
import math
from pathlib import Path
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

data = load_breast_cancer()
X = data.data  # shape (569, 30)
y = data.target  # 0 = malignant, 1 = benign in sklearn!

# Confirm label mapping
# data.target_names == ['malignant', 'benign']
print("Target names:", data.target_names.tolist())
print("Total samples:", X.shape[0], "Features:", X.shape[1])

# Stratified 15% test split -> 86 test samples (matches CellSense video!)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=86, random_state=42, stratify=y
)

scaler = StandardScaler()
X_train_s = scaler.fit_transform(X_train)
X_test_s = scaler.transform(X_test)

# Logistic Regression (exact browser inference via dot product + sigmoid)
model = LogisticRegression(C=1.0, max_iter=5000, random_state=42)
model.fit(X_train_s, y_train)

probs_test = model.predict_proba(X_test_s)[:, 1]  # P(benign)
preds_test = (probs_test >= 0.5).astype(int)
acc = accuracy_score(y_test, preds_test)
auc = roc_auc_score(y_test, probs_test)
cm = confusion_matrix(y_test, preds_test).tolist()

print(f"Test samples: {len(y_test)}")
print(f"Test Accuracy: {acc:.4f}")
print(f"Test ROC-AUC: {auc:.4f}")
print(f"Confusion matrix (rows=true [M,B], cols=pred [M,B]): {cm}")

# Verify sklearn feature order:
# 0..9: mean, 10..19: error (se), 20..29: worst
# Order within each block of 10:
# radius, texture, perimeter, area, smoothness, compactness, concavity, concave points, symmetry, fractal dimension
print("First 10 feature names:", data.feature_names[:10].tolist())

# Display order in CellSense UI:
# Size: Radius(0), Perimeter(2), Area(3)
# Surface: Texture(1), Smoothness(4)
# Shape: Compactness(5), Concavity(6), Concave points(7), Symmetry(8), Fractal dimension(9)
display_order = [0, 2, 3, 1, 4, 5, 6, 7, 8, 9]

# Full dataset statistics for "Bar: against the average"
feat_means = X_train.mean(axis=0).tolist()
feat_stds = X_train.std(axis=0).tolist()
feat_mins = np.percentile(X, 1, axis=0).tolist()
feat_maxs = np.percentile(X, 99, axis=0).tolist()

# Export model + scaler + stats
model_payload = {
    "name": "Logistic Regression (L2, C=1.0)",
    "dataset": "Breast Cancer Wisconsin (Diagnostic) — WDBC",
    "totalSamples": int(X.shape[0]),
    "trainSamples": int(X_train.shape[0]),
    "testSamples": int(X_test.shape[0]),
    "featureNames": data.feature_names.tolist(),
    "displayOrder": display_order,
    "accuracy": round(float(acc), 4),
    "rocAuc": round(float(auc), 4),
    "confusionMatrix": cm,
    "scalerMean": [round(float(v), 8) for v in scaler.mean_],
    "scalerScale": [round(float(v), 8) for v in scaler.scale_],
    "coef": [round(float(v), 8) for v in model.coef_[0]],
    "intercept": round(float(model.intercept_[0]), 8),
    "featureMinP1": [round(float(v), 6) for v in feat_mins],
    "featureMaxP99": [round(float(v), 6) for v in feat_maxs],
    "featureAvg": [round(float(v), 6) for v in feat_means],
    "featureStd": [round(float(v), 6) for v in feat_stds],
}

# Build 86 test cases; ensure Sample 9 is benign and Sample 72 is malignant? Let's keep natural numbering 1..86
cases = []
for i in range(len(X_test)):
    cases.append({
        "id": f"sample-{i + 1}",
        "number": i + 1,
        "label": f"Sample {i + 1}",
        "features": [round(float(v), 6) for v in X_test[i]],
        "groundTruth": "benign" if int(y_test[i]) == 1 else "malignant",
        "predicted": "benign" if int(preds_test[i]) == 1 else "malignant",
        "benignProb": round(float(probs_test[i]), 6),
    })

out_dir = Path(__file__).resolve().parent.parent / "src" / "data"
out_dir.mkdir(parents=True, exist_ok=True)
(out_dir / "model.json").write_text(json.dumps(model_payload, indent=2))
(out_dir / "cases.json").write_text(json.dumps(cases))
print("Exported model.json and cases.json successfully.")
print("Benign count in test:", sum(c["groundTruth"] == "benign" for c in cases))
print("Malignant count in test:", sum(c["groundTruth"] == "malignant" for c in cases))
