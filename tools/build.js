// Builds the Assignment 1 report (.docx) from data.json + plots.
// usage: node build.js <projectRoot> <data.json> <out.docx>
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell,
  WidthType, ShadingType, BorderStyle, ImageRun, PageBreak, LevelFormat, TableOfContents,
  Footer, PageNumber, Header,
} = require("docx");

const [ROOT, DATA, OUT] = process.argv.slice(2);
const D = JSON.parse(fs.readFileSync(DATA, "utf8"));
const PLOTS = path.join(ROOT, "outputs", "plots");
const CONTENT_W = 9026; // A4 width 11906 - 2 x 1440 margins
const FONT = "Arial";

// ------------------------------------------------------------------ helpers --
function runs(text, base = {}) {
  // supports **bold** and `code`
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((p) => {
    if (p.startsWith("**")) return new TextRun({ text: p.slice(2, -2), bold: true, ...base });
    if (p.startsWith("`")) return new TextRun({ text: p.slice(1, -1), font: "Courier New", size: 19, ...base });
    return new TextRun({ text: p, ...base });
  });
}
const P = (t, o = {}) => new Paragraph({ children: runs(t), spacing: { after: 120, line: 276 }, ...o });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const B = (t, level = 0) => new Paragraph({ numbering: { reference: "bullets", level }, children: runs(t), spacing: { after: 60 } });
const N = (t) => new Paragraph({ numbering: { reference: "numbers", level: 0 }, children: runs(t), spacing: { after: 60 } });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });
let figNo = 0, tblNo = 0;
const caption = (t, kind = "Figure") => new Paragraph({
  alignment: AlignmentType.CENTER, spacing: { before: 60, after: 200 },
  children: [new TextRun({ text: `${kind} ${kind === "Figure" ? ++figNo : ++tblNo}: ${t}`, italics: true, size: 18, color: "555555" })],
});

const border = { style: BorderStyle.SINGLE, size: 4, color: "B7C3D0" };
const borders = { top: border, bottom: border, left: border, right: border };
function table(cols, rows, widths) {
  const n = cols.length;
  widths = widths || Array(n).fill(Math.floor(CONTENT_W / n));
  const total = widths.reduce((a, b) => a + b, 0);
  const cell = (txt, i, head) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA },
    shading: head ? { fill: "1F4E79", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ children: runs(String(txt), { size: 18, ...(head ? { bold: true, color: "FFFFFF" } : {}) }) })],
  });
  return new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: cols.map((c, i) => cell(c, i, true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, i, false)) })),
    ],
  });
}
const T = (obj, widths) => table(obj.cols, obj.rows, widths);

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), data: b };
}
function img(name, widthPx = 600) {
  const { w, h, data } = pngSize(path.join(PLOTS, name));
  return new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 120 },
    children: [new ImageRun({ type: "png", data, transformation: { width: widthPx, height: Math.round((widthPx * h) / w) },
      altText: { title: name, description: name, name } })],
  });
}
function shot(text) {
  // highlighted placeholder for a screenshot the team must paste in
  return new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 160, after: 160 },
    border: { top: { style: BorderStyle.DASHED, size: 8, color: "C00000", space: 8 }, bottom: { style: BorderStyle.DASHED, size: 8, color: "C00000", space: 8 },
      left: { style: BorderStyle.DASHED, size: 8, color: "C00000", space: 8 }, right: { style: BorderStyle.DASHED, size: 8, color: "C00000", space: 8 } },
    shading: { fill: "FFF2CC", type: ShadingType.CLEAR, color: "auto" },
    children: [new TextRun({ text: "[ INSERT SCREENSHOT ]  ", bold: true, color: "C00000" }), new TextRun({ text, color: "7F6000" })],
  });
}
function todo(text) {
  return new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: `[TODO: ${text}]`, bold: true, color: "C00000", highlight: "yellow" })] });
}
function code(text) {
  return text.split("\n").map((line, i, arr) => new Paragraph({
    shading: { fill: "F3F4F6", type: ShadingType.CLEAR, color: "auto" },
    spacing: { before: i === 0 ? 80 : 0, after: i === arr.length - 1 ? 160 : 0 },
    children: [new TextRun({ text: line || " ", font: "Courier New", size: 17 })],
  }));
}

