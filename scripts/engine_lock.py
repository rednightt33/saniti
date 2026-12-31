#!/usr/bin/env python3
"""EXEC-LIVE-PARITY stage 4 (the user 2026-12-27: "Satu mesin dikunci"): what is still missing until every engine both sites use is locked to
branch `live`, so that nothing deployed for the beta is felt on the live site (LIVE_PROMOTION.md section 1b).

An engine is locked when: branch `live` holds its code; the service is connected to that branch and runs a deployment of it (not an upload); the
image's files are all watched; it reads the live site's terminal-api with a key that API knows; and the live site reaches it. A copy to try a change
on, `<engine>-beta`, is reached by the beta alone and exists only while it is in use.

Everything is read when it runs: the engines a site can call from apps/edge-bff/app/config.py, an image's files from its Dockerfile, settings, sources and
variables from the live project. Names and references are printed, never a value. Reads only, except with --apply.

    python3 scripts/engine_lock.py                 # against origin/live; exit 1 with what is missing and how to do it
    python3 scripts/engine_lock.py --commit HEAD   # as if `live` stood at that commit (before a promotion)
    python3 scripts/engine_lock.py --fill sites    # what step 2 of section 1b sets on edge-bff-live and terminal-api-live, printed; with --apply it is
                                                   # set, without a deployment (the services take it at their next one: the move of `live`)
    python3 scripts/engine_lock.py --fill pattern-worker   # what step 4 sets on that engine itself, before its source is connected
"""
from __future__ import annotations

import argparse
import fnmatch
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parents[1]
REPOSITORY, LIVE, SITE_LIVE, SITE_BETA, API_LIVE = "rednightt33/saniti", "live", "edge-bff-live", "edge-bff", "terminal-api-live"
# The backends of a site that are not locked, each with why; every other one its config names is an engine (a new one is an engine until it is listed)
OWN = {
    "terminal-api": "each site has its own (terminal-api-live)",
    "backtest-worker": "the Backtest is a page of the beta alone (EXEC-LIVE-PARITY stage 3); stopped since 2026-12-28 (UD974)",
    "screener-worker": "the current Screener is a page of the beta alone (EXEC-LIVE-PARITY stage 3); stopped since 2026-12-28 (UD974)",
    "strategy-worker": "the Strategy Monitor is a lab tab of the beta alone (EXEC-STRATEGY-ENGINE)",
    "asset-indicator-worker": "judges the AI traders' strategies on the Setups table of the Strategy Monitor, the beta's alone (EXEC-STRATEGY-ENGINE UD1120)",
    "ai-trader-engine": "the AI Trader is a tab of the Strategy Monitor, the beta's alone (EXEC-AI-TRADER)",
    "market-ai-orc": "the AI is the beta's alone (decision D1; the AI Screener too, the user 2026-12-27)",
}
REFERENCE = re.compile(r"^\$\{\{\s*([A-Za-z0-9_.-]+)\.([A-Za-z0-9_]+)\s*\}\}$")


def backends(config: str) -> dict[str, str]:
    """{service: its variables' first part} of every backend apps/edge-bff/app/config.py checks an address of."""
    return {service: attr.upper() for attr, service in re.findall(r"backend_problem\(self\.(\w+)_url, '([a-z0-9-]+)', self\.site\)", config)}


def copied(dockerfile: str) -> list[str]:
    """The repository paths an image is made of (COPY and ADD sources; a stage's own files, --from, are none of them)."""
    out = []
    for line in dockerfile.splitlines():
        words = line.split()
        if words and words[0].upper() in ("COPY", "ADD") and not any(w.startswith("--from") for w in words):
            out += [w.strip("/") for w in words[1:] if not w.startswith("--")][:-1]
    return out


def watched(path: str, patterns: list[str]) -> bool:
    return any((p.endswith("/**") and ("/" + path + "/").startswith(p[:-2])) or fnmatch.fnmatch("/" + path, p) for p in patterns)


def patterns_for(engine: str, paths: list[str], folders: set[str]) -> list[str]:
    """The watch paths of an engine: its own folder and what its image copies from elsewhere."""
    own = f"apps/{engine}"
    return [f"/{own}/**"] + sorted(f"/{p}/**" if p in folders else f"/{p}" for p in set(paths) if not (p + "/").startswith(own + "/"))


