#!/usr/bin/env python3
"""M308: list, and on request redeploy, the services that read a variable of another service by reference.

Railway resolves `${{service.NAME}}` when a service is deployed. A secret replaced at its source therefore stays old
in every service that references it until that service is deployed again (2026-10-30: market-web-governor kept the
OpenRouter key of its 2026-10-18 deploy and every web search was refused). The consumers are read from the live
project (each service's unrendered variables), never from a list kept in this repository, so a new consumer is found
without a code change. A consumer whose variable is itself referenced is followed until none is left (the live checker
after the switch-on, F7: edge-bff-live read backtest-worker through edge-bff, and only edge-bff was listed and
redeployed); each line shows the chain.

Usage (repository root; RAILWAY_API_TOKEN in the environment; prints names and references only, never a value):
    python3 scripts/railway_reference_consumers.py market-ai-orc.OPENROUTER_API_KEY
    python3 scripts/railway_reference_consumers.py telegram-monitor.TELEGRAM_NOTIFY_SECRET --redeploy
    python3 scripts/railway_reference_consumers.py --all            # every cross-service reference
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import railway_cli  # noqa: E402  (the CLI scoped to the project, ERRORS M603)

PROJECT, DEV = railway_cli.PROJECT_ID, railway_cli.ENVIRONMENT_ID  # PROJECT_CONTEXT.md
API = "https://backboard.railway.com/graphql/v2"
REFERENCE = re.compile(r"\$\{\{\s*([A-Za-z0-9_.-]+)\.([A-Za-z0-9_]+)\s*\}\}")


def graphql(query: str, variables: dict) -> dict:
    token = os.environ.get("RAILWAY_API_TOKEN")
    if not token:
        sys.exit("RAILWAY_API_TOKEN is not set")
    request = urllib.request.Request(API, data=json.dumps({"query": query, "variables": variables}).encode(),
                                     headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json",
                                              "User-Agent": "saniti-reference-consumers"})
    # Railway answers 429 when several writes follow one another (2026-12-27: three of four settings of an engine lock); a refused call did nothing
    for wait in (20, 40, 70, None):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                body = json.load(response)
            break
        except urllib.error.HTTPError as e:
            if e.code != 429 or wait is None:
                raise
            time.sleep(wait)
    if body.get("errors"):
        sys.exit(f"Railway API: {body['errors'][0].get('message')}")
    return body["data"]


def services(project: str) -> list[dict]:
    data = graphql("query($p:String!){ project(id:$p){ services{ edges{ node{ id name } } } } }", {"p": project})
    return [edge["node"] for edge in data["project"]["services"]["edges"]]


def references(project: str, environment: str, service_id: str) -> dict[str, tuple[str, str]]:
    """{variable: (source service, source variable)} for every variable that is only a reference to another
    service. Values are read unrendered and kept only when they are a reference; nothing else leaves this function."""
    data = graphql("query($p:String!,$e:String!,$s:String!){ variables(projectId:$p, environmentId:$e, "
                   "serviceId:$s, unrendered:true) }", {"p": project, "e": environment, "s": service_id})
    out = {}
    for name, value in (data.get("variables") or {}).items():
        match = REFERENCE.fullmatch(value.strip()) if isinstance(value, str) else None
        if match and match.group(1) not in ("shared", "RAILWAY"):
            out[name] = (match.group(1), match.group(2))
    return out


def transitive_consumers(graph: dict[str, dict[str, tuple[str, str]]], wanted: tuple[str, str]):
    """[(service, variable, chain)] of every variable that reads `wanted` directly or through other references, nearest
    first; chain: the sources from `wanted` to the variable's own source. graph: {service: references(...)}."""
    out, seen, frontier = [], {wanted}, [(wanted, (wanted,))]
    while frontier:
        following = []
        for target, chain in frontier:
            for service in sorted(graph):
                for name, source in sorted(graph[service].items()):
                    if source == target and (service, name) not in seen:
                        seen.add((service, name))
                        out.append((service, name, chain))
                        following.append(((service, name), chain + ((service, name),)))
        frontier = following
    return out


def chain_text(chain) -> str:
    """'${{edge-bff.X}} <- ${{backtest-worker.X}}': the variable's own source first, then each source further back."""
    return " <- ".join(f"${{{{{s}.{v}}}}}" for s, v in reversed(chain))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", nargs="?", help="service.VARIABLE whose consumers are wanted")
    parser.add_argument("--all", action="store_true", help="list every cross-service reference")
    parser.add_argument("--redeploy", action="store_true", help="redeploy each consumer of SOURCE (Railway CLI)")
    parser.add_argument("--project", default=PROJECT)
    parser.add_argument("--environment", default=DEV)
    args = parser.parse_args()
    if not args.all and not args.source:
        parser.error("give service.VARIABLE or --all")
    wanted = tuple(args.source.split(".", 1)) if args.source else None
    if wanted and len(wanted) != 2:
        parser.error("SOURCE is service.VARIABLE")
    graph = {service["name"]: references(args.project, args.environment, service["id"])
             for service in services(args.project)}
    if wanted is None:
        consumers = [(service, name, (source,)) for service in sorted(graph)
                     for name, source in sorted(graph[service].items())]
    else:
        consumers = transitive_consumers(graph, wanted)
    for service, name, chain in consumers:
        print(f"{service}\t{name}\t<- {chain_text(chain)}")
    if not consumers:
        print("no service references it")
    if args.redeploy and wanted:
        for service in sorted({c[0] for c in consumers}):
            print(f"redeploy {service}")
            done = railway_cli.run(["redeploy", "-p", args.project, "-e", args.environment, "-s", service, "-y"],
                                   check=True)
            print(done.stdout.strip())
        print("claim each one only once its new deployment reaches SUCCESS (AGENTS, History rules)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
