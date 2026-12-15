"""EXEC-MCAP M5-5: why the router benchmark's OpenRouter calls fail (one GET /key, raw and stripped key); prints the status
and OpenRouter's error message only, never the key."""
import json, os, urllib.request, urllib.error
k = os.environ.get('OPENROUTER_API_KEY', '')
print('OUT', json.dumps({'len': len(k), 'stripped_differs': k != k.strip()}), flush=True)
for name, key in (('raw', k), ('stripped', k.strip())):
    r = urllib.request.Request('https://openrouter.ai/api/v1/key', headers={'Authorization': 'Bearer ' + key})
    try:
        print('OUT', name, urllib.request.urlopen(r, timeout=30).status, flush=True)
    except urllib.error.HTTPError as e:
        print('OUT', name, e.code, e.read()[:200].decode(errors='replace'), flush=True)
    except Exception as e:
        print('OUT', name, type(e).__name__, str(e)[:200], flush=True)
print('JOB_DONE OR_PROBE', flush=True)
