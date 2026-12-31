#!/usr/bin/env bash
# Generate one complete batch unattended: staging server -> traffic -> export -> stop server.
# Run from the repository root with the Phase 3 venv active. Example (second full batch):
#
#     bash security_pipeline/run_batch.sh main2
#
# Everything is local (127.0.0.1 and a local MongoDB). Logs go to datasets/logs/<batch>/.
# Settings can be changed with environment variables, e.g.  TIME_SCALE=0.1 PLAN=pilot bash ... run_batch.sh test1
set -euo pipefail

BATCH=${1:?usage: run_batch.sh <batch-name>}
PLAN=${PLAN:-full}
DB=${DB:-mongo}                     # mongo | embedded
PORT=${PORT:-8000}
TIME_SCALE=${TIME_SCALE:-1.0}       # 1.0 = real time (required for a final dataset)
WORKERS=${WORKERS:-24}
SPREAD=${SPREAD:-2400}
PATIENTS=${PATIENTS:-1100}
ATTACKERS=${ATTACKERS:-100}
RUN_SEED=${RUN_SEED:-4242}          # runner seed (main used 42)
SERVER_SEED=${SERVER_SEED:-8}       # mock-model failure seed (main used 7)
IP_BLOCK=${IP_BLOCK:-10}            # source addresses 127.<block>.x.y (main used 0)
FAULT=${FAULT:-}                    # fault batch only, e.g. FAULT=rx_read_idor,branch_hop,admin_bypass,vault_read_idor PLAN=faults4

REPO=$(pwd)
[ -d "$REPO/security_pipeline" ] || { echo "run this from the repository root"; exit 1; }
RAW="$REPO/datasets/raw/$BATCH"
LOG="$REPO/datasets/logs/$BATCH"
URL="http://127.0.0.1:$PORT"

if [ -f "$RAW/events.jsonl" ] && [ "${FORCE:-0}" != "1" ]; then
  echo "batch '$BATCH' is already finished ($RAW/events.jsonl exists)."
  echo "Use a new batch name, or FORCE=1 to delete it and start again."
  exit 1
fi
if curl -s "$URL/__staging/health" >/dev/null 2>&1 || curl -s "$URL/" >/dev/null 2>&1; then
  echo "something is already listening on $URL: stop it first (only one staging server at a time)."
  exit 1
fi
if [ "$DB" = "mongo" ] && ! python -c "import pymongo,sys; pymongo.MongoClient('mongodb://localhost:27017', serverSelectionTimeoutMS=3000).admin.command('ping')" 2>/dev/null; then
  echo "MongoDB is not reachable on localhost:27017. Start it: sudo systemctl start mongod"
  echo "(MongoDB 8.0 does not start on Linux kernels 6.19.0-7.0.13: boot the 6.12 kernel.)"
  exit 1
fi
python -c "import fastapi, mongomock, httpx" || { echo "activate the Phase 3 venv first (source .venv-p3/bin/activate)"; exit 1; }

mkdir -p "$LOG"
ts() { date '+%H:%M:%S'; }
echo "[$(ts)] batch=$BATCH plan=$PLAN db=$DB time-scale=$TIME_SCALE workers=$WORKERS spread=${SPREAD}s ip-block=$IP_BLOCK"

RESET=""; [ "$DB" = "mongo" ] && RESET="--reset"
FAULT_ARG=""; [ -n "$FAULT" ] && FAULT_ARG="--fault $FAULT" && echo "[$(ts)] FAULT INJECTION: $FAULT (evaluation batch only)"
python -m security_pipeline.staging_server --batch "$BATCH" --db "$DB" $RESET --port "$PORT" \
  --patients "$PATIENTS" --attackers "$ATTACKERS" --seed "$SERVER_SEED" $FAULT_ARG > "$LOG/server.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true; wait $SERVER 2>/dev/null || true' EXIT

for i in $(seq 1 600); do
  curl -s "$URL/__staging/health" | grep -q "\"$BATCH\"" && break
  kill -0 $SERVER 2>/dev/null || { echo "server stopped while starting:"; tail -20 "$LOG/server.log"; exit 1; }
  sleep 1
done
curl -s "$URL/__staging/health" | grep -q "\"$BATCH\"" || { echo "server did not start in 10 minutes"; tail -20 "$LOG/server.log"; exit 1; }
echo "[$(ts)] server up: $(grep -m1 'population ready' "$LOG/server.log")"

echo "[$(ts)] sending traffic (do NOT open $URL in a browser, keep the computer awake)..."
if ! python -m security_pipeline.runner.orchestrator --batch "$BATCH" --plan "$PLAN" --base-url "$URL" \
  --time-scale "$TIME_SCALE" --workers "$WORKERS" --spread "$SPREAD" --seed "$RUN_SEED" --ip-block "$IP_BLOCK" \
  2>&1 | tee "$LOG/runner.log"; then
  echo "runner reported errors: see $LOG/runner.log"; exit 1
fi

if ! python -m security_pipeline.export_events --batch "$BATCH" --base-url "$URL" 2>&1 | tee "$LOG/export.log"; then
  echo "export failed: see $LOG/export.log"; exit 1
fi
grep -q "dropped=0 spilled=0" "$LOG/export.log" || { echo "events were lost: see $LOG/export.log"; exit 1; }

kill $SERVER; wait $SERVER 2>/dev/null || true; trap - EXIT
echo "[$(ts)] batch '$BATCH' finished. Next: build the datasets (see the instructions)."
