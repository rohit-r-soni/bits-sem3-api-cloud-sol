import sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
fig, ax = plt.subplots(figsize=(12, 6.2)); ax.set_xlim(0, 12); ax.set_ylim(0, 6.2); ax.axis("off")
def box(x, y, w, h, title, sub, fc):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.04,rounding_size=0.12", fc=fc, ec="#333", lw=1.2))
    ax.text(x + w/2, y + h - 0.28, title, ha="center", va="top", fontsize=10.5, weight="bold")
    if sub: ax.text(x + w/2, y + h - 0.62, sub, ha="center", va="top", fontsize=8.6, linespacing=1.35)
def arrow(x1, y1, x2, y2):
    ax.annotate("", xy=(x2, y2), xytext=(x1, y1), arrowprops=dict(arrowstyle="-|>", lw=1.5, color="#333"))
def note(x, y, t): ax.text(x, y, t, fontsize=8, color="#444", linespacing=1.2)
ax.add_patch(FancyBboxPatch((3.0, 3.35), 8.8, 2.7, boxstyle="round,pad=0.05,rounding_size=0.2", fc="#EEF4FB", ec="#4C72B0", lw=1.5, ls="--"))
ax.text(3.2, 5.9, "Prefect Cloud (SaaS workspace)", fontsize=10, color="#2B4F81", weight="bold")
box(0.2, 3.9, 2.4, 1.6, "Public Dataset", "IBM / Kaggle\nTelco Customer Churn\n7,043 rows x 21 cols", "#FFF4E0")
box(3.3, 3.6, 2.5, 1.95, "Deployment", "churn-eda-every-2-min\ncron: */2 * * * *\nscheduler creates\nflow runs", "#DCEAF7")
box(6.1, 3.6, 2.6, 1.95, "Dashboard / UI", "Runs, states, durations\nTask graph & logs\nArtifacts (tables,\nrun report)", "#DCEAF7")
box(9.0, 3.6, 2.6, 1.95, "REST API", "/flows  /deployments\n/flow_runs  /task_runs\n/logs  /artifacts\nBearer API key", "#DCEAF7")
box(3.3, 0.3, 5.4, 2.45, "Worker: flow.serve()  ->  Flow: telco-churn-data-pipeline", "", "#E6F4EA")
ax.text(3.5, 2.12,
    "1. ingest-data      read CSV from URL (retries=2)\n"
    "2. preprocess-data  1.3 stats, dtypes, missing,\n"
    "                    impute, normalize\n"
    "3. eda              1.4 correlation, binning, encoding,\n"
    "                    feature importance, 10 charts\n"
    "4. publish-report   markdown + table artifacts",
    ha="left", va="top", fontsize=8.6, linespacing=1.45, family="monospace")
box(9.0, 0.6, 2.6, 1.8, "API Clients", "Postman collection\n(11 requests + tests)\nPython api_details.py", "#F3E8FA")
arrow(4.4, 3.6, 4.4, 2.75); note(4.5, 2.95, "schedules\nflow runs")
arrow(6.6, 2.75, 7.4, 3.6); note(7.1, 2.95, "logs, states,\nartifacts")
arrow(1.4, 3.9, 3.3, 1.9); note(1.55, 2.75, "HTTP GET\n(ingest)")
arrow(10.3, 2.4, 10.3, 3.6); note(10.4, 2.9, "HTTPS + JSON")
arrow(8.7, 4.55, 9.0, 4.55)
plt.tight_layout(); plt.savefig(sys.argv[1], dpi=150)
