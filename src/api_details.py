"""
Sub-Objective 2 — Retrieve & display application details using Prefect Cloud's built-in REST API.

Credentials are read from the active Prefect profile (set by `prefect cloud login`),
so no secrets live in this file.

Usage:  python src/api_details.py
Writes raw JSON responses to outputs/api/ for the report.
"""
from __future__ import annotations

import json
import uuid
from pathlib import Path

import requests
from prefect.settings import get_current_settings

FLOW_NAME = "telco-churn-data-pipeline"
DEPLOYMENT_NAME = "churn-eda-every-2-min"
OUT = Path(__file__).resolve().parent.parent / "outputs" / "api"

_s = get_current_settings()
BASE = str(_s.api.url).rstrip("/")  # https://api.prefect.cloud/api/accounts/<acct>/workspaces/<ws>
KEY = _s.api.key.get_secret_value() if _s.api.key else None
HEADERS = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}


def call(method: str, path: str, body: dict | None = None, headers: dict | None = None, save_as: str | None = None):
    url = f"{BASE}{path}"
    r = requests.request(method, url, json=body, headers=headers or HEADERS, timeout=30)
    print(f"\n{method} {path}  ->  HTTP {r.status_code} {r.reason}  ({r.elapsed.total_seconds()*1000:.0f} ms)")
    try:
        data = r.json()
    except ValueError:
        data = r.text
    if save_as:
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / f"{save_as}.json").write_text(json.dumps(
            {"request": {"method": method, "path": path, "body": body},
             "status_code": r.status_code, "response": data}, indent=2, default=str))
    return r.status_code, data


def hr(title: str) -> None:
    print("\n" + "=" * 78 + f"\n{title}\n" + "=" * 78)


def main() -> None:
    if not KEY:
        raise SystemExit("Not logged in to Prefect Cloud. Run: prefect cloud login")

    # 1. Flow -----------------------------------------------------------------
    hr("1. FLOW details  (POST /flows/filter)")
    code, flows = call("POST", "/flows/filter",
                       {"flows": {"name": {"any_": [FLOW_NAME]}}}, save_as="01_flows_filter")
    flow = flows[0]
    print(f"  Flow name   : {flow['name']}\n  Flow ID     : {flow['id']}\n  Created     : {flow['created']}")

    # 2. Deployment -------------------------------------------------------------
    hr("2. DEPLOYMENT details  (GET /deployments/name/{flow}/{deployment})")
    code, dep = call("GET", f"/deployments/name/{FLOW_NAME}/{DEPLOYMENT_NAME}", save_as="02_deployment_by_name")
    print(f"  Deployment  : {dep['name']}\n  ID          : {dep['id']}\n  Status      : {dep.get('status')}"
          f"\n  Paused      : {dep.get('paused')}\n  Tags        : {dep.get('tags')}"
          f"\n  Entrypoint  : {dep.get('entrypoint')}\n  Description : {dep.get('description')}")

    # 3. Schedule ---------------------------------------------------------------
    hr("3. SCHEDULE  (GET /deployments/{id}/schedules)")
    code, scheds = call("GET", f"/deployments/{dep['id']}/schedules", save_as="03_deployment_schedules")
    for s in scheds:
        print(f"  Cron        : {s['schedule'].get('cron')}  tz={s['schedule'].get('timezone')}  active={s['active']}")

    # 4. Recent flow runs ---------------------------------------------------------
    hr("4. RECENT FLOW RUNS  (POST /flow_runs/filter)")
    code, runs = call("POST", "/flow_runs/filter", {
        "deployments": {"id": {"any_": [dep["id"]]}},
        "flow_runs": {"state": {"type": {"any_": ["COMPLETED", "FAILED", "CRASHED", "RUNNING"]}}},
        "sort": "START_TIME_DESC", "limit": 10}, save_as="04_flow_runs_filter")
    print(f"  {'run name':<24}{'state':<12}{'start (UTC)':<28}{'duration(s)':>11}")
    for r in runs:
        print(f"  {r['name']:<24}{r['state_name']:<12}{str(r['start_time'])[:26]:<28}{r['total_run_time']:>11.2f}")

    # 5. Run counts by state ------------------------------------------------------
    hr("5. RUN COUNTS  (POST /flow_runs/count)")
    for st in ["COMPLETED", "FAILED", "SCHEDULED"]:
        code, n = call("POST", "/flow_runs/count", {
            "deployments": {"id": {"any_": [dep["id"]]}},
            "flow_runs": {"state": {"type": {"any_": [st]}}}}, save_as=f"05_count_{st.lower()}")
        print(f"  {st:<10}: {n}")

    if runs:
        latest = runs[0]
        # 6. Task runs of latest flow run ----------------------------------------
        hr(f"6. TASK RUNS of latest run '{latest['name']}'  (POST /task_runs/filter)")
        code, tasks = call("POST", "/task_runs/filter", {
            "flow_runs": {"id": {"any_": [latest["id"]]}}, "sort": "EXPECTED_START_TIME_ASC"},
            save_as="06_task_runs_filter")
        for t in tasks:
            print(f"  {t['name']:<40}{t['state_name']:<12}{t['total_run_time']:.2f}s")

        # 7. Logs of latest flow run ---------------------------------------------
        hr("7. LOGS of latest run  (POST /logs/filter)")
        code, logs = call("POST", "/logs/filter", {
            "logs": {"flow_run_id": {"any_": [latest["id"]]}}, "sort": "TIMESTAMP_ASC", "limit": 200},
            save_as="07_logs_filter")
        for lg in logs:
            first = lg["message"].splitlines()[0] if lg["message"] else ""
            if any(k in first for k in ("Ingested", "Imputed", "EDA complete", "Pipeline", "Finished in state")):
                print(f"  {str(lg['timestamp'])[11:19]}  {first[:95]}")

    # 8. Latest artifact (run report) -------------------------------------------
    hr("8. ARTIFACT  (GET /artifacts/{key}/latest)")
    code, art = call("GET", "/artifacts/pipeline-run-report/latest", save_as="08_artifact_latest")
    if code == 200:
        print("  " + "\n  ".join(art["data"].splitlines()[:16]))

    # 9. Error handling / status codes --------------------------------------------
    hr("9. STATUS-CODE CHECKS")
    call("GET", f"/deployments/{dep['id']}", headers={"Authorization": "Bearer pnu_invalid_key"},
         save_as="09_unauthorized_401")
    call("GET", f"/deployments/{uuid.uuid4()}", save_as="10_not_found_404")
    call("POST", "/flow_runs/filter", {"limit": "not-a-number"}, save_as="11_validation_422")
    print(f"\nRaw JSON saved to {OUT}")


if __name__ == "__main__":
    main()
