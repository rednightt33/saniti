"""Prototype for scan_memory.py: a worker's answer read and packed in a process that ends, so all it took goes back; only the small parts come back."""
import gzip, json, zlib


def parts(gz, tf):
    result = json.loads(gzip.decompress(gz))['result']
    packs = [(t, zlib.compress(json.dumps(p, separators=(',', ':')).encode(), 6)) for t, p in result.pop('candles')[tf].items()]
    return gzip.compress(json.dumps(result, separators=(',', ':')).encode(), 6), packs, result['timeframes'], len(result['patterns'])
