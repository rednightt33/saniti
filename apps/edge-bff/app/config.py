from dataclasses import dataclass, field
import hashlib
import hmac
import os
import re
from urllib.parse import urlsplit

from .accounts import GUEST_OWNER, orc_reserved_owner
from .security import is_verifier


def admin_owners_of(raw, owner, multiuser=False):
    """EDGE_ADMIN_OWNERS: owners separated by commas, each as EDGE_OWNER is written; unset means the one owner. An empty
    value, a blank entry ("a,,b"), spaces or a repeated owner stop the start (a typo must not turn every right off).
    EXEC-MU-ACCOUNTS Phase 3a (C2/C3 R1): with the switch off an owner the list leaves out holds no capability, so a
    list without EDGE_OWNER would lock the one account out of every tab; that too stops the start and names the fix."""
    if raw is None:
        return (owner,)
    parts = raw.split(',')
    if not raw or any(not p or p != p.strip() or not re.fullmatch(r'[A-Za-z0-9._:@-]{1,128}', p) for p in parts) or len(set(parts)) != len(parts):
        raise ValueError('Invalid EDGE_ADMIN_OWNERS: owners separated by commas, without blanks or spaces')
    if not multiuser and owner not in parts:
        raise ValueError('EDGE_ADMIN_OWNERS must list EDGE_OWNER while EDGE_MULTIUSER is off (unset it to mean '
                         'EDGE_OWNER only): otherwise the configured account loses every tab')
    return tuple(parts)


def switch_of(name, default='false'):
    """A true/false switch, unset = default; any other value stops the start (a typo must not turn accounts on, nor a
    background loop off: ERRORS R2-36)."""
    raw = os.environ.get(name, default).strip().lower()
    if raw not in ('true', 'false'):
        raise ValueError(f'{name} is true or false')
    return raw == 'true'


def optional_switch(name):
    """A true/false switch whose unset value is decided by the site (Settings: None = the site's default)."""
    return switch_of(name) if os.environ.get(name) is not None else None


def count_or(name, default):
    """count_of, or default when the variable is unset or empty (an explicit 0 stays 0, and validate names the range)."""
    return count_of(name) if os.environ.get(name, '').strip() else default


def count_of(name):
    """A whole number of 0 or more, unset or empty = 0; anything else stops the start (as switch_of does)."""
    raw = os.environ.get(name, '').strip()
    if not raw:
        return 0
    if not raw.isdigit():
        raise ValueError(f'{name} is a whole number of 0 or more (0 or unset: none)')
    return int(raw)


# EXEC-MU-ACCOUNTS "Production environment" (user decisions 2026-11-19): one Railway environment, two websites on one
# database. EDGE_SITE=beta is the service edge-bff (its Railway address, the admin only, EDGE_MULTIUSER off as today);
# EDGE_SITE=live is the service edge-bff-live (the user's domain, EDGE_MULTIUSER on). Unset = beta, so the running
# service keeps its behaviour.
BETA, LIVE = 'beta', 'live'
SITES = (BETA, LIVE)


def backend_hosts(service, site):
    """The Railway private names a site may reach one of its backends by (EXEC-SYNC-15DES SY8, the user 2026-12-16:
    "Pisah terminal-api sekarang, pekerja menyusul"): the shared service `<service>` or the site's own
    `<service>-<site>` (the live site's terminal-api is terminal-api-live). Derived from the site's name, so a backend
    split for a site later needs no code change, and a site can never be pointed at another site's own service."""
    return (f'{service}.railway.internal', f'{service}-{site}.railway.internal')


def backend_problem(url, service, site):
    """None when `url` is http to one of backend_hosts(service, site); else what is wrong and how to fix it."""
    try:
        parts = urlsplit(url)
        host = parts.hostname
    except ValueError:
        host, parts = None, None
    if parts is not None and parts.scheme == 'http' and host in backend_hosts(service, site):
        return None
    allowed = ' or '.join(f'http://{h}:<port>' for h in backend_hosts(service, site))
    return (f'must use the Railway private {service} endpoint of this site ({allowed}), never a public domain nor '
            f'another site\'s service. Example: http://{backend_hosts(service, site)[0]}:8080')
# Track guest (verification/edge_multiuser/fix_round/guest.md): the upgrade contact the upgrade box shows
# (EDGE_UPGRADE_CONTACT, decision D7: "segera hadir" and the contact; empty: the box says the contact comes soon). One
# line of plain text, at most 200 characters (an address, a link or a phone number), shown as text.
CONTACT = re.compile(r'[^\x00-\x1f\x7f<>]{1,200}')
# a Privacy or Terms text's address (EXEC option A, 2026-11-20): https, or a path of this site
LEGAL_URL = re.compile(r'(?=.{1,500}$)(https://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[^\s"<>\\]*)?|/(?!/)[^\s"<>\\]*)')



HOST_LABEL = re.compile(r'[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?')


def event_url_problem(url):
    """What is wrong with PATTERN_SCAN_EVENT_URL (the port's consumer, EXEC-CHART-PATTERNS CP57), or '': http or https,
    a host, no user name or password (the key signs every event; a secret in the address would be logged with it), nothing
    unresolved (a Railway reference "${{...}}" left in the value)."""
    if '${{' in url or '}}' in url:
        return 'holds a Railway reference that did not resolve'
    try:
        parts = urlsplit(url)
    except ValueError:
        return 'is not an address'
    if parts.scheme not in ('http', 'https') or not parts.hostname:
        return 'must be an http or https address with a host (example: http://consumer.railway.internal:8080/pattern-events)'
    if parts.username or parts.password:
        return 'must not hold a user name or password (the event is signed with PATTERN_SCAN_EVENT_KEY instead)'
    return ''


