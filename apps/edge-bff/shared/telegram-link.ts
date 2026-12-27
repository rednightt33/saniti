/* EXEC-ALERT-TELEGRAM (ALERT_TELEGRAM_MOCKUP v1, approved by the user 2026-12-23): linking a Telegram chat to the account,
   the one screen of the Terminal's alert dialog and of the Alerts page's Notification settings: the QR code of the one-time
   link (t.me/<bot>?start=<code>, app/telegram_alerts.py), the three steps, and what it waits for. It asks the account's
   state every POLL_MS until the chat is linked, and offers a new code when the code has run out. The page around it owns
   its window and its buttons (`onPhase` says what the main button does). */
export interface TelegramLink { name: string; username: string | null; status: 'linked' | 'blocked'; linked_at: string }
export interface TelegramState { available: boolean; link: TelegramLink | null }
export interface LinkCode { url: string; expires_at: string }

/** "Daniel (@name)": the chat a link names, as Telegram gives it */
export const telegramWho = (l: Pick<TelegramLink, 'name' | 'username'>) => [l.name, l.username && (l.name ? `(@${l.username})` : `@${l.username}`)].filter(Boolean).join(' ') || 'your Telegram';
export const telegramOn = (s: TelegramState | null | undefined) => !!s?.available && s.link?.status === 'linked';
/** a new alert's Telegram choice: on by itself once linked (UD543 A), unless the account's defaults turned it off */
export const telegramDefault = (s: TelegramState | null | undefined, own?: boolean) => telegramOn(s) && own !== false;
const LINKED = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' });
/** "23 Dec 2026": the Jakarta day a chat was linked */
export function linkedOn(iso: string): string {
  const p = Object.fromEntries(LINKED.formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${p.day} ${p.month} ${p.year}`;
}
/** whether a reading brings a chat linked since the one before (edge-bff turned Telegram on in the account's defaults with it) */
export const justLinked = (was: TelegramState | null, now: TelegramState) => !!was && telegramOn(now) && was.link?.linked_at !== now.link!.linked_at;
export const TELEGRAM_WORDS = {
  off: 'Link your Telegram to get this alert on your phone.',
  blocked: 'Telegram cannot reach you: the EDGE Alerts bot is blocked. Unblock it in Telegram, then link again.',
};
/** the paper plane, 16 px grid, the design system's stroke */
export const PLANE = '<path d="M14 2.6 1.9 7.3l4.2 1.6 1.5 4.6 2.1-2.7 2.8 2z"/><path d="M6.1 8.9 14 2.6"/>';
/** the time of an instant in Jakarta, "10:22" */
export const wibTime = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t + 7 * 3600e3).toISOString().slice(11, 16) : '' };

type Qr = (type: number, level: string) => { addData(s: string): void; make(): void; getModuleCount(): number; isDark(r: number, c: number): boolean };
let library: Promise<Qr> | null = null;
/** the QR library of this origin (static/qrcode-generator.js, MIT), read when a code is first shown */
const qrLibrary = () => library ??= new Promise<Qr>((ok, no) => {
  const got = () => (window as unknown as { qrcode?: Qr }).qrcode;
  if (got()) { ok(got()!); return }
  const s = document.createElement('script'); s.src = '/qrcode-generator.js';
  s.onload = () => { const q = got(); if (q) ok(q); else no(new Error('qr')) };
  s.onerror = () => { library = null; no(new Error('qr')) };
  document.head.appendChild(s);
});
async function qrSvg(text: string): Promise<string> {
  const q = (await qrLibrary())(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><path fill="#000" d="${d}"/></svg>`;
}

/** asking: the code is being made; waiting: shown, waiting for Start; expired: a new code is needed */
export type LinkPhase = 'asking' | 'waiting' | 'expired';
export const phaseButton = (p: LinkPhase) => p === 'expired' ? 'New code' : 'Open Telegram';
export const POLL_MS = 2500;

export interface LinkScreen { box: HTMLElement; phase(): LinkPhase; main(): void; stop(): void }
/** The screen, started: `code` makes a link, `state` reads the account's, `linked` hands the state once the chat is linked. */
/** `bot`: the chat's name in the steps, when it is not the alert bot */
export function linkScreen(o: { bot?: string; code(): Promise<LinkCode>; state(): Promise<TelegramState>; linked(s: TelegramState): void;
  failed(e: unknown): void; onPhase(p: LinkPhase): void }): LinkScreen {
  const box = document.createElement('div'), bot = (o.bot ?? 'EDGE Alerts').replace(/[&<>"]/g, ''); box.className = 'tg-screen';
  box.innerHTML = `<div class="tg-link"><div class="tg-qr" role="img" aria-label="QR code that opens the chat with ${bot} in Telegram"></div><ol class="tg-steps">
    <li><i>1</i><span>Scan the code with your phone, or press Open Telegram on this device.</span></li>
    <li><i>2</i><span>Press <b>Start</b> in the chat with ${bot}.</span></li>
    <li><i>3</i><span>Come back here. This window updates by itself.</span></li></ol></div><p class="tg-wait" role="status"></p>`;
  const qr = box.querySelector('.tg-qr') as HTMLElement, wait = box.querySelector('.tg-wait') as HTMLElement;
  let phase: LinkPhase = 'asking', got: LinkCode | null = null, live = true, timer = 0, reading = false;
  const say = (bold: string, rest: string) => { wait.innerHTML = '<b></b> <span></span>'; (wait.firstChild as HTMLElement).textContent = bold; (wait.lastChild as HTMLElement).textContent = rest };
  const to = (p: LinkPhase) => { phase = p; box.dataset.phase = p; o.onPhase(p) };
  async function read() {                                    // whether Start was pressed (once more after the code ran out)
    if (reading) return; reading = true;
    try { const s = await o.state(); if (live && telegramOn(s)) { stop(); o.linked(s) } } catch { /* read again at the next turn */ } finally { reading = false }
  }
  async function tick() {
    await read();
    if (!live || phase !== 'waiting') return;
    if (got && Date.parse(got.expires_at) <= Date.now()) { to('expired'); say('The code has expired.', 'Press New code to get another one.'); return }
    timer = window.setTimeout(tick, POLL_MS);
  }
  async function ask() {
    clearTimeout(timer); to('asking'); qr.innerHTML = ''; say('Making your code.', '');
    try {
      const c = await o.code(), svg = await qrSvg(c.url).catch(() => '');
      if (!live) return;
      got = c; qr.innerHTML = svg || '<span>Press Open Telegram: the code could not be drawn here.</span>';
      to('waiting'); say('Waiting for Start in Telegram.', `The code works once, until ${wibTime(c.expires_at)} WIB.`);
      timer = window.setTimeout(tick, POLL_MS);
    } catch (e) { if (live) { stop(); o.failed(e) } }
  }
  // back from Telegram on the same phone: the answer at once, not at the next turn
  const seen = () => { if (document.visibilityState === 'visible' && phase === 'waiting') void read() };
  document.addEventListener('visibilitychange', seen);
  function stop() { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', seen) }
  void ask();
  return { box, phase: () => phase, stop,
    main: () => { if (phase === 'expired') void ask(); else if (phase === 'waiting' && got) window.open(got.url, '_blank', 'noopener') } };
}
