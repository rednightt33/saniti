#!/usr/bin/env python3
"""EXEC-SYNC-15DES SY8: a service deployed from branch `live` reaches only services that are deployed from `live` too.

Why (the user 2026-12-16: "Pisah terminal-api sekarang, pekerja menyusul"; FUTURE_PLAN SHARED-SERVICES-LIVE, ERRORS
M779): `live` moves only to a commit the beta ran first, with the user's go. A backend the live site calls that is
deployed another way (a CLI upload, branch `main`) changes on the live site without that step: terminal-api was
uploaded five times between two moves of `live`. The rule is read from the two sources of truth, never from a list
of pairs kept here:

- how each service is deployed: .railway/railway.ts (`source: github(..., { branch: "live" })` is `live`; a GitHub
  source without a branch is `main`; `source: image(...)` is an image that holds none of our code; no source is a
  CLI upload);
- which services a `live` service calls: its variables on Railway, unrendered, where a value holds
  `service.railway.internal` or `${{service.RAILWAY_PRIVATE_DOMAIN}}`, references followed. A reference to another
  service's setting copies a value and calls no code: it is listed, not judged. Only service names leave this script,
  never a value.

A service that is still shared by the user's decision is listed in SHARED with that decision and what ends it; the
check fails on a shared entry nothing reaches any more (it is removed in the same commit as the split).

    python3 scripts/live_branch_services.py            # RAILWAY_API_TOKEN; exit 1 with what to fix when the rule breaks
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parents[1]
LIVE = "live"
# Services the live site still shares with the beta, by the user's words; each entry ends with the split of that
# service (LIVE_PROMOTION.md section 1a). An entry is a recorded open part, not a permission to add one.
WORKERS = 'the user 2026-12-16: "Pisah terminal-api sekarang, pekerja menyusul" (EXEC-SYNC-15DES SY8)'
SHARED = {
    "screener-worker": WORKERS,
    "backtest-worker": WORKERS,
    "telegram-monitor": "the one Telegram bot of the project: it sends the notices of both sites (EXEC.md option A, "
                        "2026-11-22); no page of the live site is built from its code",
}
SERVICE = re.compile(r'service\("([^"]+)", \{(.*?)\n  \}\);', re.S)
REFERENCE = re.compile(r"\$\{\{\s*([A-Za-z0-9_.-]+?)\.([A-Za-z0-9_]+)\s*\}\}")
PRIVATE = re.compile(r"\b([a-z0-9][a-z0-9-]*)\.railway\.internal\b", re.I)


def deploys(text: str) -> dict[str, str]:
    """{service: 'live' | 'main' | 'image' | 'upload'} from .railway/railway.ts (its line comments removed: a service
    planned but not created is kept there as a commented block, and a comment is never a declaration)."""
    text = re.sub(r"^[ \t]*//.*$", "", text, flags=re.M)
    sources = {name: body for name, body in re.findall(r"const (\w+) = (github\([^\n]*\));", text)}
    # a database declared by its own helper (postgres("Postgres", ...)): Railway's image, none of our code
    out = {name: "image" for helper, name in re.findall(r'const \w+ = (\w+)\("([^"]+)"', text)
           if helper in ("postgres", "redis", "mysql", "mongo")}
    for name, body in SERVICE.findall(text):
        source = re.search(r"\bsource: ([^\n]*)", body)
        value = source.group(1) if source else ""
        value = sources.get(value.rstrip(",").strip(), value)
        if not value:
            out[name] = "upload"
        elif value.startswith("image("):
            out[name] = "image"
        else:
            branch = re.search(r'\bbranch: "([^"]+)"', value)
            out[name] = branch.group(1) if branch else "main"
    return out


def reached(variables: dict, fetch) -> set[str]:
    """The services a service CALLS: a private address `<service>.railway.internal` in a variable's value, or a reference
    to another service's RAILWAY_PRIVATE_DOMAIN, followed through referenced variables (edge-bff-live read
    backtest-worker's address through a reference to edge-bff's variable: the live checker's F7). A reference to another
    service's setting (a secret, a bucket name) copies a value and runs none of that service's code: it is listed by
    settings_from(), not here. variables: {name: unrendered value}; fetch(service) gives another service's, {} when
    unknown."""
    out, seen, values = set(), set(), list(variables.values())
    while values:
        value = values.pop()
        if not isinstance(value, str):
            continue
        out |= {m.group(1).lower() for m in PRIVATE.finditer(value)}
        for service, name in REFERENCE.findall(value):
            if service in ("shared", "RAILWAY"):
                continue
            if name == "RAILWAY_PRIVATE_DOMAIN":
                out.add(service.lower())
            if (service, name) not in seen:
                seen.add((service, name))
                values.append(fetch(service).get(name))
    return out


def settings_from(variables: dict) -> set[str]:
    """The services whose settings a service copies by reference (no call): shown for information only."""
    return {service.lower() for value in variables.values() if isinstance(value, str)
            for service, name in REFERENCE.findall(value)
            if service not in ("shared", "RAILWAY") and name != "RAILWAY_PRIVATE_DOMAIN"}


def problems(kinds: dict[str, str], reach: dict[str, set[str]], shared: dict[str, str] = SHARED) -> list[str]:
    """What breaks the rule. kinds: deploys(); reach: {a `live` service: the services it reaches}. A private address
    is in lower case whatever the service's name (Postgres is postgres.railway.internal): names compare without case."""
    kinds = {name.lower(): kind for name, kind in kinds.items()}
    out, used = [], set()
    for service in sorted(reach):
        for target in sorted(reach[service] - {service.lower()}):
            kind = kinds.get(target)
            if kind is None:
                out.append(f"{service} reaches {target}, which .railway/railway.ts does not declare. Fix: run "
                           f"`railway config pull --force` so the file matches the project, then run this again.")
            elif kind in (LIVE, "image"):
                continue
            elif target in shared:
                used.add(target)
            else:
                how = "a CLI upload" if kind == "upload" else f"branch `{kind}`"
                out.append(f"{service} (branch `live`) reaches {target}, which is deployed by {how}: it changes on the "
                           f"live site without a promotion. Fix: point {service} at a service of its own deployed "
                           f"from branch `live` (named {target}-live, as LIVE_PROMOTION.md section 1a says), or, only with the "
                           f"user's decision, add {target} to SHARED with the user's words.")
    for target in sorted(set(shared) - used):
        if kinds.get(target) == LIVE or not any(target in targets for targets in reach.values()):
            out.append(f"SHARED lists {target}, which no `live` service reaches any more (or which is deployed from "
                       f"`live` now). Fix: remove its SHARED entry in scripts/live_branch_services.py.")
    return out