def notify_url_problem(url):
    """What is wrong with a TELEGRAM_NOTIFY_URL, or '' (the Phase 4 checker's deploy-3 and its test-out): http or https,
    a real host (dot-separated labels, none empty, none starting or ending with '-'), a port from 1 to 65535 when one is
    written, the path /notify, nothing unresolved (a Railway reference "${{...}}" left in the value). A host on Railway's
    private network (*.railway.internal) must name its port: that network has no port mapping, so the default port 80
    reaches nothing (telegram-monitor listens on 8080) and every support summary would fail at run time while the site
    starts. A public host may leave the port out (the scheme's own)."""
    if '${{' in url or '}}' in url:
        return 'holds a Railway reference that did not resolve'
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        return 'has a port that is not a whole number from 1 to 65535'
    if parts.scheme not in ('http', 'https'):
        return 'starts with http:// or https://'
    host = parts.hostname or ''
    if not host or not all(HOST_LABEL.fullmatch(label) for label in host.split('.')) or '@' in parts.netloc:
        return 'needs a host name such as telegram-monitor.railway.internal'
    netloc_port = parts.netloc.rpartition(':')[2] if parts.netloc.count(':') == 1 else None
    if netloc_port == '' or (port is not None and not 1 <= port <= 65535):
        return 'has a port that is not a whole number from 1 to 65535'
    if host.lower().endswith('.railway.internal') and port is None:
        return 'names a host on Railway\'s private network without its port (add :8080, the port telegram-monitor listens on)'
    if parts.path != '/notify' or parts.query or parts.fragment:
        return 'ends with the path /notify'
    return ''

def live_redis_problem(url, environment):
    """What is wrong with EDGE_LIVE_REDIS_URL or EDGE_ASSET_REDIS_URL, or None (D-1 A: the sites read Redis with the worker's read-only user, so a
    URL without a user, or with the default user that may write, is refused; outside local the host is on Railway's
    private network and names its port)."""
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        return 'is not a URL (redis://<user>:<password>@<host>:<port>/0)'
    if parts.scheme not in ('redis', 'rediss') or not parts.hostname:
        return 'must be redis://<user>:<password>@<host>:<port>/0'
    if not parts.username or parts.username == 'default' or not parts.password:
        return ("must name the read-only user its worker keeps (REDIS_READER_USER) and its password, never the "
                "default user")
    if environment != 'local' and (not parts.hostname.endswith('.railway.internal') or port is None):
        return 'must use the Redis private endpoint on Railway (<service>.railway.internal:<port>)'
    return None