def missing(engine: str, prefix: str, now: dict, code: dict, sites: dict) -> list[str]:
    """What keeps one engine from being locked, in the order it is done.
    now: {variables, root, dockerfile, health, watch, repo, branch, deployed} of the service, None when it does not exist;
    code: {commit, paths, absent, folders} of the engine at the commit `live` holds;
    sites: {service: its variables, unrendered} of edge-bff, edge-bff-live and terminal-api-live."""
    if now is None:
        return ["the service does not exist"]
    out, variables = [], now["variables"]
    if code["absent"]:
        some = ", ".join(code["absent"][:3])
        out.append(f"branch `{LIVE}` ({code['commit']}) does not hold its code ({some}): move `{LIVE}` first; connected before, the engine would not build")
    dockerfile = f"apps/{engine}/Dockerfile"
    if (now["root"] or "/").strip("/") or (now["dockerfile"] or "").lstrip("/") != dockerfile:
        out.append(f"set root directory `/` and Dockerfile `{dockerfile}`")
    if not now["health"]:
        out.append(f"set the health check path{' ' + code['health'] if code.get('health') else ''}: without one a start that fails is shown as SUCCESS (ERRORS M813)")
    unwatched = [p for p in code["paths"] if not watched(p, now["watch"])]
    if unwatched:
        out.append("set the watch paths: " + " ".join(patterns_for(engine, code["paths"], code["folders"])))
    address = f"http://{API_LIVE}.railway.internal:8080"
    if variables.get("TERMINAL_URL") not in (address, f"http://${{{{{API_LIVE}.RAILWAY_PRIVATE_DOMAIN}}}}:8080"):
        out.append(f"set TERMINAL_URL to {address}: an engine of `{LIVE}` reads the API of `{LIVE}`")
    key = REFERENCE.match(variables.get("TERMINAL_PROXY_KEY") or "")
    if key and key.group(2) not in sites[API_LIVE]:
        out.append(f"give {API_LIVE} the variable {key.group(2)} (the reference ${{{{terminal-api.{key.group(2)}}}}})")
    if not key or key.group(1) != API_LIVE:
        out.append(f"set TERMINAL_PROXY_KEY to ${{{{{API_LIVE}.{key.group(2) if key else 'TERMINAL_SERVICE_KEY_...'}}}}}")
    if (now["repo"], now["branch"]) != (REPOSITORY, LIVE):
        out.append(f"connect the source (the user, in the dashboard: ERRORS M514): repository {REPOSITORY}, branch `{LIVE}`, root directory `/`, Wait for "
                   f"CI off; the dashboard takes `main` first, so choose the branch before anything is deployed (it is now "
                   f"{'an upload' if not now['repo'] else 'branch `' + str(now['branch']) + '`'})")
    elif now["deployed"] != LIVE:
        out.append(f"deploy it from branch `{LIVE}`: what runs is {'an upload' if not now['deployed'] else 'of branch `' + now['deployed'] + '`'}, on both sites")
    for site, allowed in ((SITE_LIVE, (engine,)), (SITE_BETA, (engine, f"{engine}-beta"))):
        host = re.match(r"http://(?:([a-z0-9-]+)\.railway\.internal|\$\{\{([a-z0-9-]+)\.RAILWAY_PRIVATE_DOMAIN\}\}):8080$", sites[site].get(f"{prefix}_URL") or "")
        named = host and (host.group(1) or host.group(2))
        if named not in allowed:
            out.append(f"set {prefix}_URL on {site} to http://{engine}.railway.internal:8080 (it is {named or 'not set'})")
            named = engine
        want = f"${{{{{named}.{prefix}_KEY}}}}"
        if sites[site].get(f"{prefix}_KEY") != want:
            out.append(f"set {prefix}_KEY on {site} to {want}")
    return out


