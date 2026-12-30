"""JSON as the contracts of EDGE's workers carry it, a gzip answer read up to a bound, and the message two processes hand each other. The standard library alone: app/aside.py's
processes start with it (python -S), so nothing here may import a package."""
import json
import math
import zlib


def dumps(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def _reject(value):
    raise ValueError(f'{value} is not JSON')   # NaN / Infinity: the contract never sends them (contract.ts units)


def _double(text):
    """A JSON number with a fraction or an exponent as the double it is; one beyond a double (1e400, -1e999 would load
    as inf) is refused as NaN and Infinity are (review V2): the relay could not send it (httpx's JSON refuses inf)."""
    value = float(text)
    if not math.isfinite(value):
        _reject(text)
    return value


def _whole(text):
    """A JSON integer as the int it is; one beyond a double (1 and 400 zeros) is refused as _double refuses 1e400, by
    the double it rounds to (review V2a): the relay would send its digits, and the worker's JSON.parse reads them as
    Infinity, as it reads 1e400."""
    if not math.isfinite(float(text)):
        _reject(text)
    return int(text)


def loads(raw):
    """JSON that the contract can carry: no NaN or Infinity, no number beyond a double, no string UTF-8 cannot encode
    (a lone surrogate, the escape "\\ud800" or the bytes that would encode it, which json reads too; review V2b). Input
    nested deeper than the parser's recursion limit is no such JSON either: its RecursionError is a ValueError here.
    Every caller refuses these as it refuses malformed JSON (a request body 422 INVALID_INPUT before anything is
    relayed, a worker answer outside its API)."""
    try:
        value = json.loads(raw, parse_constant=_reject, parse_float=_double, parse_int=_whole)
        dumps(value)    # UTF-8, as the relay sends it: UnicodeEncodeError (a ValueError) on a lone surrogate
    except RecursionError as e:
        raise ValueError('JSON nested deeper than the parser takes') from e
    return value


def inflate_to(gz, most):
    """The bytes of a gzip answer, at most `most`; ValueError for a broken or larger stream."""
    try:
        d = zlib.decompressobj(16 + zlib.MAX_WBITS)
        raw = d.decompress(gz, most + 1)
    except zlib.error as e:
        raise ValueError('broken gzip stream') from e
    if len(raw) > most or not d.eof:
        raise ValueError(f'gzip answer over {most} bytes or cut short')
    return raw


def frame(meta, blobs=()):
    """One message: a line of JSON (meta, the blobs' sizes), then the blobs."""
    return b''.join([json.dumps({'meta': meta, 'sizes': [len(b) for b in blobs]}).encode(), b'\n', *blobs])


def unframe(raw):
    """(meta, blobs) of a message; ValueError when it is cut short."""
    line, _, rest = raw.partition(b'\n')
    head, at, blobs = json.loads(line), 0, []
    for n in head['sizes']:
        blobs.append(rest[at:at + n])
        at += n
    if at != len(rest):
        raise ValueError('a message of another length than it names')
    return head['meta'], blobs
