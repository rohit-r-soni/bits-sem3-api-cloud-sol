# AIMLCZG549 — API-driven Cloud Native Solutions · Assignment I

**Cloud-based data pipeline + API access for Telecom Customer Churn analysis**

| | |
|---|---|
| **Due** | Thursday **10 Dec 2026, 11:59 PM** (−1 mark per day late, no extensions) |
| **Submission** | `<groupid>.docx` uploaded by **every member** (per portal notice) + demo video on Google Drive |
| **Stack** | Python 3.12 · pandas · scikit-learn · seaborn · **Prefect Cloud 3** · **Postman** |

---

## What this project does

| Assignment step | Where | What it does |
|---|---|---|
| 1.1 Business understanding | `docs/01_business_understanding.md` | Telecom churn: who is likely to leave and why |
| 1.2 Data ingestion | `src/steps.py → ingest()` | Reads IBM/Kaggle Telco Churn CSV (7,043 × 21) from a public URL, local fallback |
| 1.3 Pre-processing | `src/steps.py → preprocess()` | Data types, missing values, median imputation, summary stats, Min-Max normalization |
| 1.4 EDA | `src/steps.py → eda()` | Pearson / point-biserial / Cramér's V, binning, encoding, feature importance, 10 charts |
| 1.5 DataOps | `src/flow.py` | Prefect flow (4 tasks), deployment scheduled **every 2 minutes** (`*/2 * * * *`), logs + artifacts on Prefect Cloud dashboard |
| 3.1–3.2 API access | `src/api_details.py` | Retrieves 8 application details via Prefect Cloud REST API (flow, deployment, schedule, runs, counts, tasks, logs, artifacts) |
| 3.3 API testing | `postman/prefect_cloud_api.postman_collection.json` | 11 requests with tests: 200 / 401 / 404 / 422 |
| Report | `docs/GroupID_Assignment1.docx` | 20-page draft with screenshot placeholders — rebuild via `tools/make_report.sh` |
| Video | `docs/video_script.md` | ~7-min demo script, scene by scene, split across 4 presenters |

```
                    ┌──────────────── Prefect Cloud ────────────────┐
Public CSV ──► Worker (flow.serve) ◄── Deployment (cron */2 * * * *)  │
                 │  ingest → preprocess → eda → report               │
                 └── logs, states, artifacts ──► Dashboard / REST API ◄── Postman / api_details.py
```

---

## Repository layout

```
├── src/
│   ├── steps.py              # 1.2 ingest, 1.3 preprocess, 1.4 eda (plain Python, reusable)
│   ├── flow.py               # 1.5 Prefect flow + 2-minute deployment
│   ├── run_local.py          # one-off local run, no Prefect needed
│   └── api_details.py        # Sub-objective 2: API client (reads key from Prefect profile)
├── postman/
│   └── prefect_cloud_api.postman_collection.json
├── data/telco_churn.csv      # cached copy of the dataset
├── outputs/
│   ├── plots/                # 00_architecture + 10 EDA charts
│   ├── api/                  # raw JSON API responses (for the report)
│   └── *.csv                 # clean / normalized data, feature importance
├── docs/
│   ├── GroupID_Assignment1.docx   # report draft
│   ├── 01_business_understanding.md
│   └── video_script.md
├── tools/                    # report generator (Node + Python)
│   └── make_report.sh
└── requirements.txt
```

---

## Setup (≈ 5 minutes)

### Prerequisites
- **Python 3.10+** (3.12 recommended) and **git**
- **Prefect Cloud** account — free at <https://app.prefect.cloud>
- **Postman** desktop app — for API testing
- **Node.js 18+** — *only* if you want to rebuild the Word report

### 1. Clone and install

