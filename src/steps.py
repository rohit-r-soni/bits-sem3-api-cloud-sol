"""
Core pipeline steps for the Telco Customer Churn data pipeline.

Each function is plain Python and takes a `log` (any logging.Logger-like object),
so the same code runs standalone (run_local.py) and inside Prefect tasks
(flow.py passes Prefect's run logger, which ships logs to the cloud dashboard).
"""
from __future__ import annotations

import io
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # headless: no display needed when scheduled
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from scipy import stats
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_selection import mutual_info_classif
from sklearn.preprocessing import MinMaxScaler

DATA_URL = (
    "https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/"
    "master/data/Telco-Customer-Churn.csv"
)
TARGET = "Churn"
ID_COL = "customerID"

ROOT = Path(__file__).resolve().parent.parent
LOCAL_CSV = ROOT / "data" / "telco_churn.csv"
PLOT_DIR = ROOT / "outputs" / "plots"


# --------------------------------------------------------------------------- #
# 1.2 Data ingestion
# --------------------------------------------------------------------------- #
def ingest(log, url: str = DATA_URL) -> pd.DataFrame:
    """Load the dataset from the public URL; fall back to the local copy."""
    try:
        df = pd.read_csv(url)
        log.info(f"Ingested {len(df)} rows x {df.shape[1]} cols from public URL")
    except Exception as exc:  # network issue -> use cached copy
        log.warning(f"URL ingest failed ({exc}); using local file {LOCAL_CSV.name}")
        df = pd.read_csv(LOCAL_CSV)
        log.info(f"Ingested {len(df)} rows x {df.shape[1]} cols from local file")
    return df


# --------------------------------------------------------------------------- #
# 1.3 Data pre-processing
# --------------------------------------------------------------------------- #
def preprocess(df: pd.DataFrame, log) -> dict:
    """Summary stats, dtypes, missing values, numeric imputation, normalization."""
    df = df.copy()
    out: dict = {}

    # Data types (before cleaning) -------------------------------------------
    out["dtypes_raw"] = df.dtypes.astype(str).rename("dtype").to_frame()
    log.info("Data types (raw):\n" + out["dtypes_raw"].to_string())

    # TotalCharges is stored as text and contains blank strings -> coerce to NaN
    df["TotalCharges"] = pd.to_numeric(df["TotalCharges"].str.strip(), errors="coerce")
    df["SeniorCitizen"] = df["SeniorCitizen"].map({0: "No", 1: "Yes"})  # it's categorical

    # Missing values ---------------------------------------------------------
    missing = df.isnull().sum()
    out["missing_before"] = (
        pd.DataFrame({"missing": missing, "pct": (missing / len(df) * 100).round(3)})
        .query("missing > 0")
    )
    log.info(f"Missing values before imputation: {int(missing.sum())} cells")
    if not out["missing_before"].empty:
        log.info("\n" + out["missing_before"].to_string())

    # Impute numeric columns with the median (robust to skew) -----------------
    num_cols = df.select_dtypes(include="number").columns.tolist()
    imputed = {}
    for col in num_cols:
        n = int(df[col].isnull().sum())
        if n:
            med = float(df[col].median())
            df[col] = df[col].fillna(med)
            imputed[col] = {"n_imputed": n, "median_used": med}
            log.info(f"Imputed {n} missing values in '{col}' with median={med:.2f}")
    out["imputed"] = imputed
    out["missing_after"] = int(df.isnull().sum().sum())
    log.info(f"Missing values after imputation: {out['missing_after']}")

    # Data types (after cleaning) --------------------------------------------
    out["dtypes_clean"] = df.dtypes.astype(str).rename("dtype").to_frame()

    # Summary statistics -----------------------------------------------------
    out["summary_numeric"] = df[num_cols].describe().T.round(2)
    cat_cols = [c for c in df.select_dtypes(exclude="number").columns if c != ID_COL]
    out["summary_categorical"] = df[cat_cols].describe().T
    log.info("Summary statistics (numeric):\n" + out["summary_numeric"].to_string())

    # Normalization (Min-Max to [0,1]) ---------------------------------------
    scaler = MinMaxScaler()
    df_norm = df.copy()
    df_norm[num_cols] = scaler.fit_transform(df[num_cols])
    out["normalized_preview"] = df_norm[num_cols].describe().T[["min", "max", "mean"]].round(3)
    log.info(f"Min-Max normalized numeric columns: {num_cols}")

    out["num_cols"] = num_cols
    out["cat_cols"] = cat_cols
    out["clean_df"] = df
    out["normalized_df"] = df_norm
    log.info(f"Pre-processing complete: {df.shape[0]} rows, {df.shape[1]} cols")
    return out