def to_fill(engine: str, prefix: str, now: dict, code: dict, sites: dict) -> dict[str, dict]:
    """What `missing` names and can be set by a call: {service: {variable: value}}, addresses inside the project and references alone, and for the
    engine itself the settings of its service under "settings". The source and the beta's own variables are no part of it."""
    variables, key = now["variables"], REFERENCE.match(now["variables"].get("TERMINAL_PROXY_KEY") or "")
    if not key:
        raise SystemExit(f"{engine}: TERMINAL_PROXY_KEY is no reference; name the terminal-api account it uses first")
    want = {SITE_LIVE: {f"{prefix}_URL": f"http://{engine}.railway.internal:8080", f"{prefix}_KEY": f"${{{{{engine}.{prefix}_KEY}}}}"},
            API_LIVE: {key.group(2): f"${{{{terminal-api.{key.group(2)}}}}}"},
            engine: {"TERMINAL_URL": f"http://{API_LIVE}.railway.internal:8080", "TERMINAL_PROXY_KEY": f"${{{{{API_LIVE}.{key.group(2)}}}}}"}}
    held = {**sites, engine: variables}
    out = {service: {k: v for k, v in values.items() if held[service].get(k) != v} for service, values in want.items()}
    if key.group(2) in sites[API_LIVE]:
        out[API_LIVE] = {}
    settings = {"rootDirectory": "/", "dockerfilePath": f"apps/{engine}/Dockerfile", "healthcheckPath": now["health"] or code.get("health"),
                "watchPatterns": patterns_for(engine, code["paths"], code["folders"])}
    return {**out, "settings": settings}


def left_over(names: set[str], engines: dict[str, str], sites: dict) -> list[str]:
    """Variables of the beta's own backends on the live site, and copies nothing uses."""
    out = [f"take {prefix}_URL and {prefix}_KEY off {SITE_LIVE}: {OWN[service]}"
           for service, prefix in engines.items() if service in OWN and service != "terminal-api" and f"{prefix}_URL" in sites[SITE_LIVE]]
    for engine in engines:
        copy = f"{engine}-beta"
        if copy in names and copy not in (sites[SITE_BETA].get(f"{engines[engine]}_URL") or ""):
            out.append(f"{copy}: nothing uses it any more; delete it (the user's word), it costs what an engine costs")
    return out


def git(*args: str) -> str:
    return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True, check=True).stdout


def code_at(engine: str, commit: str) -> dict:
    """What the image needs, by the Dockerfile of the commit (or, where it has none, of this tree), and what of it the commit lacks."""
    files = set(git("ls-tree", "-r", "--name-only", commit).splitlines())
    path = f"apps/{engine}/Dockerfile"
    paths = [path] + copied(git("show", f"{commit}:{path}") if path in files else (ROOT / path).read_text())
    settings = ROOT / f"apps/{engine}/railway.json"          # what an upload takes its settings from; a connected service does not read it
    health = re.search(r'"healthcheckPath": "([^"]+)"', settings.read_text()) if settings.exists() else None
    folders = {p for p in paths if any(f.startswith(p + "/") for f in files) or (ROOT / p).is_dir()}
    return {"commit": git("rev-parse", "--short=9", commit).strip(), "paths": paths, "folders": folders, "health": health.group(1) if health else None,
            "absent": [p for p in paths if p not in files and not any(f.startswith(p + "/") for f in files)]}