```bash
git clone https://github.com/rohit-r-soni/bits-sem3-api-cloud-sol.git
cd bits-sem3-api-cloud-sol

# Option A: uv (fast)
uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements.txt

# Option B: plain pip
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

> **Windows:** use `.venv\Scripts\python` instead of `.venv/bin/python` in every command below.

### 2. Log in to Prefect Cloud

Run this in a **normal interactive terminal** (it opens a browser):

```bash
.venv/bin/prefect cloud login
```
Choose **"Log in with a web browser"** and pick your workspace.

> Non-interactive alternative: create a key in Prefect Cloud (avatar → **API Keys**), then
> `.venv/bin/prefect cloud login --key <pnu_...> --workspace <account-handle>/<workspace>`.
> Never commit the key or paste it into chat/Slack.

**Which workspace?** Either (a) the repo owner invites you to the shared workspace (Prefect Cloud → Settings → Members), or (b) you use your own free workspace — the steps below create everything from scratch in it.

---

## Run & verify

Run each step from the repo root. Expected results are shown so you can confirm everything works.

### Step 1 — Local run (no cloud needed)

```bash
.venv/bin/python src/run_local.py
```
✅ Expect: `Ingested 7043 rows x 21 cols`, `Imputed 11 missing values in 'TotalCharges'`, `Overall churn rate: 26.54%`, and 10 PNGs in `outputs/plots/`.

### Step 2 — Single Prefect flow run

```bash
.venv/bin/python src/flow.py --once
```
✅ Expect four `Task run ... Finished in state Completed()` lines and a final `Flow run ... Finished in state Completed()`. The run appears under **Runs** in Prefect Cloud.

### Step 3 — Start the 2-minute schedule (DataOps 1.5)

```bash
.venv/bin/python src/flow.py
```
✅ Expect `Your flow 'telco-churn-data-pipeline' is being served and polling for scheduled runs!`
A new run starts at every even minute. **Leave this terminal open** — runs stop if it closes or the laptop sleeps.

> ⚠️ Only **one person** should run the scheduler against a given workspace at a time.

Check in Prefect Cloud:
- **Deployments** → `churn-eda-every-2-min` → schedule `*/2 * * * *`, status *Ready*
- **Runs** → one completed run every 2 minutes
- Open a run → task graph, **Logs**, **Artifacts** (`pipeline-run-report`, `summary-statistics`, `feature-importance`, …)

### Step 4 — Retrieve application details via API (3.1, 3.2)

In a second terminal (while the scheduler is running and at least one run has completed):

```bash
.venv/bin/python src/api_details.py
```
✅ Expect `HTTP 200 OK` for sections 1–8 (flow, deployment, schedule, runs, counts, tasks, logs, artifact), then
`HTTP 401 Unauthorized`, `HTTP 404 Not Found`, `HTTP 422` in section 9. Raw JSON is written to `outputs/api/`.

### Step 5 — Postman tests (3.3)

1. Postman → **Import** → `postman/prefect_cloud_api.postman_collection.json`
2. Click the collection → **Variables** tab:
   - `accountId`, `workspaceId` — pre-filled for the owner's workspace. **If you use your own workspace**, copy them from your Prefect Cloud URL: `app.prefect.cloud/account/<accountId>/workspace/<workspaceId>/...`
   - `apiKey` — paste your Prefect API key (avatar → API Keys) in **Current value**, then **Save**
3. Send requests **01 → 11 in order** (02 and 04 store IDs used by later requests).
4. Or right-click the collection → **Run collection** → all 11 tests should pass.

| # | Request | Expected |
|---|---|---|
| 01–08 | flows, deployment, schedules, runs, count, task runs, logs, artifact | **200** |
| 09 | invalid API key | **401** |
| 10 | unknown deployment ID | **404** |
| 11 | invalid request body | **422** |

### Step 6 — Rebuild the report (optional)

Refreshes run counts / API tables in the Word report (needs Node.js 18+):

```bash
bash tools/make_report.sh
```
⚠️ This **regenerates `docs/GroupID_Assignment1.docx` from scratch** — do it *before* pasting screenshots, or work on a renamed copy.

---

## Order for the remaining work

1. **Take the screenshots** (Prefect Cloud and Postman) — the report marks 13 places with yellow `[ INSERT SCREENSHOT ]` boxes.
2. **Rebuild the report** if you want fresh run counts: `bash tools/make_report.sh`.
3. **Paste the screenshots in and fill in the group details** (group ID on the cover + page header, member names/IDs/emails, contribution table in section 6). Then right-click the table of contents → *Update Field*.
4. **Record the video** (follow `docs/video_script.md`), upload it to Google Drive with link sharing turned on, and **paste the link on the cover page**.
5. **Every member uploads `<groupid>.docx`** before **10 Dec, 11:59 PM**.
6. Then **pause the deployment** in Prefect Cloud (Deployments → toggle off) and **stop the scheduler** (Ctrl+C in its terminal).

### Screenshot checklist
| Prefect Cloud | Postman |
|---|---|
| Runs page (runs every 2 min) | 02 Get Deployment (200 + tests) |
| Deployment page (schedule) | 04 List Flow Runs (body + 200) |
| A run's task graph | 09 → 401 |
| A run's Logs tab | 10 → 404 |
| Artifacts page | 11 → 422 |
| Dashboard | Collection Runner (all pass) |
| *Terminal:* `src/api_details.py` output | |

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `When not using an interactive terminal, you must supply --key and --workspace` | Run `prefect cloud login` in a regular terminal, or use the `--key/--workspace` form |
| `Not logged in to Prefect Cloud` from `api_details.py` | Run Step 2 of Setup |
| `api_details.py` crashes with `IndexError` / `KeyError` | Flow or deployment not created yet in this workspace — run Steps 2 and 3 first |
| No runs appearing every 2 min | Scheduler terminal closed / laptop asleep — restart Step 3; or Deployments → **Run → Quick run** |
| Postman 401 on valid requests | `apiKey` variable empty or wrong — set **Current value** and save |
| Postman 404 on 03 / 06 / 07 | Run 02 and 04 first (they set `deploymentId` / `flowRunId`) |
| `/flow_runs/filter` slow (5–10 s) | Normal for Prefect Cloud; Postman timing test allows 15 s |

## Security notes
- No API keys are stored in this repo. Python reads the key from the local Prefect profile (`~/.prefect/profiles.toml`); Postman reads it from a collection variable you set locally.
- `pnu_invalid_key` in the code is a deliberately fake key used for the 401 test.
- `logs/` is git-ignored because it contains workspace URLs.
