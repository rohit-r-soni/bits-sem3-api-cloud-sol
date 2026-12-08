# Demo Video Script — AIMLCZG549 Assignment I
**Target length:** ~7 minutes · **Format:** screen recording + voice-over · **Presenters:** split by section (S1–S4 = member 1–4; adjust to your group)

---

## Before you hit record (10 min setup)

- [ ] **Scheduler running** — either in this Claude session, or in your own Terminal:
      `cd assignment1 && .venv/bin/python src/flow.py` (leave this terminal visible for Scene 4)
- [ ] At least **8–10 completed runs** visible in Prefect Cloud (≈ 20 min after start)
- [ ] **Postman**: collection imported, `apiKey` set, requests 01→11 run once so IDs are chained
- [ ] **Hide secrets**: in Postman, the Variables tab shows the API key; *do not open it on camera*.
      Don't open Prefect → API Keys page. Don't run `prefect config view` on camera.
- [ ] Pre-open tabs/windows, in this order:
  1. Report `.docx` (scrolled to the architecture diagram, page 3)
  2. VS Code / editor with `src/steps.py`, `src/flow.py`, `src/api_details.py`
  3. Finder at `assignment1/outputs/plots/`
  4. Prefect Cloud → **Deployments** → `churn-eda-every-2-min`
  5. Prefect Cloud → **Runs**
  6. Prefect Cloud → **Artifacts**
  7. Terminal (in `assignment1/`), font size ≥ 16
  8. Postman
- [ ] Zoom browser to 110–125 %, editor font ≥ 16, turn on Do Not Disturb
- [ ] Recorder: QuickTime (File → New Screen Recording) or OBS, 1080p, mic checked
- [ ] Note the clock: start Scene 4 ~30 s before an even minute (e.g. 10:41:30) so a run fires live

---

## Scene 1 — Introduction (0:00 – 0:30) · S1
**Screen:** Report cover page

> "Hello, we are Group **[ID]** — **[names]**. This is our Assignment 1 for API-driven Cloud Native Solutions.
> We built a cloud-based data pipeline for **telecom customer churn**: it ingests a public dataset, pre-processes it,
> runs exploratory data analysis **automatically every two minutes on Prefect Cloud**, and we retrieve the
> application's details through **Prefect Cloud's built-in REST API**, tested in **Postman**."

---

## Scene 2 — Business problem & architecture (0:30 – 1:15) · S1
**Screen:** Report page 3 — architecture diagram

> "The business problem: a telecom operator loses revenue whenever a customer cancels. We want to know
> **who is likely to churn and why**, so the retention team can act early.
>
> Architecture, left to right: the public **Telco Customer Churn** dataset — 7,043 customers, 21 columns —
> is read on every run. Our pipeline is a **Prefect flow with four tasks**: ingest, pre-process, EDA, and publish a report.
> A **Prefect Cloud deployment** schedules it with the cron `*/2 * * * *`. Every log line, state and artifact goes to
> the **Prefect Cloud dashboard**, and everything is also available over the **REST API**, which we call from Postman and Python."

---

## Scene 3 — Ingestion, pre-processing & EDA (1:15 – 3:00) · S2
**Screen:** Editor → `src/steps.py`

**[1:15]** Scroll to `ingest()`
> "Ingestion reads the CSV directly from the public URL, with a local copy as fallback."

**[1:25]** Scroll to `preprocess()`
> "Pre-processing displays the data types — and here we found a hidden issue: **TotalCharges is stored as text**.
> After converting it, we found **11 missing values**, all for brand-new customers, and imputed them with the **median**.
> We then compute summary statistics and apply **Min-Max normalization** to the numeric columns."

**[1:50]** Scroll to `eda()`
> "The EDA computes **Pearson correlation** between numeric features, **point-biserial correlation** of numeric features
> with churn, and **chi-square with Cramér's V** for categorical features. We **bin** tenure and monthly charges,
> **encode** the data — label encoding for binary columns, one-hot for the rest, giving 40 features — and measure
> **feature importance** with a Random Forest and mutual information."

**[2:15]** Switch to Finder → `outputs/plots/`, open with Quick Look (spacebar), arrow through:
- `06_bivariate_churn_rate_by_category.png`
> "Month-to-month contracts churn at about 43% versus 3% for two-year contracts; fiber-optic and electronic-check customers churn the most."
- `08_binning_churn_rate.png`
> "Binning shows churn is 47% in the first year and below 10% after four years."
- `04_bivariate_correlation_heatmap.png`
> "Tenure and TotalCharges are strongly correlated, 0.83."
- `09_feature_importance.png`
> "The top features are tenure, month-to-month contract and total charges. Overall churn rate is **26.5%**."