@dataclass(frozen=True)
class Settings:
    # secrets never appear in repr(settings) (a traceback, a log line; ERRORS M478 C1 P1-L2)
    database_url: str = field(repr=False)
    orc_url: str
    orc_key: str = field(repr=False)
    owner: str
    login: str
    password_verifier: str = field(repr=False)
    session_secret: str = field(repr=False)
    origin: str
    secure_cookie: bool = True
    session_seconds: int = 86400
    orc_timeout_seconds: int = 3900
    lease_seconds: int = 90
    heartbeat_seconds: float = 20
    poll_seconds: float = 2
    worker_enabled: bool = True
    environment: str = 'dev'
    # EXEC-TERMINAL-API T4 (user 2026-10-25: "edge-bff meneruskan ... --> OK"): the private terminal-api address and the
    # gateway key it accepts for this owner; both empty = the Terminal tab shows its data as unavailable
    terminal_url: str = ''
    terminal_proxy_key: str = field(default='', repr=False)
    # EDGE backtest (CONTRACT.md section 9): the private backtest worker and its shared key; both empty = the feature is
    # off (BACKTEST_DISABLED). The job budget has no default: it is set with the worker (limits measured in the dev E2E,
    # K7b). One running and backtest_queued_per_owner queued jobs per owner. backtest_max_result_bytes: the most JSON a
    # finished job's result may unpack to when edge-bff takes it from the worker (read as it arrives, never past it;
    # over it the job is FAILED LIMIT_EXCEEDED); a limit like the job budget, so no default either (K7b).
    backtest_worker_url: str = ''
    backtest_worker_key: str = field(default='', repr=False)
    backtest_timeout_seconds: float = 0
    backtest_queued_per_owner: int = 3
    backtest_max_result_bytes: int = 0
    # EDGE screener (EXEC-SCREENER, go 2026-10-28; report API CONTRACT 8.1, 8.11): the private screener-worker and its
    # shared key; both empty = the feature is off (SCREENER_DISABLED). screener_timeout_seconds: the worker's deadline
    # (its SCREENER_DEADLINE_MS in seconds), which every relayed call waits for plus one control call; no default, as
    # the worker's limits have none (report 8.9).
    screener_worker_url: str = ''
    screener_worker_key: str = field(default='', repr=False)
    screener_timeout_seconds: float = 0
    # EXEC-BROKER-PNL BP-SVC (the user 2026-12-05: "Jalankan servis opsi C"): the private broker-pnl-worker and its shared
    # key; both empty = the Broker P&L page's aggregate and Custom queries go to terminal-api as before (app/broker_pnl.py)
    broker_pnl_worker_url: str = ''
    broker_pnl_worker_key: str = field(default='', repr=False)
    # EXEC-TERMINAL-ALERTS A4 (apps/edge-bff/alerts/CONTRACT.md): the private alert-worker and its shared key (both empty =
    # alerts cannot be made: 503 ALERTS_NOT_READY); every ALERT_EXCHANGE_SECONDS edge-bff hands it this site's active
    # alerts and collects their firings. No cap of alert emails for every account together (UD347 C, the user 2026-12-18):
    # each person's daily limit is the plan's (terminal.alert_emails_day).
    alert_worker_url: str = ''
    alert_worker_key: str = field(default='', repr=False)
    alert_exchange_seconds: float = 10.0
    # EXEC-ALERT-TELEGRAM (app/telegram_alerts.py): the token of this site's own alert bot, the channel's one secret (its id,
    # name, webhook and the webhook's secret are derived); empty = no Telegram choice on the pages
    telegram_alert_bot_token: str = field(default='', repr=False)
    # EXEC-STRATEGY-ENGINE UD970 (the user 2026-12-27: "Ok, buat bot khusus sinyal ini"): the strategy signals' own bot; empty = they go by the alert bot
    telegram_strategy_bot_token: str = field(default='', repr=False)
    # EXEC-CHART-PATTERNS CP55 B, CP56, CP57 (the user 2026-12-17; verification/pattern_scan/CONTRACT.md): the private
    # pattern-worker and its shared key (both empty = Pattern Scan is off: 503 PATTERN_SCAN_DISABLED); the scheduled scans
    # at 11:00 and 15:00 WIB (PS-R13, app/pattern_scan.py SCHEDULE_WIB; EDGE_PATTERN_SCAN_LOOP_ENABLED, default on; they run
    # only where the tab is served) and the port of a finished scan:
    # PATTERN_SCAN_EVENT_URL, the consumer its event is sent to, signed with PATTERN_SCAN_EVENT_KEY (both empty = the event
    # is stored only, no sending)
    # EXEC-STRATEGY-ENGINE (app/strategy.py): the private strategy-worker and its shared key (both empty = the Strategy Monitor is off: 503
    # STRATEGY_NOT_READY). The beta only, where its lab tab is served
    strategy_worker_url: str = ''
    strategy_worker_key: str = field(default='', repr=False)
    # EXEC-AI-TRADER stage 3 (app/ai_trader.py): the private ai-trader-engine and its key (both empty = the AI Trader tab says it is not set up: 503
    # AI_TRADER_NOT_READY). The beta only, where the Strategy Monitor's lab tab is served
    ai_trader_engine_url: str = ''
    ai_trader_engine_key: str = field(default='', repr=False)
    # EXEC-STRATEGY-ENGINE UD1120 (app/strategy_added.py): the private asset-indicator-worker, which judges the AI traders' strategies the owner put on the Setups table, and its key (both empty = none can be added). The beta only
    indicator_worker_url: str = ''
    indicator_worker_key: str = field(default='', repr=False)
    pattern_worker_url: str = ''
    pattern_worker_key: str = field(default='', repr=False)
    pattern_scan_loop_enabled: bool = True
    pattern_scan_event_url: str = ''
    pattern_scan_event_key: str = field(default='', repr=False)
    # EXEC-SCREENER-SIMPLE (app/screener2.py): the private screener-table service and its shared key (both empty = the new
    # Screener is off: 503 SCREENER_DISABLED)
    screener_table_url: str = ''
    screener_table_key: str = field(default='', repr=False)
    # UD979: the key of the Screener's connector of Claude (app/screener_connector.py); unset: there is no such address
    screener_connector_key: str = field(default='', repr=False)
    # EXEC-IDX-REDIS-PILOT tahap 1 (D-1 A, the user 2026-12-10): the Redis idx-redis-worker writes, read with the worker's
    # read-only user (redis://<user>:<password>@<host>.railway.internal:<port>/0, app/live_prices.py); empty = no live bar
    live_redis_url: str = field(default='', repr=False)
    # EXEC-CRYPTO-PAGES T3: the same for the asset door's live prices (Redis-Assets, asset-redis-worker's read-only user);
    # empty = a coin's chart without live bars. Set on the beta only while the data set `assets` is lab (decision D4)
    asset_redis_url: str = field(default='', repr=False)
    # EXEC-BACKTEST-REVAMP P5: the owners with every admin right (app/rights.py), EDGE_ADMIN_OWNERS as a comma list;
    # default the one owner (EDGE_OWNER) until EDGE-MULTIUSER
    admin_owners: tuple = ()
    # EXEC-MU-ACCOUNTS Phase 1 (CONTRACT.md sections 0 and 2): EDGE_MULTIUSER (default false, on only at Phase 6) makes
    # the principal an account of edge_bff.users; off, it is user #1 = EDGE_OWNER and sign-in is as before. The idle
    # timeout of a switch-on session: EDGE_SESSION_IDLE_SECONDS (default 8 h)
    multiuser: bool = False
    session_idle_seconds: int = 28800
    # EXEC-MU-ACCOUNTS Phase 1 auth flows (CONTRACT.md sections 4, 5, 16): needed only with the switch on (a missing value
    # never stops a switch-off start; a value that is set is still checked). code_secret keys the email-code HMAC,
    # mfa_key derives each admin's TOTP secret; email_mode log (the default: the email goes to the outbox row and the
    # log, the code masked outside EDGE_ENVIRONMENT=local) or resend; email_enabled: the sender loop beside the worker
    code_secret: str = field(default='', repr=False)
    mfa_key: str = field(default='', repr=False)
    email_mode: str = 'log'
    # ERRORS R2-26: log mode with the switch on outside EDGE_ENVIRONMENT=local only by this explicit, deliberate switch
    # (EDGE_EMAIL_LOG_ALLOWED, default false): a test of the live site before its Resend key, never with real people
    email_log_allowed: bool = False
    email_enabled: bool = True
    email_from: str = ''
    resend_api_key: str = field(default='', repr=False)
    resend_webhook_secret: str = field(default='', repr=False)
    # EXEC-MU-ACCOUNTS beta/live (ERRORS R2-7, R2-13, R2-23, R2-38): which website this service is (EDGE_SITE, beta or
    # live; see BETA above). Every queued row carries the site that made it, and each site claims only its own.
    site: str = BETA
    # the background loops, each with its own switch (EDGE_WORKER_ENABLED=false still turns every one off: local runs
    # and the tests). None = the site's default (Settings.ai_worker): the AI job loop runs on the beta only (AI is
    # admin-only, decision D1; the live site answers 404 to the Monitor); the backtest loop on both, each claiming its
    # own site's jobs; the hourly housekeeping (sessions, throttle rows, unverified registrations) in its own task; the
    # email sender (email_enabled) only where the switch is on, which is the live site
    ai_worker_enabled: bool | None = None
    backtest_loop_enabled: bool = True
    housekeeping_enabled: bool = True
    # the commit this build runs (Railway's RAILWAY_GIT_COMMIT_SHA), answered by GET /version
    commit_sha: str = ''
    # track guest (decision 1 of 2026-11-19, "1a"): whether a visitor without an account opens the Terminal with the
    # guest plan's grants (EDGE_GUESTS; None = the site's default: on the live site, off on the beta). Never with the
    # switch off (the beta: the admin's alone; validate refuses EDGE_GUESTS=true there)
    guests_enabled: bool | None = None
    # the pre-launch mode of the live site (the user, 2026-11-19: "Terbuka, tapi belum bisa mendaftar", "Dan hanya admin
    # yang bisa login (saya)", then "A"): registration closed, sign-in only for the admin and the accounts marked as
    # test accounts (EDGE_PRELAUNCH; None = the site's default: on the live site until the launch). Visitors still open
    # the Terminal. Only with the switch on
    prelaunch_enabled: bool | None = None
    # the upgrade box's contact (EDGE_UPGRADE_CONTACT, CONTACT); empty: the box says the contact comes soon
    upgrade_contact: str = ''
    # EXEC-VISITOR-LIVE (the user 2027-01-02): what a visitor and the Free plan see, the boxes and the pages with closed names; false
    # (EDGE_VISITOR_VIEW=old) is the way back to what stood before, without a deploy of other code
    visitor_view: bool = True
    # the user, 2026-11-20 (EXEC option A): the Privacy and Terms links show only once their texts exist; the footer
    # links to these addresses (EDGE_PRIVACY_URL, EDGE_TERMS_URL: an https address or a path of this site), none until set
    privacy_url: str = ''
    terms_url: str = ''
    # one ceiling for every visitor of the guest plan together (the user, 2026-11-19: "2A tapi harus bisa di set dibackend
    # variable ya batasannya"): at most this many Terminal calls an hour from all visitors at once
    # (EDGE_GUEST_CALLS_PER_HOUR; 0 or unset: no ceiling, nothing is counted); each visitor keeps its own quotas at
    # terminal-api besides
    guest_calls_per_hour: int = 0
    # Phase 4, the contact-support panel (the user, 2026-11-22; app/support.py): the messages one account may send per
    # hour and per day (EDGE_SUPPORT_PER_HOUR, default 5; EDGE_SUPPORT_PER_DAY, default 20), the images of every ticket
    # together at most EDGE_SUPPORT_STORAGE_MB (default 500), the Telegram summary through telegram-monitor
    # (TELEGRAM_NOTIFY_URL, its /notify address, and TELEGRAM_SUPPORT_SECRET, the secret it takes for EDGE_Support only;
    # either unset: no summary) and the admin page's site for the summary's and the email's link (EDGE_ADMIN_ORIGIN, the
    # beta's https origin; unset: no link)
    support_per_hour: int = 5
    support_per_day: int = 20
    support_storage_mb: int = 500
    telegram_notify_url: str = ''
    telegram_support_secret: str = field(default='', repr=False)
    admin_origin: str = ''
    # step 7, the payment shell (app/payments): the provider whose notifications the hook route takes
    # (EDGE_PAYMENTS_PROVIDER: unset = no payment route answers; 'test', the shell's own, on the beta only; 'midtrans'
    # refused until the Midtrans phase builds Snap and Get Status) and its signing secret (EDGE_PAYMENTS_SECRET: the
    # test provider's HMAC key; Midtrans' Server Key in its phase)
    payments_provider: str = ''
    payments_secret: str = field(default='', repr=False)

    @property
    def guests(self):
        """Whether the guest principal exists on this site (principal.py): the switch on, and EDGE_GUESTS, else live."""
        return self.multiuser and (self.site == LIVE if self.guests_enabled is None else self.guests_enabled)

    @property
    def prelaunch(self):
        """Whether the pre-launch mode holds: the switch on, and EDGE_PRELAUNCH, else the live site."""
        return self.multiuser and (self.site == LIVE if self.prelaunch_enabled is None else self.prelaunch_enabled)

    @property
    def ai_worker(self):
        """Whether the AI job loop runs (with the worker): EDGE_AI_WORKER_ENABLED, else the beta only."""
        return self.site == BETA if self.ai_worker_enabled is None else self.ai_worker_enabled

    def shared_key_marks(self):
        """ERRORS R2-8, R2-26: the secrets that key rows of the shared tables (EDGE_SESSION_SECRET: the throttle and CSRF
        HMAC; EDGE_CODE_SECRET: the email codes; EDGE_MFA_KEY: the one TOTP row per user) must be the same on both
        websites, which no process can see of the other. Each start logs, for each, a short HMAC of a fixed label
        under it (never the secret, nothing it can be recovered from), so the two services' start lines (startup_done)
        show at a glance whether they hold the same values; None for an unset one."""
        def mark(value):
            return hmac.new(value.encode(), b'edge_bff.shared_key_check', hashlib.sha256).hexdigest()[:12] if value else None
        return {'EDGE_SESSION_SECRET': mark(self.session_secret), 'EDGE_CODE_SECRET': mark(self.code_secret),
                'EDGE_MFA_KEY': mark(self.mfa_key)}

    @classmethod
    def from_env(cls):
        def required(name):
            value = os.environ.get(name, '').strip()
            if not value:
                raise ValueError(f'{name} is required')
            return value
        # 3c check C3-15: the live site has no AI (decision D1: the admin's only, on the beta), so it needs no Orc URL
        # and must not hold Orc's key (validate refuses them there); every other site requires both
        live = os.environ.get('EDGE_SITE', BETA).strip().lower() == LIVE
        orc = (lambda name: os.environ.get(name, '').strip()) if live else required
        s = cls(database_url=required('EDGE_DATABASE_URL'), orc_url=orc('EDGE_ORC_URL').rstrip('/'),
                orc_key=orc('MARKET_AI_ORC_API_KEY'), owner=required('EDGE_OWNER'),
                login=required('EDGE_LOGIN'), password_verifier=required('EDGE_PASSWORD_VERIFIER'),
                session_secret=required('EDGE_SESSION_SECRET'), origin=required('EDGE_PUBLIC_ORIGIN').rstrip('/'),
                environment=os.environ.get('EDGE_ENVIRONMENT', 'dev'),
                secure_cookie=os.environ.get('EDGE_SECURE_COOKIE', 'true').lower() == 'true',
                orc_timeout_seconds=int(os.environ.get('EDGE_ORC_TIMEOUT_SECONDS', '3900')),
                session_seconds=int(os.environ.get('EDGE_SESSION_SECONDS', '86400')),
                lease_seconds=int(os.environ.get('EDGE_LEASE_SECONDS', '90')),
                heartbeat_seconds=float(os.environ.get('EDGE_HEARTBEAT_SECONDS', '20')),
                poll_seconds=float(os.environ.get('EDGE_POLL_SECONDS', '2')),
                worker_enabled=switch_of('EDGE_WORKER_ENABLED', 'true'),
                terminal_url=os.environ.get('EDGE_TERMINAL_URL', '').strip().rstrip('/'),
                terminal_proxy_key=os.environ.get('TERMINAL_PROXY_KEY', ''),
                backtest_worker_url=os.environ.get('BACKTEST_WORKER_URL', '').strip().rstrip('/'),
                backtest_worker_key=os.environ.get('BACKTEST_WORKER_KEY', ''),
                backtest_timeout_seconds=int(os.environ.get('BACKTEST_TIMEOUT_SECONDS', '0')),
                backtest_queued_per_owner=int(os.environ.get('BACKTEST_QUEUED_PER_OWNER', '3')),
                backtest_max_result_bytes=int(os.environ.get('BACKTEST_MAX_RESULT_BYTES', '0')),
                screener_worker_url=os.environ.get('SCREENER_WORKER_URL', '').strip().rstrip('/'),
                screener_worker_key=os.environ.get('SCREENER_WORKER_KEY', ''),
                screener_timeout_seconds=float(os.environ.get('SCREENER_TIMEOUT_SECONDS', '0')),
                broker_pnl_worker_url=os.environ.get('BROKER_PNL_WORKER_URL', '').strip().rstrip('/'),
                broker_pnl_worker_key=os.environ.get('BROKER_PNL_WORKER_KEY', ''),
                alert_worker_url=os.environ.get('ALERT_WORKER_URL', '').strip().rstrip('/'),
                alert_worker_key=os.environ.get('ALERT_WORKER_KEY', ''),
                alert_exchange_seconds=float(os.environ.get('ALERT_EXCHANGE_SECONDS', '10')),
                telegram_alert_bot_token=os.environ.get('TELEGRAM_ALERT_BOT_TOKEN', '').strip(),
                telegram_strategy_bot_token=os.environ.get('TELEGRAM_STRATEGY_BOT_TOKEN', '').strip(),
                strategy_worker_url=os.environ.get('STRATEGY_WORKER_URL', '').strip().rstrip('/'),
                strategy_worker_key=os.environ.get('STRATEGY_WORKER_KEY', ''),
                ai_trader_engine_url=os.environ.get('AI_TRADER_ENGINE_URL', '').strip().rstrip('/'),
                ai_trader_engine_key=os.environ.get('AI_TRADER_ENGINE_KEY', ''),
                indicator_worker_url=os.environ.get('INDICATOR_WORKER_URL', '').strip().rstrip('/'),
                indicator_worker_key=os.environ.get('INDICATOR_WORKER_KEY', ''),
                pattern_worker_url=os.environ.get('PATTERN_WORKER_URL', '').strip().rstrip('/'),
                pattern_worker_key=os.environ.get('PATTERN_WORKER_KEY', ''),
                pattern_scan_loop_enabled=switch_of('EDGE_PATTERN_SCAN_LOOP_ENABLED', 'true'),
                pattern_scan_event_url=os.environ.get('PATTERN_SCAN_EVENT_URL', '').strip(),
                pattern_scan_event_key=os.environ.get('PATTERN_SCAN_EVENT_KEY', ''),
                screener_table_url=os.environ.get('SCREENER_TABLE_URL', '').strip().rstrip('/'),
                screener_table_key=os.environ.get('SCREENER_TABLE_KEY', ''),
                screener_connector_key=os.environ.get('SCREENER_CONNECTOR_KEY', '').strip(),
                live_redis_url=os.environ.get('EDGE_LIVE_REDIS_URL', '').strip(),
                asset_redis_url=os.environ.get('EDGE_ASSET_REDIS_URL', '').strip(),
                admin_owners=admin_owners_of(os.environ.get('EDGE_ADMIN_OWNERS'), required('EDGE_OWNER'),
                                             switch_of('EDGE_MULTIUSER')),
                multiuser=switch_of('EDGE_MULTIUSER'),
                session_idle_seconds=int(os.environ.get('EDGE_SESSION_IDLE_SECONDS', '28800')),
                code_secret=os.environ.get('EDGE_CODE_SECRET', ''), mfa_key=os.environ.get('EDGE_MFA_KEY', ''),
                email_mode=os.environ.get('EDGE_EMAIL_MODE', 'log').strip().lower(),
                email_enabled=switch_of('EDGE_EMAIL_ENABLED', 'true'),
                email_log_allowed=switch_of('EDGE_EMAIL_LOG_ALLOWED'),
                email_from=os.environ.get('EDGE_EMAIL_FROM', '').strip(),
                resend_api_key=os.environ.get('RESEND_API_KEY', ''),
                resend_webhook_secret=os.environ.get('RESEND_WEBHOOK_SECRET', ''),
                site=os.environ.get('EDGE_SITE', BETA).strip().lower(),
                ai_worker_enabled=optional_switch('EDGE_AI_WORKER_ENABLED'),
                backtest_loop_enabled=switch_of('EDGE_BACKTEST_LOOP_ENABLED', 'true'),
                housekeeping_enabled=switch_of('EDGE_HOUSEKEEPING_ENABLED', 'true'),
                commit_sha=os.environ.get('RAILWAY_GIT_COMMIT_SHA', '').strip(),
                guests_enabled=optional_switch('EDGE_GUESTS'),
                prelaunch_enabled=optional_switch('EDGE_PRELAUNCH'),
                upgrade_contact=os.environ.get('EDGE_UPGRADE_CONTACT', '').strip(),
                visitor_view=os.environ.get('EDGE_VISITOR_VIEW', '').strip() != 'old',
                privacy_url=os.environ.get('EDGE_PRIVACY_URL', '').strip(),
                terms_url=os.environ.get('EDGE_TERMS_URL', '').strip(),
                guest_calls_per_hour=count_of('EDGE_GUEST_CALLS_PER_HOUR'),
                support_per_hour=count_or('EDGE_SUPPORT_PER_HOUR', 5),
                support_per_day=count_or('EDGE_SUPPORT_PER_DAY', 20),
                support_storage_mb=count_or('EDGE_SUPPORT_STORAGE_MB', 500),
                telegram_notify_url=os.environ.get('TELEGRAM_NOTIFY_URL', '').strip(),
                telegram_support_secret=os.environ.get('TELEGRAM_SUPPORT_SECRET', '').strip(),
                admin_origin=os.environ.get('EDGE_ADMIN_ORIGIN', '').strip().rstrip('/'),
                payments_provider=os.environ.get('EDGE_PAYMENTS_PROVIDER', '').strip().lower(),
                payments_secret=os.environ.get('EDGE_PAYMENTS_SECRET', '').strip())
        s.validate()
        return s

    def validate(self):
        # EXEC-MU-ACCOUNTS Phase 1: log mode keeps each code readable in its outbox row, so it is for a developer
        # machine only; with the switch off nothing is sent, so the default (log) never stops a switch-off start.
        # ERRORS R2-26: no longer by the environment's name (EDGE_ENVIRONMENT=dev is the Railway environment the live
        # site runs in too), but by an explicit switch a copied configuration does not carry by accident
        if self.multiuser and self.email_mode == 'log' and self.environment != 'local' and not self.email_log_allowed:
            raise ValueError('EDGE_EMAIL_MODE=log is for EDGE_ENVIRONMENT=local only (codes stay readable in the '
                             'outbox); set EDGE_EMAIL_MODE=resend with RESEND_API_KEY and EDGE_EMAIL_FROM, or, for a '
                             'test with no real person, EDGE_EMAIL_LOG_ALLOWED=true')
        # the two websites (EXEC-MU-ACCOUNTS "Production environment"): the live site is where accounts sign in, the
        # beta the admin's alone. A beta with the switch on would take registrations, and a live site with it off would
        # be a door to user #1 without the second factor. On a developer machine (local: one process, one database,
        # the tests) the beta may run the switch on.
        if self.site not in SITES:
            raise ValueError('EDGE_SITE is beta (the service edge-bff, the admin only) or live (edge-bff-live, the '
                             'user\'s domain)')
        if self.site == LIVE and not self.multiuser:
            raise ValueError('EDGE_SITE=live needs EDGE_MULTIUSER=true: the live site is where accounts sign in')
        if self.site == BETA and self.multiuser and self.environment != 'local':
            raise ValueError('EDGE_SITE=beta runs with EDGE_MULTIUSER=false (the beta is the admin\'s only); accounts '
                             'sign in on the live site (EDGE_SITE=live)')
        # track guest: the guest plan and the pre-launch mode are the live site's (accounts on); on the beta (the
        # switch off, the admin's alone) neither exists, so setting either there is a mistake
        if self.guests_enabled and not self.multiuser:
            raise ValueError('EDGE_GUESTS=true needs EDGE_MULTIUSER=true: visitors open the Terminal on the live site '
                             'only; the beta (EDGE_MULTIUSER=false) is the admin\'s alone. Unset EDGE_GUESTS here')
        if self.prelaunch_enabled and not self.multiuser:
            raise ValueError('EDGE_PRELAUNCH=true needs EDGE_MULTIUSER=true: the pre-launch mode closes registration and '
                             'sign-in on the live site; the beta has neither. Unset EDGE_PRELAUNCH here')
        if not 0 <= self.guest_calls_per_hour <= 10 ** 9:
            raise ValueError('EDGE_GUEST_CALLS_PER_HOUR is a whole number from 0 (no ceiling) to 1000000000, the Terminal '
                             'calls of every visitor together in an hour, e.g. 5000; or unset it')
        # Phase 4, the contact-support panel: each a whole number in its range, the addresses https (the summary's link
        # and the telegram-monitor address its service gives)
        for name, value, top in (('EDGE_SUPPORT_PER_HOUR', self.support_per_hour, 100), ('EDGE_SUPPORT_PER_DAY', self.support_per_day, 1000),
                                 ('EDGE_SUPPORT_STORAGE_MB', self.support_storage_mb, 100000)):
            if not 1 <= value <= top:
                raise ValueError(f'{name} is a whole number from 1 to {top}; or unset it for the default')
        if self.admin_origin and not re.fullmatch(r'https://[A-Za-z0-9.-]+(:[0-9]{1,5})?', self.admin_origin):
            raise ValueError('EDGE_ADMIN_ORIGIN is the admin page\'s origin: the beta\'s own address, https and no path')
        if self.telegram_notify_url and (why := notify_url_problem(self.telegram_notify_url)):
            raise ValueError(f'TELEGRAM_NOTIFY_URL {why}; it is telegram-monitor\'s /notify address, e.g. '
                             'http://telegram-monitor.railway.internal:8080/notify')
        for name, value in (('EDGE_PRIVACY_URL', self.privacy_url), ('EDGE_TERMS_URL', self.terms_url)):
            if value and not LEGAL_URL.fullmatch(value):
                raise ValueError(f'{name} is an https address or a path of this site (/...), at most 500 characters')
        if self.upgrade_contact and not CONTACT.fullmatch(self.upgrade_contact):
            raise ValueError('EDGE_UPGRADE_CONTACT is one line of plain text of at most 200 characters, without < or > '
                             '(an address, a link or a phone number), e.g. sales@example.com; or unset it')
        if self.site == LIVE and self.ai_worker_enabled:
            raise ValueError('EDGE_AI_WORKER_ENABLED=true is for the beta only: the live site has no AI (decision D1); '
                             'unset it on the live site')
        # ERRORS R2-29: either form app/security.py reads (the current cost, or the form before it, still accepted)
        if not is_verifier(self.password_verifier):
            raise ValueError('Invalid EDGE_PASSWORD_VERIFIER (make one with apps/edge-bff/password_hash.py)')
        if not re.fullmatch(r'[A-Za-z0-9._:@-]{1,128}', self.owner) or len(self.session_secret) < 32:
            raise ValueError('Invalid EDGE owner/session configuration')
        if not all(isinstance(o, str) and re.fullmatch(r'[A-Za-z0-9._:@-]{1,128}', o) for o in self.admin_owners):
            raise ValueError('Invalid EDGE_ADMIN_OWNERS')
        # ERRORS R1-3: an owner key Orc reserves for its test key (or its old shared owner) would put user #1's
        # conversations and runs within that key's reach; refused for EDGE_OWNER and every EDGE_ADMIN_OWNERS entry
        for name, keys in (('EDGE_OWNER', (self.owner,)), ('EDGE_ADMIN_OWNERS', self.admin_owners)):
            if GUEST_OWNER in keys:
                raise ValueError(f'{name} may not be {GUEST_OWNER}, the owner key of every visitor of the guest plan '
                                 '(terminal-api\'s guest owner row). Use an owner key of your own, e.g. edge-private')
            if any(orc_reserved_owner(k) for k in keys):
                raise ValueError(f'{name} may not be an owner key market-ai-orc reserves (golden-*, test-*, '
                                 'someone-else: its test key may name them; default: its old shared owner). Use an '
                                 'owner key of your own, e.g. edge-private')
        if self.site == LIVE:
            if self.orc_key or self.orc_url:
                raise ValueError('The live site (EDGE_SITE=live) has no AI, so it must not hold MARKET_AI_ORC_API_KEY or '
                                 'EDGE_ORC_URL: that key may read every owner\'s conversations (CONTRACT 16, 3c check '
                                 'C3-15). Remove both variables from this service; the beta keeps them')
        else:
            if self.environment != 'local' and (problem := backend_problem(self.orc_url, 'market-ai-orc', self.site)):
                raise ValueError(f'EDGE_ORC_URL must use the existing Railway private Orc endpoint: it {problem}')
        if self.environment != 'local' and urlsplit(self.database_url).username != 'edge_bff_login':
            raise ValueError('EDGE_DATABASE_URL requires the dedicated edge_bff_login')
        if urlsplit(self.origin).path not in ('', '/') or not urlsplit(self.origin).hostname:
            raise ValueError('EDGE_PUBLIC_ORIGIN must be an origin')
        if self.environment != 'local' and (not self.secure_cookie or not self.origin.startswith('https://')):
            raise ValueError('Public EDGE requires HTTPS and Secure cookies')
        if bool(self.terminal_url) != bool(self.terminal_proxy_key):
            raise ValueError('EDGE_TERMINAL_URL and TERMINAL_PROXY_KEY are set together or not at all')
        # live checker S6 (2026-11-20): the live site exists to serve the Terminal (its pre-launch offer to every
        # visitor), so a live start without the terminal-api settings (a reference that resolved empty) is refused
        # instead of answering /ready 200 with no Terminal
        if self.site == LIVE and self.environment != 'local' and not self.terminal_url:
            raise ValueError('The live site (EDGE_SITE=live) serves the Terminal: set EDGE_TERMINAL_URL and '
                             'TERMINAL_PROXY_KEY (references to terminal-api), e.g. EDGE_TERMINAL_URL='
                             'http://terminal-api.railway.internal:8080')
        if self.terminal_proxy_key and len(self.terminal_proxy_key) < 32:
            raise ValueError('TERMINAL_PROXY_KEY must be at least 32 characters')
        if self.terminal_url and self.environment != 'local' and (
                problem := backend_problem(self.terminal_url, 'terminal-api', self.site)):
            raise ValueError(f'EDGE_TERMINAL_URL must use the Railway private terminal-api endpoint: it {problem}')
        if bool(self.backtest_worker_url) != bool(self.backtest_worker_key):
            raise ValueError('BACKTEST_WORKER_URL and BACKTEST_WORKER_KEY are set together or not at all')
        if self.backtest_worker_key and len(self.backtest_worker_key) < 32:
            raise ValueError('BACKTEST_WORKER_KEY must be at least 32 characters')
        if self.backtest_worker_url and self.environment != 'local' and (
                problem := backend_problem(self.backtest_worker_url, 'backtest-worker', self.site)):
            raise ValueError(f'BACKTEST_WORKER_URL must use the Railway private backtest-worker endpoint: it {problem}')
        if self.backtest_worker_url and self.backtest_timeout_seconds <= 0:
            raise ValueError('BACKTEST_TIMEOUT_SECONDS is required with BACKTEST_WORKER_URL')
        if self.backtest_worker_url and self.backtest_max_result_bytes < 1:
            raise ValueError('BACKTEST_MAX_RESULT_BYTES is required with BACKTEST_WORKER_URL')
        if bool(self.alert_worker_url) != bool(self.alert_worker_key):
            raise ValueError('ALERT_WORKER_URL and ALERT_WORKER_KEY are set together or not at all')
        if self.alert_worker_key and len(self.alert_worker_key) < 32:
            raise ValueError('ALERT_WORKER_KEY must be at least 32 characters')
        if self.alert_worker_url and self.environment != 'local' and (
                problem := backend_problem(self.alert_worker_url, 'alert-worker', self.site)):
            raise ValueError(f'ALERT_WORKER_URL must use the Railway private alert-worker endpoint: it {problem}')
        if not 1 <= self.alert_exchange_seconds <= 300:
            raise ValueError('ALERT_EXCHANGE_SECONDS is from 1 to 300')
        for name, token in (('TELEGRAM_ALERT_BOT_TOKEN', self.telegram_alert_bot_token), ('TELEGRAM_STRATEGY_BOT_TOKEN', self.telegram_strategy_bot_token)):
            if token and not re.fullmatch(r'[0-9]{1,20}:[A-Za-z0-9_-]{30,100}', token):
                raise ValueError(f'{name} is the token @BotFather gives the bot: digits, a colon, then letters and digits (nothing before or after it)')
        if self.telegram_strategy_bot_token and self.telegram_strategy_bot_token.split(':')[0] == self.telegram_alert_bot_token.split(':')[0]:
            raise ValueError('TELEGRAM_STRATEGY_BOT_TOKEN is the alert bot\'s own token: a bot has one webhook, so the signals need a bot of their own '
                             '(leave it empty to send them by the alert bot)')
        if bool(self.strategy_worker_url) != bool(self.strategy_worker_key):
            raise ValueError('STRATEGY_WORKER_URL and STRATEGY_WORKER_KEY are set together or not at all')
        if self.strategy_worker_key and len(self.strategy_worker_key) < 32:
            raise ValueError('STRATEGY_WORKER_KEY must be at least 32 characters')
        if self.strategy_worker_url and self.environment != 'local' and (
                problem := backend_problem(self.strategy_worker_url, 'strategy-worker', self.site)):
            raise ValueError(f'STRATEGY_WORKER_URL must use the Railway private strategy-worker endpoint: it {problem}')
        if bool(self.indicator_worker_url) != bool(self.indicator_worker_key):
            raise ValueError('INDICATOR_WORKER_URL and INDICATOR_WORKER_KEY are set together or not at all')
        if self.indicator_worker_key and len(self.indicator_worker_key) < 32:
            raise ValueError('INDICATOR_WORKER_KEY must be at least 32 characters')
        if self.indicator_worker_url and self.environment != 'local' and (
                problem := backend_problem(self.indicator_worker_url, 'asset-indicator-worker', self.site)):
            raise ValueError(f'INDICATOR_WORKER_URL must use the Railway private asset-indicator-worker endpoint: it {problem}')
        if bool(self.ai_trader_engine_url) != bool(self.ai_trader_engine_key):
            raise ValueError('AI_TRADER_ENGINE_URL and AI_TRADER_ENGINE_KEY are set together or not at all')
        if self.ai_trader_engine_key and len(self.ai_trader_engine_key) < 32:
            raise ValueError('AI_TRADER_ENGINE_KEY must be at least 32 characters')
        if self.ai_trader_engine_url and self.environment != 'local' and (
                problem := backend_problem(self.ai_trader_engine_url, 'ai-trader-engine', self.site)):
            raise ValueError(f'AI_TRADER_ENGINE_URL must use the Railway private ai-trader-engine endpoint: it {problem}')
        if bool(self.pattern_worker_url) != bool(self.pattern_worker_key):
            raise ValueError('PATTERN_WORKER_URL and PATTERN_WORKER_KEY are set together or not at all')
        if self.pattern_worker_key and len(self.pattern_worker_key) < 32:
            raise ValueError('PATTERN_WORKER_KEY must be at least 32 characters')
        if self.pattern_worker_url and self.environment != 'local' and (
                problem := backend_problem(self.pattern_worker_url, 'pattern-worker', self.site)):
            raise ValueError(f'PATTERN_WORKER_URL must use the Railway private pattern-worker endpoint: it {problem}')
        if bool(self.pattern_scan_event_url) != bool(self.pattern_scan_event_key):
            raise ValueError('PATTERN_SCAN_EVENT_URL and PATTERN_SCAN_EVENT_KEY are set together or not at all')
        if self.pattern_scan_event_key and len(self.pattern_scan_event_key) < 32:
            raise ValueError('PATTERN_SCAN_EVENT_KEY must be at least 32 characters')
        if self.pattern_scan_event_url and (problem := event_url_problem(self.pattern_scan_event_url)):
            raise ValueError(f'PATTERN_SCAN_EVENT_URL {problem}')
        if bool(self.screener_worker_url) != bool(self.screener_worker_key):
            raise ValueError('SCREENER_WORKER_URL and SCREENER_WORKER_KEY are set together or not at all')
        if self.screener_worker_key and len(self.screener_worker_key) < 32:
            raise ValueError('SCREENER_WORKER_KEY must be at least 32 characters')
        if self.screener_worker_url and self.environment != 'local' and (
                problem := backend_problem(self.screener_worker_url, 'screener-worker', self.site)):
            raise ValueError(f'SCREENER_WORKER_URL must use the Railway private screener-worker endpoint: it {problem}')
        if self.screener_worker_url and not 1 <= self.screener_timeout_seconds <= 3600:
            raise ValueError('SCREENER_TIMEOUT_SECONDS is required with SCREENER_WORKER_URL (the worker deadline, 1 s to 3600 s)')
        if bool(self.screener_table_url) != bool(self.screener_table_key):
            raise ValueError('SCREENER_TABLE_URL and SCREENER_TABLE_KEY are set together or not at all')
        if self.screener_table_key and len(self.screener_table_key) < 32:
            raise ValueError('SCREENER_TABLE_KEY must be at least 32 characters')
        if self.screener_connector_key and (len(self.screener_connector_key) < 43 or not self.screener_table_url):
            raise ValueError('SCREENER_CONNECTOR_KEY must be at least 43 random characters and needs SCREENER_TABLE_URL')
        if self.screener_table_url and self.environment != 'local' and (
                problem := backend_problem(self.screener_table_url, 'screener-table', self.site)):
            raise ValueError(f'SCREENER_TABLE_URL must use the Railway private screener-table endpoint: it {problem}')
        if bool(self.broker_pnl_worker_url) != bool(self.broker_pnl_worker_key):
            raise ValueError('BROKER_PNL_WORKER_URL and BROKER_PNL_WORKER_KEY are set together or not at all')
        if self.broker_pnl_worker_key and len(self.broker_pnl_worker_key) < 32:
            raise ValueError('BROKER_PNL_WORKER_KEY must be at least 32 characters')
        if self.broker_pnl_worker_url and self.environment != 'local' and (
                problem := backend_problem(self.broker_pnl_worker_url, 'broker-pnl-worker', self.site)):
            raise ValueError(f'BROKER_PNL_WORKER_URL must use the Railway private broker-pnl-worker endpoint: it {problem}')
        if self.live_redis_url and (problem := live_redis_problem(self.live_redis_url, self.environment)):
            raise ValueError(f'EDGE_LIVE_REDIS_URL {problem}')
        if self.asset_redis_url and (problem := live_redis_problem(self.asset_redis_url, self.environment)):
            raise ValueError(f'EDGE_ASSET_REDIS_URL {problem}')
        if self.backtest_queued_per_owner < 1:
            raise ValueError('BACKTEST_QUEUED_PER_OWNER must be at least 1')
        if self.orc_timeout_seconds < 3900 or self.session_seconds < 60 or self.heartbeat_seconds <= 0 or self.poll_seconds <= 0 or self.lease_seconds < self.heartbeat_seconds * 2:
            raise ValueError('Invalid EDGE timeout/lease configuration')
        for name, value in (('EDGE_CODE_SECRET', self.code_secret), ('EDGE_MFA_KEY', self.mfa_key)):
            if (value or self.multiuser) and len(value) < 32:
                raise ValueError(f'{name} must be at least 32 characters (required with EDGE_MULTIUSER=true)')
        if self.email_mode not in ('log', 'resend'):
            raise ValueError('EDGE_EMAIL_MODE is log or resend')
        if self.email_mode == 'resend' and (not self.resend_api_key or '@' not in self.email_from):
            raise ValueError('EDGE_EMAIL_MODE=resend needs RESEND_API_KEY and EDGE_EMAIL_FROM (an address, e.g. '
                             'EDGE <no-reply@mail.example.com>)')
        if self.resend_webhook_secret and not (self.resend_webhook_secret.startswith('whsec_')
                                               and len(self.resend_webhook_secret) >= 30):
            raise ValueError('RESEND_WEBHOOK_SECRET is the whsec_... signing secret of the Resend webhook')
        if self.payments_provider not in ('', 'test', 'midtrans'):
            raise ValueError("EDGE_PAYMENTS_PROVIDER is unset (no payment route answers) or 'test'; "
                             f"{self.payments_provider!r} is not a provider EDGE has")
        if self.payments_provider == 'midtrans':
            raise ValueError('EDGE_PAYMENTS_PROVIDER=midtrans is not built yet: Snap and Get Status come with the Midtrans '
                             "phase (EXEC.md EXEC-MU-ACCOUNTS step 7). Leave it unset, or 'test' on the beta")
        if self.payments_provider == 'test' and self.site == LIVE:
            raise ValueError("EDGE_PAYMENTS_PROVIDER=test is the shell's own provider for tests: the beta only, never "
                             'the live site (it would let its secret activate plans)')
        if self.payments_provider and (len(self.payments_secret) < 32 or not self.multiuser):
            raise ValueError('EDGE_PAYMENTS_PROVIDER needs EDGE_MULTIUSER=true and EDGE_PAYMENTS_SECRET of at least 32 '
                             'characters (the signing secret of its notifications)')
        if self.session_idle_seconds < 60:
            raise ValueError('EDGE_SESSION_IDLE_SECONDS must be at least 60')
