#!/usr/bin/env bash
# Rebuilds docs/GroupID_Assignment1.docx with the latest API data and charts.
# usage: bash tools/make_report.sh   (run from the assignment1 folder)
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
.venv/bin/python src/api_details.py > outputs/api/api_details_console.txt
.venv/bin/python tools/arch.py outputs/plots/00_architecture.png
.venv/bin/python tools/export_report_data.py "$ROOT" tools/data.json
[ -d tools/node_modules/docx ] || (cd tools && npm install --silent)
(cd tools && node build.js "$ROOT" data.json "$ROOT/docs/GroupID_Assignment1.docx")