// --------------------------------------------------------------- data prep --
const api = D.api;
const dep = api["02_deployment_by_name"].response;
const flow = api["01_flows_filter"].response[0];
const sched = api["03_deployment_schedules"].response[0];
const runsList = api["04_flow_runs_filter"].response;
const tasks = api["06_task_runs_filter"].response;
const art = api["08_artifact_latest"].response;
const cnt = (k) => api[k].response;
const r2 = (x) => Number(x).toFixed(2);
const ts = (s) => String(s).replace("T", " ").slice(0, 19) + " UTC";

// ----------------------------------------------------------------- content --
const C = [];

// Cover --------------------------------------------------------------------
C.push(
  new Paragraph({ spacing: { before: 1800 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "AIMLCZG549 — API-driven Cloud Native Solutions", size: 28, color: "1F4E79", bold: true })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200 }, children: [new TextRun({ text: "Assignment I", size: 44, bold: true })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 600 }, children: [new TextRun({ text: "Cloud-based Data Pipeline & API Access for Telecom Customer Churn Analysis", size: 28 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Group ID: ", bold: true, size: 26 }), new TextRun({ text: "[GROUP ID]", size: 26, color: "C00000", highlight: "yellow" })] }),
  new Paragraph({ spacing: { before: 400 } }),
  table(["#", "Name", "BITS ID", "Email"], [
    ["1", "[Member 1 name]", "[ID]", "[email]"], ["2", "[Member 2 name]", "[ID]", "[email]"],
    ["3", "[Member 3 name]", "[ID]", "[email]"], ["4", "[Member 4 name]", "[ID]", "[email]"],
  ], [600, 3200, 2200, 3026]),
  new Paragraph({ spacing: { before: 600 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Tech stack: Python 3.12 · pandas · scikit-learn · seaborn · Prefect Cloud 3 · Postman", size: 20, color: "555555" })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Demo video: [Google Drive link]", size: 20, color: "C00000" })] }),
  pageBreak(),
  new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Table of Contents")] }),
  new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-2" }),
  new Paragraph({ children: [new TextRun({ text: "(Right-click the table above → Update Field if page numbers are not shown.)", italics: true, size: 16, color: "888888" })] }),
  pageBreak(),
);

// 1. Introduction ------------------------------------------------------------
C.push(
  H1("1. Introduction and Objective"),
  P("The objective of this assignment is to build a **cloud-based data science application** that (1) implements an automated data pipeline covering data ingestion, pre-processing, exploratory data analysis (EDA) and monitoring, and (2) exposes the application's operational details through **built-in APIs** that are tested with an API client."),
  P("We chose **telecom customer churn** as the business problem and implemented the pipeline in Python, orchestrated by **Prefect Cloud**. Prefect provides the scheduler (every 2 minutes), central logging, a cloud dashboard, and a REST API through which flows, deployments, runs, tasks, logs and artifacts can be retrieved."),
  H2("1.1 Solution Architecture"),
  img("00_architecture.png", 610),
  caption("Solution architecture"),
  table(["Component", "Technology", "Role"], [
    ["Data source", "IBM / Kaggle Telco Customer Churn CSV (public URL)", "Raw data, ingested on every run"],
    ["Pipeline code", "Python 3.12, pandas, scikit-learn, scipy, seaborn", "Pre-processing (1.3) and EDA (1.4) logic — `src/steps.py`"],
    ["Orchestration", "Prefect 3 flow + 4 tasks — `src/flow.py`", "Workflow, retries, logging, artifacts"],
    ["Scheduler", "Prefect Cloud deployment, cron `*/2 * * * *`", "Runs the pipeline every 2 minutes"],
    ["Dashboard", "Prefect Cloud UI", "Run history, task graph, logs, artifacts"],
    ["API", "Prefect Cloud REST API (Bearer API key)", "Retrieve application details"],
    ["API testing", "Postman collection + `src/api_details.py`", "Requests, responses, status-code tests"],
  ], [1900, 3500, 3626]),
  caption("Components of the solution", "Table"),
  pageBreak(),
);

// 2. Sub-objective 1 ----------------------------------------------------------
const fi = D.fi;
C.push(
  H1("2. Sub-Objective 1: Data Pipeline"),
  H2("2.1 Business Understanding"),
  P("A telecom operator loses recurring revenue every time a subscriber cancels service (\"churns\"). Acquiring a new customer typically costs several times more than retaining an existing one, so the business wants to **identify which customers are likely to churn and why**, so that retention teams can target them with offers (contract upgrades, tech-support bundles, payment-method nudges) before they leave."),
  table(["Aspect", "Description"], [
    ["Problem type", "Binary classification — target `Churn` (Yes / No)"],
    ["Unit of analysis", "One row per customer"],
    ["Business goal", "Reduce churn; prioritise high-risk, high-value customers for retention campaigns"],
    ["Analytics goal", "Find the drivers of churn and produce clean, encoded, normalized data ready for modelling"],
    ["Key questions", "What is the churn rate? Which attributes and segments are most associated with churn? Which features matter most?"],
  ], [2200, 6826]),
  caption("Business problem definition", "Table"),

  H2("2.2 Data Ingestion"),
  P("We used the **Telco Customer Churn** dataset published by IBM (also available on Kaggle as `blastchar/telco-customer-churn`). It has enough records and a healthy mix of numeric and categorical attributes for a meaningful experiment."),
  table(["Item", "Value"], [
    ["Source URL", "https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv"],
    ["Records", "7,043 customers"],
    ["Columns", "21 (1 identifier, 1 target, 3 numeric, 16 categorical)"],
    ["Ingestion", "`pandas.read_csv` from the public URL on every pipeline run (Prefect task `ingest-data`, 2 retries); local cached copy used as fallback"],
  ], [2000, 7026]),
  caption("Dataset summary", "Table"),
  P("Column groups: **Demographics** (gender, SeniorCitizen, Partner, Dependents); **Account** (tenure, Contract, PaperlessBilling, PaymentMethod, MonthlyCharges, TotalCharges); **Services** (PhoneService, MultipleLines, InternetService, OnlineSecurity, OnlineBackup, DeviceProtection, TechSupport, StreamingTV, StreamingMovies); **Target** (Churn)."),
  ...code(`def ingest(log, url=DATA_URL):
    try:
        df = pd.read_csv(url)
        log.info(f"Ingested {len(df)} rows x {df.shape[1]} cols from public URL")
    except Exception as exc:
        log.warning(f"URL ingest failed ({exc}); using local file")
        df = pd.read_csv(LOCAL_CSV)
    return df`),

  H2("2.3 Data Pre-processing"),
  H3("Data types"),
  P("The raw data types revealed an important quality issue: `TotalCharges` is stored as **text** even though it is a monetary amount, and `SeniorCitizen` is stored as an integer (0/1) although it is categorical."),
  T({ cols: ["Column", "Raw dtype"], rows: D.dtypes_raw.rows }, [4513, 4513]),
  caption("Data types of the raw dataset", "Table"),
  H3("Missing values and imputation"),
  P(`After converting \`TotalCharges\` to numeric (blank strings → NaN), **${D.missing.rows[0][1]} missing values** (${D.missing.rows[0][2]}%) were found. All belong to customers with tenure = 0 (new customers not yet billed). Numeric missing values were imputed with the **median** (${r2(D.imputed.TotalCharges.median_used)}), which is robust to the strong right skew of this column. After imputation the dataset has **0 missing values**.`),
  T({ cols: ["Column", "Missing", "% of rows"], rows: D.missing.rows }, [3000, 3000, 3026]),
  caption("Missing values before imputation", "Table"),
  H3("Summary statistics"),
  T({ cols: ["Feature", "Count", "Mean", "Std", "Min", "25%", "50%", "75%", "Max"], rows: D.summary_numeric.rows },
    [1626, 900, 900, 900, 900, 950, 950, 950, 950]),
  caption("Summary statistics — numeric features (after imputation)", "Table"),
  T({ cols: ["Feature", "Count", "Unique", "Most frequent", "Frequency"], rows: D.summary_categorical.rows }, [2200, 1400, 1400, 2400, 1626]),
  caption("Summary statistics — categorical features (first 8)", "Table"),
  H3("Normalization"),
  P("Numeric features were scaled to the range [0, 1] with **Min-Max normalization** (`sklearn.preprocessing.MinMaxScaler`) so that features with large ranges (TotalCharges up to 8,684) do not dominate distance- or gradient-based models."),
  T({ cols: ["Feature", "Min", "Max", "Mean (scaled)"], rows: D.normalized.rows }, [3026, 2000, 2000, 2000]),
  caption("Numeric features after Min-Max normalization", "Table"),
  pageBreak(),

  H2("2.4 Exploratory Data Analysis"),
  P(`The overall churn rate is **${D.churn_rate}%** — roughly 1 in 4 customers left, giving a moderately imbalanced target (about 1 : 2.8).`),
  H3("Univariate analysis"),
  img("01_univariate_numeric_hist.png", 610), caption("Distributions of numeric features"),
  P("`tenure` is bimodal (many very new and many very long-standing customers); `MonthlyCharges` has a spike at low-cost plans (~$20, phone-only); `TotalCharges` is strongly right-skewed."),
  img("02_univariate_categorical_counts.png", 610), caption("Counts of Churn, Contract and InternetService"),
  img("03_univariate_boxplots.png", 610), caption("Box plots of numeric features (no extreme outliers)"),

  H3("Correlation analysis (numeric ↔ numeric)"),
  T({ cols: D.pearson.cols, rows: D.pearson.rows }, [2726, 2100, 2100, 2100]),
  caption("Pearson correlation coefficients", "Table"),
  img("04_bivariate_correlation_heatmap.png", 360), caption("Correlation heatmap"),
  P("`tenure` and `TotalCharges` are highly correlated (r = 0.83) — expected, as TotalCharges ≈ tenure × MonthlyCharges. One of the two could be dropped for linear models to avoid multicollinearity."),

  H3("Correlation with the target (numeric ↔ categorical)"),
  P("The point-biserial correlation measures the association between each numeric feature and the binary target."),
  T({ cols: ["Feature", "Point-biserial r", "p-value"], rows: D.num_vs_target.rows }, [3026, 3000, 3000]),
  caption("Numeric features vs Churn", "Table"),
  img("05_bivariate_numeric_by_churn.png", 610), caption("Numeric features split by Churn"),
  P("Churners have **much shorter tenure** and **higher monthly charges**; tenure is the strongest numeric signal (r = −0.35)."),

  H3("Association between categorical features and the target (categorical ↔ categorical)"),
  P("For categorical features we used the **chi-square test of independence** and **Cramér's V** (0 = no association, 1 = perfect association)."),
  T({ cols: ["Feature", "Cramér's V", "Chi-square p-value"], rows: D.cat_vs_target.rows }, [3026, 3000, 3000]),
  caption("Categorical features vs Churn", "Table"),
  img("10_cramers_v.png", 430), caption("Cramér's V of categorical features with Churn"),
  img("06_bivariate_churn_rate_by_category.png", 610), caption("Churn rate by Contract, PaymentMethod and InternetService"),
  img("07_bivariate_scatter_tenure_charges.png", 420), caption("Tenure vs MonthlyCharges coloured by Churn"),

  H3("Binning"),
  P("`tenure` was binned into business-meaningful bands (0–12, 13–24, 25–48, 49–72 months) and `MonthlyCharges` into quartiles. Binning makes the non-linear relationship with churn obvious."),
  table(["Tenure bin", "Churn rate %"], D.tenure_bin.rows, [4513, 4513]),
  caption("Churn rate by tenure bin", "Table"),
  table(["Monthly-charges bin (quartile)", "Churn rate %"], D.charges_bin.rows, [4513, 4513]),
  caption("Churn rate by monthly-charges bin", "Table"),
  img("08_binning_churn_rate.png", 560), caption("Churn rate by binned tenure and monthly charges"),

  H3("Encoding"),
  P(`Binary Yes/No-type columns were **label-encoded** to 0/1 (${D.encoding.label_encoded.join(", ")}). Multi-class columns were **one-hot encoded** (${D.encoding.one_hot_encoded.join(", ")}). This produced **${D.encoding.n_features_after} model-ready features**.`),

  H3("Feature importance"),
  P("Feature importance was assessed with two complementary methods: **Random Forest** impurity-based importance (200 trees, max depth 8) and **mutual information** with the target."),
  T({ cols: ["Feature", "RF importance", "Mutual information"], rows: fi.rows }, [4026, 2500, 2500]),
  caption("Top 10 features", "Table"),
  img("09_feature_importance.png", 470), caption("Top 15 features by Random Forest importance"),

  H3("Key EDA insights"),
  B("**Contract type is the strongest driver**: month-to-month customers churn at ~43% vs ~11% (one-year) and ~3% (two-year)."),
  B("**Early tenure is the riskiest period**: 47% churn in the first 12 months vs 9.5% after 4 years."),
  B("**Fiber-optic** internet users and **electronic-check** payers churn at 42–45%."),
  B("Customers **without OnlineSecurity or TechSupport** churn far more — bundling these services is a retention lever."),
  B("Demographics such as gender and PhoneService have almost no association with churn (Cramér's V ≈ 0)."),
  pageBreak(),

  H2("2.5 DataOps: Automated, Scheduled and Monitored Pipeline"),
  P("Steps 2.3 and 2.4 are automated as a **Prefect flow** (`telco-churn-data-pipeline`) composed of four tasks. A Prefect Cloud **deployment** (`churn-eda-every-2-min`) triggers the flow every **2 minutes** using the cron expression `*/2 * * * *`. Every task logs through Prefect's run logger, so all activity is stored centrally and visible in the Prefect Cloud dashboard. Each run also publishes **artifacts** (tables and a markdown run report) to the dashboard."),
  table(["Task", "Activities (assignment step)", "Artifacts published"], [
    ["ingest-data", "Read CSV from public URL (1.2); retries=2", "—"],
    ["preprocess-data", "Data types, missing values, median imputation, summary statistics, Min-Max normalization (1.3)", "summary-statistics, data-types, missing-values, normalized-data"],
    ["exploratory-data-analysis", "Pearson / point-biserial / Cramér's V, binning, encoding, feature importance, 10 charts (1.4)", "correlation-matrix, categorical-association, feature-importance"],
    ["publish-run-report", "Builds per-run summary (rows, churn rate, top feature, duration)", "pipeline-run-report (markdown)"],
  ], [2100, 4226, 2700]),
  caption("Prefect tasks in the pipeline", "Table"),
  ...code(`@flow(name="telco-churn-data-pipeline", log_prints=True)
def churn_pipeline():
    raw = ingest_task()
    pre = preprocess_task(raw)
    res = eda_task(pre)
    return report_task(pre, res, started)

churn_pipeline.serve(name="churn-eda-every-2-min",
                     cron="*/2 * * * *",
                     tags=["bits", "aimlczg549", "dataops"])`),
  P("**Execution model.** `flow.serve()` registers the deployment in Prefect Cloud and starts a lightweight worker process that polls Prefect Cloud for scheduled runs. Prefect Cloud owns the schedule, state tracking, logs, artifacts and dashboard; the worker executes the Python code."),
  H3("Cloud dashboard screenshots"),
  shot("Prefect Cloud → Runs page showing flow runs every 2 minutes, all Completed"),
  caption("Prefect Cloud run history (every 2 minutes)"),
  shot("Prefect Cloud → Deployments → churn-eda-every-2-min (schedule */2 * * * *, status Ready)"),
  caption("Deployment with 2-minute schedule"),
  shot("A flow run → task graph/timeline showing ingest → preprocess → EDA → report"),
  caption("Task graph of a flow run"),
  shot("A flow run → Logs tab (rows ingested, values imputed, correlations, churn rate)"),
  caption("Activity logs of a flow run"),
  shot("Artifacts page → pipeline-run-report and summary-statistics / feature-importance tables"),
  caption("Artifacts published by the pipeline"),
  shot("Prefect Cloud Dashboard (overall run activity / success rate)"),
  caption("Prefect Cloud dashboard"),
  pageBreak(),
);

// 3. Sub-objective 2 -----------------------------------------------------------
C.push(
  H1("3. Sub-Objective 2: API Access"),
  H2("3.1 Retrieving Application Details with Built-in APIs"),
  P("Prefect Cloud exposes a built-in **REST API** for every object in the workspace. All requests are sent over HTTPS with a Bearer API key."),
  table(["Item", "Value"], [
    ["Base URL", "https://api.prefect.cloud/api/accounts/{account_id}/workspaces/{workspace_id}"],
    ["Authentication", "Header `Authorization: Bearer <PREFECT_API_KEY>`"],
    ["Format", "JSON request and response bodies (`Content-Type: application/json`)"],
    ["Clients used", "Postman (collection with 11 requests + tests) and Python `requests` (`src/api_details.py`)"],
  ], [2000, 7026]),
  caption("Prefect Cloud API access", "Table"),
  table(["#", "Method", "Endpoint", "Application detail retrieved"], [
    ["1", "POST", "/flows/filter", "Flow (pipeline) name, ID, created time"],
    ["2", "GET", "/deployments/name/{flow}/{deployment}", "Deployment status, paused flag, tags, entrypoint"],
    ["3", "GET", "/deployments/{id}/schedules", "Schedule (cron, active)"],
    ["4", "POST", "/flow_runs/filter", "Recent runs: name, state, start time, duration"],
    ["5", "POST", "/flow_runs/count", "Number of completed / failed / scheduled runs"],
    ["6", "POST", "/task_runs/filter", "Tasks of a run with state and duration"],
    ["7", "POST", "/logs/filter", "Activity logs of a run"],
    ["8", "GET", "/artifacts/{key}/latest", "Latest run report published by the pipeline"],
  ], [500, 900, 3500, 4126]),
  caption("Built-in API endpoints used", "Table"),

  H2("3.2 Application Details Retrieved via APIs"),
  P("The following details were retrieved live from Prefect Cloud via the API:"),
  table(["Detail", "Value (from API response)"], [
    ["Flow name / ID", `${flow.name} / ${flow.id}`],
    ["Deployment", `${dep.name} — status **${dep.status}**, paused: ${dep.paused}`],
    ["Deployment tags", (dep.tags || []).join(", ")],
    ["Entrypoint", dep.entrypoint],
    ["Schedule", `cron \`${sched.schedule.cron}\`, active: ${sched.active}`],
    ["Completed / failed runs", `${cnt("05_count_completed")} completed, ${cnt("05_count_failed")} failed (at time of capture)`],
    ["Upcoming scheduled runs", `${cnt("05_count_scheduled")}`],
    ["Latest run", `${runsList[0].name} — ${runsList[0].state_name}, started ${ts(runsList[0].start_time)}, ${r2(runsList[0].total_run_time)} s`],
    ["Artifact", `${art.key} (${art.type}), created ${ts(art.created)}`],
  ], [2600, 6426]),
  caption("Application details retrieved via the Prefect Cloud API", "Table"),
  table(["Run name", "State", "Start time", "Duration (s)"],
    runsList.slice(0, 8).map((r) => [r.name, r.state_name, ts(r.start_time), r2(r.total_run_time)]), [2600, 1600, 3026, 1800]),
  caption("Recent flow runs (POST /flow_runs/filter)", "Table"),
  table(["Task run", "State", "Duration (s)"], tasks.map((t) => [t.name, t.state_name, r2(t.total_run_time)]), [4526, 2250, 2250]),
  caption(`Task runs of flow run '${runsList[0].name}' (POST /task_runs/filter)`, "Table"),
  shot("Terminal output of `python src/api_details.py` showing the retrieved details"),
  caption("Application details displayed by the Python API client"),

  H2("3.3 API Testing and Documentation (Postman)"),
  P("All APIs were tested with **Postman**. The collection `postman/prefect_cloud_api.postman_collection.json` uses collection variables (`accountId`, `workspaceId`, `apiKey`) and Bearer authentication. Each request carries test scripts that assert the **HTTP status code** and the response content; IDs returned by one request (deployment ID, flow run ID) are stored and chained into later requests. Three negative tests verify error handling."),
  table(["#", "Request", "Expected", "Actual", "Assertions"], [
    ["01", "POST /flows/filter", "200", String(api["01_flows_filter"].status_code), "flow name matches"],
    ["02", "GET /deployments/name/…", "200", String(api["02_deployment_by_name"].status_code), "status READY, not paused"],
    ["03", "GET /deployments/{id}/schedules", "200", String(api["03_deployment_schedules"].status_code), "cron = */2 * * * *"],
    ["04", "POST /flow_runs/filter", "200", String(api["04_flow_runs_filter"].status_code), "≥ 1 run returned"],
    ["05", "POST /flow_runs/count", "200", String(api["05_count_completed"].status_code), "number returned"],
    ["06", "POST /task_runs/filter", "200", String(api["06_task_runs_filter"].status_code), "4 tasks"],
    ["07", "POST /logs/filter", "200", String(api["07_logs_filter"].status_code), "logs returned"],
    ["08", "GET /artifacts/pipeline-run-report/latest", "200", String(api["08_artifact_latest"].status_code), "type = markdown"],
    ["09", "GET /deployments/{id} (invalid key)", "401", String(api["09_unauthorized_401"].status_code), "auth enforced"],
    ["10", "GET /deployments/{unknown id}", "404", String(api["10_not_found_404"].status_code), "missing resource"],
    ["11", "POST /flow_runs/filter (bad body)", "422", String(api["11_validation_422"].status_code), "validation error"],
  ], [500, 3226, 1100, 1000, 3200]),
  caption("API test cases and HTTP status codes", "Table"),

  H3("Sample request / response 1 — Get deployment (200 OK)"),
  ...code(`GET {{baseUrl}}/accounts/{{accountId}}/workspaces/{{workspaceId}}
    /deployments/name/telco-churn-data-pipeline/churn-eda-every-2-min
Authorization: Bearer {{apiKey}}

HTTP/1.1 200 OK
${JSON.stringify({ id: dep.id, name: dep.name, status: dep.status, paused: dep.paused, tags: dep.tags,
    entrypoint: dep.entrypoint, description: dep.description, created: dep.created, last_polled: dep.last_polled }, null, 2)}`),
  shot("Postman — 02 Get Deployment by name: request, 200 OK, response body, Test Results (PASS)"),
  caption("Postman: get deployment"),

  H3("Sample request / response 2 — List recent flow runs (200 OK)"),
  ...code(`POST {{baseUrl}}/accounts/{{accountId}}/workspaces/{{workspaceId}}/flow_runs/filter
Content-Type: application/json

${JSON.stringify(api["04_flow_runs_filter"].request.body, null, 2)}

HTTP/1.1 200 OK
[
${JSON.stringify((({ name, state_name, start_time, end_time, total_run_time, deployment_id }) => ({ name, state_name, start_time, end_time, total_run_time, deployment_id }))(runsList[0]), null, 2)},
  ...
]`),
  shot("Postman — 04 List Recent Flow Runs: request body, 200 OK, runs in response, Test Results"),
  caption("Postman: list flow runs"),

  H3("Sample request / response 3 — Error handling (401, 404, 422)"),
  ...code(`GET  .../deployments/{id}    Authorization: Bearer pnu_invalid_key
HTTP/1.1 401 Unauthorized
${JSON.stringify(api["09_unauthorized_401"].response)}

GET  .../deployments/00000000-0000-0000-0000-000000000000
HTTP/1.1 404 Not Found
${JSON.stringify(api["10_not_found_404"].response)}

POST .../flow_runs/filter   {"limit": "not-a-number"}
HTTP/1.1 422 Unprocessable Entity
{"exception_message": "Invalid request received.",
 "exception_detail": [{"type": "int_parsing", "loc": ["body","limit"],
   "msg": "Input should be a valid integer, ..."}]}`),
  shot("Postman — 09 Invalid API key → 401 Unauthorized"),
  caption("Postman: 401 Unauthorized"),
  shot("Postman — 10 Unknown deployment → 404 Not Found"),
  caption("Postman: 404 Not Found"),
  shot("Postman — 11 Invalid body → 422 Unprocessable Entity"),
  caption("Postman: 422 validation error"),
  shot("Postman Collection Runner — all 11 requests with passing tests"),
  caption("Postman Collection Runner results"),
  pageBreak(),
);

// 4. Conclusion, contributions, appendix --------------------------------------
C.push(
  H1("4. Challenges and Learnings"),
  B("**Hidden data-quality issue:** `TotalCharges` looked numeric but was stored as text with blank strings; it had to be coerced before imputation."),
  B("**Headless scheduling:** charts are rendered with Matplotlib's non-interactive `Agg` backend so that scheduled runs work without a display."),
  B("**Artifact keys & caching:** Prefect artifact keys must be lowercase with dashes, and task caching was disabled (`NO_CACHE`) because DataFrame inputs change every run."),
  B("**Filter-style APIs:** many Prefect list endpoints are `POST …/filter` with a JSON body rather than `GET` with query parameters."),
  B("**Secrets:** the API key is never stored in code — Python reads it from the Prefect profile and Postman from a collection variable."),

  H1("5. Conclusion"),
  P(`We built an automated, cloud-orchestrated data pipeline for telecom churn analysis. It ingests 7,043 customer records, cleans and normalizes them, and performs a full EDA (correlations, binning, encoding, feature importance, 10 visualisations) every 2 minutes, with all activity logged and visible on the Prefect Cloud dashboard. The analysis shows that contract type, tenure, internet service type, payment method and the absence of security/support services are the main churn drivers (overall churn ${D.churn_rate}%). Application details — flow, deployment, schedule, runs, tasks, logs and artifacts — were retrieved through Prefect Cloud's built-in REST API and verified with Postman, including correct 200, 401, 404 and 422 status codes.`),

  H1("6. Contribution of Group Members"),
  todo("Fill in actual names and responsibilities for each member"),
  table(["Member (Name, BITS ID)", "Contribution", "%"], [
    ["[Member 1]", "Business understanding, dataset selection & ingestion (1.1, 1.2); report editing", "25%"],
    ["[Member 2]", "Data pre-processing & EDA code and visualisations (1.3, 1.4)", "25%"],
    ["[Member 3]", "Prefect flow, deployment, 2-minute schedule, logging & dashboard (1.5)", "25%"],
    ["[Member 4]", "API retrieval script, Postman collection & testing, documentation, demo video (Sub-objective 2)", "25%"],
  ], [2700, 5326, 1000]),
  caption("Contribution of each group member", "Table"),

  pageBreak(),
  H1("Appendix A: Project Structure and How to Run"),
  ...code(`assignment1/
├── data/telco_churn.csv            # cached copy of dataset
├── src/steps.py                    # ingest, preprocess (1.3), eda (1.4)
├── src/flow.py                     # Prefect flow + 2-minute deployment (1.5)
├── src/run_local.py                # one-off local run without Prefect
├── src/api_details.py              # Sub-objective 2: API client
├── postman/prefect_cloud_api.postman_collection.json
├── outputs/plots/*.png             # EDA charts
├── outputs/api/*.json              # raw API responses
└── requirements.txt`),
  ...code(`pip install -r requirements.txt
prefect cloud login                 # authenticate to Prefect Cloud
python src/flow.py --once           # single test run
python src/flow.py                  # deploy + run every 2 minutes
python src/api_details.py           # retrieve application details via API`),
);

// ---------------------------------------------------------------- document --
const doc = new Document({
  creator: "AIMLCZG549 Group", title: "AIMLCZG549 Assignment I",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", run: { font: FONT, size: 44, bold: true }, paragraph: { spacing: { before: 0, after: 200 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 32, bold: true, color: "1F4E79" }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, color: "2E75B6" }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 23, bold: true, color: "404040" }, paragraph: { spacing: { before: 220, after: 100 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } },
                                       { level: 1, format: LevelFormat.BULLET, text: "◦", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1440, hanging: 360 } } } }] },
      { reference: "numbers", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    ],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
    headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "AIMLCZG549 · Assignment I · Group [GROUP ID]", size: 16, color: "888888" })] })] }) },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: 16, color: "888888" })] })] }) },
    children: C,
  }],
});

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log("wrote", OUT, buf.length, "bytes"); });