# --------------------------------------------------------------------------- #
# 1.4 Exploratory Data Analysis
# --------------------------------------------------------------------------- #
def _cramers_v(x: pd.Series, y: pd.Series) -> tuple[float, float]:
    """Cramér's V (bias-corrected) and chi-square p-value between two categoricals."""
    table = pd.crosstab(x, y)
    chi2, p, _, _ = stats.chi2_contingency(table)
    n = table.values.sum()
    r, k = table.shape
    phi2 = max(0.0, chi2 / n - (k - 1) * (r - 1) / (n - 1))
    rc, kc = r - (r - 1) ** 2 / (n - 1), k - (k - 1) ** 2 / (n - 1)
    v = np.sqrt(phi2 / max(1e-12, min(kc - 1, rc - 1)))
    return float(v), float(p)


def eda(pre: dict, log, plot_dir: Path = PLOT_DIR) -> dict:
    """Correlations, binning, encoding, feature importance and visualizations."""
    df: pd.DataFrame = pre["clean_df"].copy()
    num_cols, cat_cols = pre["num_cols"], pre["cat_cols"]
    plot_dir.mkdir(parents=True, exist_ok=True)
    out: dict = {}
    y = (df[TARGET] == "Yes").astype(int)

    # Correlation: numeric vs numeric (Pearson) ------------------------------
    out["pearson"] = df[num_cols].corr(method="pearson").round(3)
    log.info("Pearson correlation (numeric):\n" + out["pearson"].to_string())

    # Correlation: numeric vs target (point-biserial) ------------------------
    rows = []
    for c in num_cols:
        r, p = stats.pointbiserialr(y, df[c])
        rows.append({"feature": c, "point_biserial_r": round(r, 3), "p_value": p})
    out["num_vs_target"] = pd.DataFrame(rows).sort_values("point_biserial_r", key=abs, ascending=False)
    log.info("Numeric vs Churn (point-biserial):\n" + out["num_vs_target"].to_string(index=False))

    # Correlation: categorical vs target (Cramér's V + chi-square) -----------
    rows = []
    for c in [c for c in cat_cols if c != TARGET]:
        v, p = _cramers_v(df[c], df[TARGET])
        rows.append({"feature": c, "cramers_v": round(v, 3), "chi2_p_value": p})
    out["cat_vs_target"] = pd.DataFrame(rows).sort_values("cramers_v", ascending=False)
    log.info("Categorical vs Churn (Cramér's V):\n" + out["cat_vs_target"].head(10).to_string(index=False))

    # Binning ----------------------------------------------------------------
    df["tenure_bin"] = pd.cut(
        df["tenure"], bins=[-1, 12, 24, 48, 72],
        labels=["0-12m", "13-24m", "25-48m", "49-72m"],
    )
    df["monthly_charges_bin"] = pd.qcut(df["MonthlyCharges"], q=4, labels=["Low", "Medium", "High", "Very High"])
    out["churn_by_tenure_bin"] = (
        df.groupby("tenure_bin", observed=True)[TARGET]
        .apply(lambda s: round((s == "Yes").mean() * 100, 2)).rename("churn_rate_pct").to_frame()
    )
    out["churn_by_charges_bin"] = (
        df.groupby("monthly_charges_bin", observed=True)[TARGET]
        .apply(lambda s: round((s == "Yes").mean() * 100, 2)).rename("churn_rate_pct").to_frame()
    )
    log.info("Churn rate by tenure bin:\n" + out["churn_by_tenure_bin"].to_string())
    log.info("Churn rate by monthly-charges bin:\n" + out["churn_by_charges_bin"].to_string())

    # Encoding ---------------------------------------------------------------
    # Binary Yes/No -> 0/1 (label encoding); multi-class -> one-hot
    features = df.drop(columns=[ID_COL, TARGET, "tenure_bin", "monthly_charges_bin"])
    binary = [c for c in features.select_dtypes(exclude="number") if features[c].nunique() == 2]
    multi = [c for c in features.select_dtypes(exclude="number") if features[c].nunique() > 2]
    for c in binary:
        vals = sorted(features[c].unique())
        features[c] = features[c].map({vals[0]: 0, vals[1]: 1})
    X = pd.get_dummies(features, columns=multi, drop_first=False, dtype=int)
    out["encoding"] = {"label_encoded": binary, "one_hot_encoded": multi, "n_features_after": X.shape[1]}
    log.info(f"Label-encoded {len(binary)} binary cols, one-hot encoded {len(multi)} cols -> {X.shape[1]} features")

    # Feature importance -----------------------------------------------------
    rf = RandomForestClassifier(n_estimators=200, max_depth=8, random_state=42, n_jobs=-1)
    rf.fit(X, y)
    mi = mutual_info_classif(X, y, random_state=42)
    out["feature_importance"] = (
        pd.DataFrame({"feature": X.columns, "rf_importance": rf.feature_importances_, "mutual_info": mi})
        .sort_values("rf_importance", ascending=False).round(4).reset_index(drop=True)
    )
    log.info("Top 10 features (Random Forest):\n" + out["feature_importance"].head(10).to_string(index=False))

    # Visualizations ---------------------------------------------------------
    out["plots"] = _make_plots(df, out, num_cols, plot_dir)
    log.info(f"Saved {len(out['plots'])} plots to {plot_dir}")

    out["churn_rate_pct"] = float(round(y.mean() * 100, 2))
    out["encoded_X"] = X
    log.info(f"EDA complete. Overall churn rate: {out['churn_rate_pct']}%")
    return out


