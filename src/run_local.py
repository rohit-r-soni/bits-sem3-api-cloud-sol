"""Run steps 1.2 -> 1.4 once, locally, without Prefect (for development / screenshots)."""
import logging

from steps import ROOT, eda, ingest, preprocess

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
log = logging.getLogger("churn-pipeline")

if __name__ == "__main__":
    raw = ingest(log)
    pre = preprocess(raw, log)
    res = eda(pre, log)

    out = ROOT / "outputs"
    pre["clean_df"].to_csv(out / "clean_data.csv", index=False)
    pre["normalized_df"].to_csv(out / "normalized_data.csv", index=False)
    res["feature_importance"].to_csv(out / "feature_importance.csv", index=False)
    log.info("Done. Outputs written to %s", out)
