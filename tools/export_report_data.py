import json, logging, sys
from pathlib import Path
root = Path(sys.argv[1]); sys.path.insert(0, str(root / "src"))
import steps
log = logging.getLogger("x"); log.addHandler(logging.NullHandler())
raw = steps.ingest(log); pre = steps.preprocess(raw, log); res = steps.eda(pre, log)
def tbl(df, idx=None):
    d = df.reset_index().rename(columns={"index": idx}) if idx else df
    return {"cols": [str(c) for c in d.columns], "rows": [[str(x) for x in r] for r in d.values.tolist()]}
def fmt(df):
    df = df.copy()
    for c in df.columns:
        if "p_value" in c:
            df[c] = df[c].map(lambda v: f"{v:.2e}" if v < 1e-3 else f"{v:.4f}")
    return df
api = {}
for f in sorted((root / "outputs/api").glob("*.json")):
    api[f.stem] = json.loads(f.read_text())
out = {
 "dtypes_raw": tbl(pre["dtypes_raw"], "column"),
 "missing": tbl(pre["missing_before"], "column"),
 "imputed": pre["imputed"],
 "summary_numeric": tbl(pre["summary_numeric"], "feature"),
 "summary_categorical": tbl(pre["summary_categorical"].head(8), "feature"),
 "normalized": tbl(pre["normalized_preview"], "feature"),
 "pearson": tbl(res["pearson"], "feature"),
 "num_vs_target": tbl(fmt(res["num_vs_target"])),
 "cat_vs_target": tbl(fmt(res["cat_vs_target"])),
 "tenure_bin": tbl(res["churn_by_tenure_bin"], "tenure_bin"),
 "charges_bin": tbl(res["churn_by_charges_bin"], "monthly_charges_bin"),
 "encoding": res["encoding"],
 "fi": tbl(res["feature_importance"].head(10)),
 "churn_rate": res["churn_rate_pct"],
 "api": api,
}
Path(sys.argv[2]).write_text(json.dumps(out, indent=1, default=str))
print("ok", len(api), "api files")
