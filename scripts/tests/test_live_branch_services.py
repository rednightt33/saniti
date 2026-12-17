"""scripts/live_branch_services.py (EXEC-SYNC-15DES SY8): a service deployed from branch `live` reaches only services
deployed from `live`, an image, or a service the user decided to keep shared."""
import importlib.util
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('live_branch_services', ROOT / 'scripts/live_branch_services.py')
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)

TS = '''
  const saniti = github("o/r", { checkSuites: false, rootDirectory: "/apps/x" });
  const api = service("terminal-api", {
    healthcheck: "/ready",
  });
  // const planned = service("planned-service", {
  //   source: github("o/r", { branch: "live" }),
  // });
  const apiLive = service("terminal-api-live", {
    source: github("o/r", { branch: "live", checkSuites: false, rootDirectory: "/apps/terminal-api" }),
  });
  const site = service("edge-bff-live", {
    source: github("o/r", { branch: "live", rootDirectory: "/apps/edge-bff" }),
  });
  const beta = service("edge-bff", {
    source: github("o/r", { checkSuites: false, rootDirectory: "/apps/edge-bff" }),
  });
  const cron = service("price-cron", {
    source: saniti,
  });
  const Redis = service("Redis", {
    source: image("redis:8.2"),
  });
  const Postgres = postgres("Postgres", { region: "sfo" });
  const vol = volume("some-volume", { region: "sfo" });
'''


def test_how_each_service_is_deployed_is_read_from_the_railway_file():
    assert guard.deploys(TS) == {'terminal-api': 'upload', 'terminal-api-live': 'live', 'edge-bff-live': 'live',
                                 'edge-bff': 'main', 'price-cron': 'main', 'Postgres': 'image', 'Redis': 'image'}
    real = guard.deploys((ROOT / '.railway/railway.ts').read_text())
    assert real['edge-bff-live'] == 'live' and real['edge-bff'] == 'main' and real['Postgres'] == 'image'
    assert real['backtest-worker'] == 'upload'
    # every SHARED entry is a declared service that is not on branch live (else the entry is stale)
    assert all(real.get(name) not in (None, 'live') for name in guard.SHARED), guard.SHARED


def test_a_reach_is_read_from_addresses_and_references_and_followed_through_them():
    others = {'edge-bff': {'BACKTEST_WORKER_URL': 'http://${{backtest-worker.RAILWAY_PRIVATE_DOMAIN}}:8080',
                           'EDGE_SECRET': 'not-a-reference'},
              'backtest-worker': {'RAILWAY_PRIVATE_DOMAIN': 'backtest-worker.railway.internal'}}
    variables = {'EDGE_TERMINAL_URL': 'http://terminal-api.railway.internal:8080', 'PORT': '8080', 'N': None,
                 'BACKTEST_WORKER_URL': '${{edge-bff.BACKTEST_WORKER_URL}}', 'EDGE_SECRET': '${{ edge-bff.EDGE_SECRET }}',
                 'DB': 'postgresql://u:${{Postgres.PGPASSWORD}}@Postgres.railway.internal:5432/x',
                 'OWN': '${{RAILWAY.PRIVATE_DOMAIN}} ${{shared.X}}'}
    # a call: a private address, or a reference to RAILWAY_PRIVATE_DOMAIN, followed through referenced variables;
    # a copied setting (edge-bff's secret, Postgres' password) calls no code and is listed apart
    assert guard.reached(variables, lambda service: others.get(service, {})) == {
        'terminal-api', 'backtest-worker', 'postgres'}
    assert guard.settings_from(variables) == {'edge-bff', 'postgres'}
    bucket = {'TERMINAL_BUCKET_NAME': '${{terminal-api.TERMINAL_BUCKET_NAME}}'}          # terminal-api-live's case
    assert guard.reached(bucket, lambda service: {'TERMINAL_BUCKET_NAME': 'b'}) == set()


def test_a_live_service_that_reaches_an_upload_or_main_service_is_a_problem_with_its_fix():
    kinds = guard.deploys(TS)
    assert guard.problems(kinds, {'edge-bff-live': {'terminal-api-live', 'postgres', 'edge-bff-live'}}, {}) == []
    found = guard.problems(kinds, {'edge-bff-live': {'terminal-api', 'price-cron', 'unknown'}}, {})
    assert len(found) == 3
    assert any('reaches terminal-api, which is deployed by a CLI upload' in line and 'terminal-api-live' in line
               and 'Fix:' in line for line in found)
    assert any('reaches price-cron, which is deployed by branch `main`' in line for line in found)
    assert any('reaches unknown, which .railway/railway.ts does not declare' in line and 'config pull' in line
               for line in found)
    # a service kept shared by the user's decision passes; an entry nothing reaches any more is stale
    assert guard.problems(kinds, {'edge-bff-live': {'edge-bff'}}, {'edge-bff': 'decision'}) == []
    stale = guard.problems(kinds, {'edge-bff-live': {'terminal-api-live'}}, {'edge-bff': 'decision'})
    assert len(stale) == 1 and 'SHARED lists edge-bff' in stale[0] and 'remove its SHARED entry' in stale[0]
    assert guard.problems(kinds, {'edge-bff-live': {'terminal-api-live'}}, {'terminal-api-live': 'x'})  # live now