---

## Scene 4 — DataOps on Prefect Cloud (3:00 – 5:00) · S3
**Screen:** Editor → `src/flow.py`

**[3:00]**
> "To automate this, each step is a **Prefect task** inside one **flow**. Tasks log through Prefect's run logger and
> publish tables and a markdown report as **artifacts**. At the bottom, `serve()` registers the deployment with a
> **cron schedule of every two minutes**."

**[3:20]** Switch to Terminal running the scheduler
> "This worker polls Prefect Cloud for scheduled runs — you can see each run's task logs here."

**[3:30]** Browser → Prefect **Deployments → churn-eda-every-2-min**
> "In Prefect Cloud, the deployment is **Ready**, with the schedule **every 2 minutes**, and our tags."

**[3:45]** Browser → **Runs** page
> "The run history shows a completed run **every two minutes** — all green, no failures."
*(If the clock is at an even minute, point out the new run appearing as Running → Completed.)*

**[4:05]** Click the latest run → **graph / timeline**
> "Inside a run we see the four tasks executing in sequence — ingest, pre-process, EDA, report — each with its duration."

**[4:20]** **Logs** tab
> "All activity is logged centrally: rows ingested, values imputed, correlation tables, feature importance, churn rate."

**[4:40]** **Artifacts** tab (or the Artifacts page) → open `pipeline-run-report`, then `feature-importance`
> "Each run also publishes artifacts — this run report and the summary tables — so the dashboard shows the analysis results, not just the status."

---

## Scene 5 — API access & testing (5:00 – 6:45) · S4
**Screen:** Editor → `src/api_details.py` (5 s), then Terminal

**[5:00]**
> "For sub-objective 2 we use **Prefect Cloud's built-in REST API**. Authentication is a Bearer API key read from the Prefect profile — no secrets in code."

**[5:10]** Terminal: `.venv/bin/python src/api_details.py` — scroll slowly
> "This script retrieves eight application details: the **flow**, the **deployment** and its status, the **schedule**,
> **recent runs** with duration, **run counts**, the **tasks** of the latest run, its **logs**, and the latest **artifact** —
> all returning **HTTP 200**. At the end it checks error handling: **401** for an invalid key, **404** for an unknown deployment,
> and **422** for an invalid request body."

**[5:40]** Postman → **02 Get Deployment by name** → Send
> "In Postman, the same API: GET deployment by name — **200 OK**, status READY, and the test results pass."

**[5:55]** **03 Get Deployment Schedules** → Send
> "The schedule endpoint confirms cron `*/2 * * * *`."

**[6:05]** **04 List Recent Flow Runs** → Send (show request body + response)
> "This POST filter returns recent runs with state, start time and duration. Test scripts store the run ID for the next requests."

**[6:15]** **06 Task Runs** → Send, then **07 Logs** → Send
> "Task runs of the latest run — four tasks, all completed — and its logs."

**[6:25]** **09**, **10**, **11** → Send each, pause on status
> "Negative tests: invalid key gives **401 Unauthorized**, unknown deployment **404 Not Found**, bad body **422**."

**[6:35]** Collection → **Run** → Run collection → results screen
> "Running the whole collection: all 11 requests and their tests pass."

---

## Scene 6 — Wrap-up (6:45 – 7:15) · S1 (or all)
**Screen:** Prefect Runs page (or report conclusion)

> "To summarize: we built an automated cloud data pipeline that ingests, cleans and analyses churn data every two minutes,
> with logs and results on the Prefect Cloud dashboard, and we accessed the application's flow, deployment, schedule, runs,
> tasks, logs and artifacts through the built-in REST API, verified in Postman with the correct status codes.
> Key insight: contract type, tenure and support services drive churn. Thank you."

---

## After recording
1. Trim start/end (QuickTime: Edit → Trim).
2. Upload to the shared Google Drive → Share → "Anyone with the link: Viewer" (or the course's required setting).
3. Paste the link on the report cover page.
4. Pause the deployment in Prefect Cloud (Deployments → toggle off) once recording and screenshots are done, and stop the scheduler process.

## If something goes wrong on camera
| Problem | Fix |
|---|---|
| No new run appears | Deployment page → **Run → Quick run** triggers one immediately |
| Postman 401 on valid requests | `apiKey` variable empty or wrong — fix off-camera, re-record that scene |
| 404 on request 03/06/07 | Run 02 and 04 first (they store the IDs) |
| Scheduler terminal closed | `cd assignment1 && .venv/bin/python src/flow.py` |
