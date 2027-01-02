"""CRITERIA.md A6, beside the database: how many alerts read Absorption, by what they read and how it is set, and a fingerprint of their conditions, so that the same job after the install shows whether one of them
changed. Reads alone; no owner, name or message is printed."""
import hashlib
import json
import os

import psycopg

with psycopg.connect(os.environ["DATABASE_URL"], options="-c default_transaction_read_only=on -c statement_timeout=20000") as c:
    rows = c.execute("SELECT alert_id, ticker, timeframe, status, conditions FROM edge_bff.alerts WHERE conditions::text ~ '\"(DV16|DV17|FL903)\"' ORDER BY alert_id").fetchall()


def of(x, out):
    if isinstance(x, dict):
        if x.get("indicator") in ("DV16", "DV17", "FL903"):
            out.append((x["indicator"], x.get("output"), {k: v for k, v in (x.get("params") or {}).items() if k in ("show", "ref", "band", "roll")}))
        for v in x.values():
            of(v, out)
    elif isinstance(x, list):
        for v in x:
            of(v, out)
    return out


print("OUT", json.dumps({"alerts": len(rows), "conditions": hashlib.sha256(json.dumps([[r[0], r[4]] for r in rows], sort_keys=True).encode()).hexdigest()[:16]}))
for _, ticker, tf, status, conditions in rows:
    print("OUT", json.dumps({"on": ticker, "tf": tf, "status": status, "kinds": [x.get("kind") for x in conditions], "height": [x.get("drawing", {}).get("height") for x in conditions if x.get("kind") == "drawing"], "reads": of(conditions, [])}))
print("VERDICT READ")
