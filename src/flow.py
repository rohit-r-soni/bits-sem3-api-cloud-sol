"""
1.5 DataOps — Prefect flow that automates pre-processing (1.3) and EDA (1.4).

* Every step is a Prefect task; all log lines go to Prefect Cloud via get_run_logger().
* Summary tables are published as Prefect artifacts (visible in the Cloud UI).
* Scheduled every 2 minutes with cron "*/2 * * * *".

Usage
    python src/flow.py --once     # run a single flow run (test)
    python src/flow.py            # create the deployment + serve it on a 2-minute schedule
"""
from __future__ import annotations

import sys
import time
from datetime import datetime, timezone

import pandas as pd
from prefect import flow, get_run_logger, task
from prefect.artifacts import create_markdown_artifact, create_table_artifact
from prefect.cache_policies import NO_CACHE

import steps

FLOW_NAME = "telco-churn-data-pipeline"
DEPLOYMENT_NAME = "churn-eda-every-2-min"
CRON = "*/2 * * * *"


def _table(df: pd.DataFrame, key: str, description: str, index_name: str | None = None) -> None:
    """Publish a DataFrame as a Prefect table artifact (keys: lowercase, dashes only)."""
    data = df.reset_index().rename(columns={"index": index_name or "column"}) if index_name is not None else df
    data = data.astype(str)  # make every cell JSON-safe
    create_table_artifact(key=key, table=data.to_dict(orient="records"), description=description)


# ------------------------------------------------------------------- tasks --
@task(name="ingest-data", retries=2, retry_delay_seconds=10, cache_policy=NO_CACHE)
def ingest_task() -> pd.DataFrame:
    log = get_run_logger()
    df = steps.ingest(log)
    log.info(f"Columns: {list(df.columns)}")
    return df


@task(name="preprocess-data", cache_policy=NO_CACHE)
def preprocess_task(raw: pd.DataFrame) -> dict:
    log = get_run_logger()
    pre = steps.preprocess(raw, log)

    _table(pre["summary_numeric"], "summary-statistics", "1.3 Summary statistics (numeric)", "feature")
    _table(pre["dtypes_clean"], "data-types", "1.3 Data types after cleaning", "column")
    _table(pre["normalized_preview"], "normalized-data", "1.3 Min-Max normalized ranges", "feature")
    missing = pre["missing_before"] if not pre["missing_before"].empty else pd.DataFrame({"missing": [0]})
    _table(missing, "missing-values", "1.3 Missing values before imputation", "column")
    return pre


@task(name="exploratory-data-analysis", cache_policy=NO_CACHE)
def eda_task(pre: dict) -> dict:
    log = get_run_logger()
    res = steps.eda(pre, log)

    _table(res["pearson"], "correlation-matrix", "1.4 Pearson correlation (numeric)", "feature")
    _table(res["cat_vs_target"], "categorical-association", "1.4 Cramér's V vs Churn")
    _table(res["feature_importance"].head(15), "feature-importance", "1.4 Top 15 features (RF + MI)")
    return res


@task(name="publish-run-report", cache_policy=NO_CACHE)
def report_task(pre: dict, res: dict, started: float) -> dict:
    log = get_run_logger()
    df = pre["clean_df"]
    secs = round(time.time() - started, 2)
    summary = {
        "run_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "rows": int(df.shape[0]),
        "columns": int(df.shape[1]),
        "missing_imputed": sum(v["n_imputed"] for v in pre["imputed"].values()),
        "churn_rate_pct": res["churn_rate_pct"],
        "encoded_features": res["encoding"]["n_features_after"],
        "top_feature": str(res["feature_importance"].iloc[0]["feature"]),
        "plots_generated": len(res["plots"]),
        "duration_sec": secs,
    }
    tb = res["churn_by_tenure_bin"].reset_index()
    cv = res["cat_vs_target"].head(5)
    md = f"""# Telco Churn Pipeline — Run Report
**Run (UTC):** {summary['run_at_utc']} · **Duration:** {secs}s

## Data quality (1.3)
| Metric | Value |
|---|---|
| Rows × Columns | {summary['rows']} × {summary['columns']} |
| Missing values imputed (median) | {summary['missing_imputed']} |
| Missing after imputation | {pre['missing_after']} |
| Normalized columns (Min-Max) | {', '.join(pre['num_cols'])} |

## EDA highlights (1.4)
| Metric | Value |
|---|---|
| Overall churn rate | **{summary['churn_rate_pct']}%** |
| Features after encoding | {summary['encoded_features']} |
| Top feature (Random Forest) | `{summary['top_feature']}` |
| Plots generated | {summary['plots_generated']} |

### Churn rate by tenure bin
| Tenure | Churn % |
|---|---|
""" + "\n".join(f"| {r.tenure_bin} | {r.churn_rate_pct} |" for r in tb.itertuples()) + """

### Strongest categorical drivers (Cramér's V)
| Feature | V |
|---|---|
""" + "\n".join(f"| {r.feature} | {r.cramers_v} |" for r in cv.itertuples())
    create_markdown_artifact(key="pipeline-run-report", markdown=md, description="Per-run pipeline summary")
    log.info(f"Run summary: {summary}")
    return summary


# -------------------------------------------------------------------- flow --
@flow(name=FLOW_NAME, log_prints=True,
      description="Ingest Telco churn data, pre-process (1.3) and run EDA (1.4) on a schedule.")
def churn_pipeline() -> dict:
    started = time.time()
    log = get_run_logger()
    log.info("Pipeline started")
    raw = ingest_task()
    pre = preprocess_task(raw)
    res = eda_task(pre)
    summary = report_task(pre, res, started)
    log.info("Pipeline finished successfully")
    return summary


if __name__ == "__main__":
    if "--once" in sys.argv:
        print(churn_pipeline())
    else:
        # Registers a deployment in Prefect Cloud and runs it here every 2 minutes.
        churn_pipeline.serve(
            name=DEPLOYMENT_NAME,
            cron=CRON,
            tags=["bits", "aimlczg549", "dataops"],
            description="Automated pre-processing + EDA, every 2 minutes",
        )