def _save(fig, path: Path) -> Path:
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)
    return path


def _make_plots(df: pd.DataFrame, res: dict, num_cols: list, plot_dir: Path) -> list[Path]:
    sns.set_theme(style="whitegrid")
    paths = []

    # --- Univariate ---------------------------------------------------------
    fig, axes = plt.subplots(1, 3, figsize=(15, 4))
    for ax, c in zip(axes, num_cols):
        sns.histplot(df[c], kde=True, ax=ax, color="#4C72B0")
        ax.set_title(f"Distribution of {c}")
    paths.append(_save(fig, plot_dir / "01_univariate_numeric_hist.png"))

    fig, axes = plt.subplots(1, 3, figsize=(15, 4))
    for ax, c in zip(axes, [TARGET, "Contract", "InternetService"]):
        sns.countplot(x=df[c], ax=ax, hue=df[c], palette="Set2", legend=False)
        ax.set_title(f"Count of {c}")
    paths.append(_save(fig, plot_dir / "02_univariate_categorical_counts.png"))

    fig, axes = plt.subplots(1, 3, figsize=(15, 4))
    for ax, c in zip(axes, num_cols):
        sns.boxplot(y=df[c], ax=ax, color="#55A868")
        ax.set_title(f"Boxplot of {c}")
    paths.append(_save(fig, plot_dir / "03_univariate_boxplots.png"))

    # --- Bivariate ----------------------------------------------------------
    fig, ax = plt.subplots(figsize=(6, 5))
    sns.heatmap(res["pearson"], annot=True, cmap="coolwarm", vmin=-1, vmax=1, ax=ax)
    ax.set_title("Pearson Correlation (numeric)")
    paths.append(_save(fig, plot_dir / "04_bivariate_correlation_heatmap.png"))

    fig, axes = plt.subplots(1, 3, figsize=(15, 4))
    for ax, c in zip(axes, num_cols):
        sns.boxplot(x=df[TARGET], y=df[c], ax=ax, hue=df[TARGET], palette="Set1", legend=False)
        ax.set_title(f"{c} by Churn")
    paths.append(_save(fig, plot_dir / "05_bivariate_numeric_by_churn.png"))

    fig, axes = plt.subplots(1, 3, figsize=(16, 4))
    for ax, c in zip(axes, ["Contract", "PaymentMethod", "InternetService"]):
        rate = df.groupby(c)[TARGET].apply(lambda s: (s == "Yes").mean() * 100).sort_values()
        rate.plot(kind="barh", ax=ax, color="#C44E52")
        ax.set_xlabel("Churn rate (%)")
        ax.set_title(f"Churn rate by {c}")
    paths.append(_save(fig, plot_dir / "06_bivariate_churn_rate_by_category.png"))

    fig, ax = plt.subplots(figsize=(7, 5))
    sns.scatterplot(data=df.sample(2000, random_state=1), x="tenure", y="MonthlyCharges",
                    hue=TARGET, alpha=0.6, ax=ax, palette="Set1")
    ax.set_title("Tenure vs MonthlyCharges (coloured by Churn)")
    paths.append(_save(fig, plot_dir / "07_bivariate_scatter_tenure_charges.png"))

    fig, axes = plt.subplots(1, 2, figsize=(12, 4))
    res["churn_by_tenure_bin"]["churn_rate_pct"].plot(kind="bar", ax=axes[0], color="#8172B2")
    axes[0].set_title("Churn rate by tenure bin")
    res["churn_by_charges_bin"]["churn_rate_pct"].plot(kind="bar", ax=axes[1], color="#CCB974")
    axes[1].set_title("Churn rate by monthly-charges bin")
    for ax in axes:
        ax.set_ylabel("Churn rate (%)")
        ax.tick_params(axis="x", rotation=0)
    paths.append(_save(fig, plot_dir / "08_binning_churn_rate.png"))

    fig, ax = plt.subplots(figsize=(8, 6))
    top = res["feature_importance"].head(15).iloc[::-1]
    ax.barh(top["feature"], top["rf_importance"], color="#64B5CD")
    ax.set_title("Top 15 Feature Importances (Random Forest)")
    paths.append(_save(fig, plot_dir / "09_feature_importance.png"))

    fig, ax = plt.subplots(figsize=(7, 6))
    cv = res["cat_vs_target"].iloc[::-1]
    ax.barh(cv["feature"], cv["cramers_v"], color="#DD8452")
    ax.set_title("Categorical association with Churn (Cramér's V)")
    paths.append(_save(fig, plot_dir / "10_cramers_v.png"))

    return paths