def changed(paths: list[str], runs: str, site: str) -> list[str]:
    """The files of an engine's image that are not the same at the commit it runs and at the one a site runs. The page of a site and the engine read an alert, a pattern or a
    P&L by the same shared files: one that moved on without the other judges by another rule than the page shows (the audit of 2026-12-30, ERRORS M1779)."""
    return [f for f in git("diff", "--name-only", runs, site, "--", *paths).splitlines() if "/tests/" not in f and not f.endswith(".md")]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--commit", default=f"origin/{LIVE}")
    parser.add_argument("--fill", metavar="sites|ENGINE", help="print what is to be set there")
    parser.add_argument("--apply", action="store_true", help="with --fill: set it, without a deployment (the user's go first)")
    args = parser.parse_args()
    commit = args.commit
    import railway_reference_consumers as railway
    ids = {s["name"]: s["id"] for s in railway.services(railway.PROJECT)}
    at = {"p": railway.PROJECT, "e": railway.DEV}

    def variables(name):
        return railway.graphql("query($p:String!,$e:String!,$s:String!){ variables(projectId:$p, environmentId:$e, serviceId:$s, unrendered:true) }",
                               {**at, "s": ids[name]}).get("variables") or {}

    def service(name):
        if name not in ids:
            return None
        d = railway.graphql("query($p:String!,$e:String!,$s:String!){ serviceInstance(environmentId:$e, serviceId:$s){ rootDirectory dockerfilePath "
                            "healthcheckPath watchPatterns latestDeployment{ meta } } deploymentTriggers(projectId:$p, environmentId:$e, serviceId:$s)"
                            "{ edges{ node{ branch repository } } } }", {**at, "s": ids[name]})
        i, trigger = d["serviceInstance"], [e["node"] for e in d["deploymentTriggers"]["edges"]]
        return {"variables": variables(name), "root": i["rootDirectory"], "dockerfile": i["dockerfilePath"], "health": i["healthcheckPath"],
                "watch": i["watchPatterns"] or [], "repo": trigger[0]["repository"] if trigger else None, "branch": trigger[0]["branch"] if trigger else None,
                "deployed": ((i["latestDeployment"] or {}).get("meta") or {}).get("branch"),
                "commit": ((i["latestDeployment"] or {}).get("meta") or {}).get("commitHash")}

    engines = backends((ROOT / "apps/edge-bff/app/config.py").read_text())
    sites = {name: variables(name) for name in (SITE_BETA, SITE_LIVE, API_LIVE)}

    def put(name, values):
        for k, v in sorted(values.items()):
            print(f"  {name}.{k} = {v}")
        if args.apply and values:
            railway.graphql("mutation($i:VariableCollectionUpsertInput!){ variableCollectionUpsert(input:$i) }",
                            {"i": {"projectId": railway.PROJECT, "environmentId": railway.DEV, "serviceId": ids[name], "variables": values,
                                   "replace": False, "skipDeploys": True}})
            now = variables(name)
            wrong = [k for k, v in values.items() if now.get(k) != v]
            print(f"  {name}: " + (f"not as set: {wrong}" if wrong else "read back as set; no deployment"))

    locked = {e: p for e, p in sorted(engines.items()) if e not in OWN}
    if args.fill:
        if args.fill != "sites" and args.fill not in locked:
            parser.error(f"--fill takes sites or one of {', '.join(locked)}")
        fills = {e: to_fill(e, p, service(e), code_at(e, commit), sites) for e, p in locked.items() if args.fill in ("sites", e)}
        if args.fill == "sites":
            for name in (API_LIVE, SITE_LIVE):
                put(name, {k: v for f in fills.values() for k, v in f[name].items()})
        else:
            put(args.fill, fills[args.fill][args.fill])
            print(f"  settings: {fills[args.fill]['settings']}")
            if args.apply:
                railway.graphql("mutation($s:String!,$e:String!,$i:ServiceInstanceUpdateInput!){ serviceInstanceUpdate(serviceId:$s, environmentId:$e, input:$i) }",
                                {"s": ids[args.fill], "e": railway.DEV, "i": fills[args.fill]["settings"]})
                print(f"  {args.fill}: settings written")
        return 0
    open_, runs = 0, {name: service(name)["commit"] for name in (SITE_BETA, SITE_LIVE)}
    for engine, prefix in sorted(engines.items()):
        if engine in OWN:
            continue
        now, code = service(engine), code_at(engine, commit)
        todo = missing(engine, prefix, now, code, sites)
        print(f"{engine}: {'LOCKED to `live`' if not todo else f'not locked, {len(todo)} step(s)'}")
        for step in todo:
            print(f"  - {step}")
        for site, at_ in runs.items():
            if not now or not now["commit"] or not at_:
                continue                                                    # an upload names no commit
            try:
                apart = changed(code["paths"], now["commit"], at_)
            except subprocess.CalledProcessError:
                print(f"  {site} runs {at_[:9]}, which is not here: git fetch origin main live, then again")
                continue
            if apart:
                print(f"  runs {now['commit'][:9]}, {site} {at_[:9]}: {len(apart)} of its files are not the same ({', '.join(apart[:4])}{', ...' if len(apart) > 4 else ''})")
        open_ += len(todo)
    for step in left_over(set(ids), engines, sites):
        print(f"- {step}")
        open_ += 1
    print("every engine is locked to `live`" if not open_ else f"{open_} step(s) left (LIVE_PROMOTION.md section 1b)")
    return 1 if open_ else 0


if __name__ == "__main__":
    sys.exit(main())
