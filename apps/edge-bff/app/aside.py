"""Heavy work on a large answer, in a process of its own that ends (ERRORS M1715; the user 2026-12-30: "kalau nyala boleh, tapi jangan
gede2"). A server process that parses 18 MB of JSON keeps what the parsing took: Python gives its small objects' memory back only by whole
blocks, and the little that stays is made among what goes. A process that ends gives everything back.

run(job, meta, blobs) starts `python -S -m app.pattern_parts <job>` (or another `module`: app.visitor_views), hands it `meta` (JSON) and `blobs` (bytes) and gives back its own
(meta, blobs). -S: the standard library alone, so it starts in a few hundredths of a second; its environment holds none of EDGE's
variables. What the job refuses is a ValueError here with its words; a process that fails or does not end is an AsideError, one too."""
import asyncio
import os
import sys
from pathlib import Path

from .strict_json import frame, unframe

HERE = Path(__file__).resolve().parent.parent
SECONDS = 120           # the largest answer takes about 3 s on one core


class AsideError(ValueError):
    """The process itself failed, or did not end in time."""


async def run(job, meta, blobs=(), seconds=SECONDS, module='app.pattern_parts'):
    env = {k: os.environ[k] for k in ('PATH', 'LD_LIBRARY_PATH') if k in os.environ}
    proc = await asyncio.create_subprocess_exec(sys.executable, '-S', '-m', module, job, cwd=HERE, env={**env, 'PYTHONDONTWRITEBYTECODE': '1'},
                                                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    try:
        out, err = await asyncio.wait_for(proc.communicate(frame(meta, blobs)), seconds)
    except asyncio.TimeoutError:
        raise AsideError(f'{job} did not end in {seconds} s') from None
    finally:
        if proc.returncode is None:
            proc.kill()
            await proc.wait()
    if proc.returncode:
        raise AsideError(f'{job} ended with {proc.returncode}: {err.decode(errors="replace").strip().splitlines()[-1][:160] if err.strip() else "no word"}')
    try:
        got, parts = unframe(out)
    except (ValueError, KeyError, TypeError) as e:
        raise AsideError(f'{job} gave no whole answer') from e
    if 'refused' in got:
        raise ValueError(got['refused'])
    return got, parts