def main() -> int:
    import railway_reference_consumers as railway
    kinds = deploys((ROOT / ".railway/railway.ts").read_text())
    live = sorted(name for name, kind in kinds.items() if kind == LIVE)
    ids = {service["name"]: service["id"] for service in railway.services(railway.PROJECT)}
    cache = {}

    def fetch(service):                                   # unrendered, kept in memory only
        if service not in cache:
            cache[service] = {} if service not in ids else (railway.graphql(
                "query($p:String!,$e:String!,$s:String!){ variables(projectId:$p, environmentId:$e, serviceId:$s, "
                "unrendered:true) }", {"p": railway.PROJECT, "e": railway.DEV, "s": ids[service]}).get("variables") or {})
        return cache[service]

    reach = {}
    for name in live:
        if name not in ids:
            print(f"{name}: declared in .railway/railway.ts but not in the project (not created yet)")
            continue
        reach[name] = reached(fetch(name), fetch)                               # names only from here on
        for target in sorted(reach[name] - {name.lower()}):
            kind = {k.lower(): v for k, v in kinds.items()}.get(target, "not declared")
            shared = target in SHARED and kind not in (LIVE, "image")
            print(f"{name} -> {target}: {kind}{' (shared, see SHARED)' if shared else ''}")
        copied = sorted(settings_from(fetch(name)) - {name.lower()})
        if copied:
            print(f"{name} copies settings of (no call): {', '.join(copied)}")
    found = problems(kinds, reach)
    for line in found:
        print("PROBLEM: " + line)
    print(f"{len(live)} service(s) on branch live, {len(found)} problem(s)")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
