/* EXEC-ALERT-TELEGRAM (ALERT_TELEGRAM_MOCKUP v1): the words and rules both pages read from shared/telegram-link.ts, and the
   channels an alert sends to (shared/alert-words.ts) */
import { describe, expect, it } from 'vitest';
import { justLinked, linkedOn, telegramDefault, telegramOn, telegramWho, wibTime, type TelegramState } from '../../shared/telegram-link';
import { channelsOf } from '../../shared/alert-words';

const state = (over: Partial<NonNullable<TelegramState['link']>> | null, available = true): TelegramState =>
  ({ available, link: over && { name: 'Daniel', username: 'daniel_example', status: 'linked', linked_at: '2026-12-23T03:12:00+00:00', ...over } });

describe('the account’s Telegram', () => {
  it('names the chat by its name and its username, or the one it has', () => {
    expect(telegramWho(state({})!.link!)).toBe('Daniel (@daniel_example)');
    expect(telegramWho(state({ username: null })!.link!)).toBe('Daniel');
    expect(telegramWho(state({ name: '' })!.link!)).toBe('@daniel_example');
  });
  it('is on only for a linked chat, and a new alert takes the saved choice, on when none was made', () => {
    expect([state({}), state({ status: 'blocked' }), state(null), state({}, false), null].map(s => telegramOn(s))).toEqual([true, false, false, false, false]);
    expect([undefined, true, false].map(v => telegramDefault(state({}), v))).toEqual([true, true, false]);
    expect(telegramDefault(state(null), true)).toBe(false);
  });
  it('a chat linked since the last reading, by its link time', () => {
    expect(justLinked(state(null), state({}))).toBe(true);
    expect(justLinked(state({ linked_at: '2026-12-01T00:00:00+00:00' }), state({}))).toBe(true);
    expect([justLinked(state({}), state({})), justLinked(null, state({})), justLinked(state({}), state(null)), justLinked(state(null), state({ status: 'blocked' }))]).toEqual([false, false, false, false]);
  });
  it('times and days in Jakarta (the screen adds WIB)', () => {
    expect(wibTime('2026-12-23T03:22:00+00:00')).toBe('10:22');
    expect(wibTime('2026-12-23T17:05:00Z')).toBe('00:05');
    expect([linkedOn('2026-12-23T03:12:00+00:00'), linkedOn('2026-09-08T17:30:00Z')]).toEqual(['23 Dec 2026', '9 Sep 2026']);
  });
});

describe('where an alert goes', () => {
  it('its channels in one order, the sound last', () => {
    expect(channelsOf({ toast: true, browser: true, email: true, telegram: true, sound: 'chime' })).toEqual(['toast', 'browser', 'email', 'telegram', 'sound']);
    expect(channelsOf({ toast: true, browser: false, email: false, sound: null })).toEqual(['toast']);
  });
});
