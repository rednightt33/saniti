"""How the gateway and the engine hold the database open."""
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool


def pool(url, options, **more):
    """No statement is kept on the server between two uses (prepare_threshold): one that is refuses to run once a column of its table came or went, on every connection that is open, until the service starts again (ERRORS M1697)"""
    return AsyncConnectionPool(url, min_size=0, max_size=4, open=False, timeout=10, max_idle=300, kwargs={'row_factory': dict_row, 'connect_timeout': 5, 'prepare_threshold': None, 'options': options, **more})
