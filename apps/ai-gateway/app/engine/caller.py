"""Calling the AI: one POST to its scheduled task's own address (platform.claude.com/docs/en/api/claude-code/routines-fire, read 2026-12-28). There is no idempotency key, so a call whose fate is not known is
never sent again: it counts as made, and the engine waits for its decision like for any other."""
import httpx

ADDRESS = 'https://api.anthropic.com/v1/claude_code/routines/{task}/fire'
HEADERS = {'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01'}


class NotTaken(Exception):
    """Claude did not take the call. `hold`: seconds before another one makes sense"""
    def __init__(self, words, hold):
        super().__init__(words)
        self.hold = hold


class Caller:
    def __init__(self, tasks, transport=None):
        """`tasks`: {trader: (scheduled task id, its token)}"""
        self.tasks, self.http = tasks, httpx.AsyncClient(timeout=httpx.Timeout(30, connect=10), transport=transport)

    def connected(self, trader):
        return trader in self.tasks

    async def call(self, trader, text):
        """-> the address of the session, or None when the call may have been made and nobody can say"""
        task, token = self.tasks[trader]
        try:
            r = await self.http.post(ADDRESS.format(task=task), headers={**HEADERS, 'Authorization': f'Bearer {token}'}, json={'text': text[:60_000]})
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout) as e:       # it never left here
            raise NotTaken('Claude could not be reached', 120) from e
        except httpx.HTTPError:
            return None
        if r.status_code == 200:
            return str(r.json().get('claude_code_session_url') or '')[:300] or None
        if r.status_code == 429:
            wait = r.headers.get('retry-after', '')
            raise NotTaken('Claude takes no more calls now: a limit of the subscription or of the task is reached', min(6 * 3600, max(60, int(wait))) if wait.isdigit() else 900)
        if r.status_code in (401, 403, 404):
            raise NotTaken(f'the scheduled task or its token is not valid any more (status {r.status_code})', 1800)
        if r.status_code >= 500:
            return None
        raise NotTaken(f'Claude refused the call (status {r.status_code})', 900)

    async def close(self):
        await self.http.aclose()
