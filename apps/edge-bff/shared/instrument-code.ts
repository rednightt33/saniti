/* The code of an instrument on EDGE: a page's ticker, a tab's address, a storage key (catalog/instrument_codes.json,
   EXEC-CRYPTO-PAGES D2, the user 2026-12-24). An IDX security is its IDX code (BBRI); an instrument of the asset door is
   CLASS:CODE (CRYPTO:BTC), so a coin and a stock that share a symbol (LINK) are two codes. A page's build has no catalog/
   folder (Dockerfile), so the two rules are written here once for every page and the shell;
   scripts/tests/test_instrument_codes.py holds them equal to the JSON. Pure: no DOM, no storage, no network. */
export const IDX_CODE = /^[A-Z0-9]{1,12}$/;
export const ASSET_CODE = /^[A-Z][A-Z0-9]{1,11}:[A-Z0-9]{1,12}$/;
/** an IDX code or an asset's code */
export const isInstrumentCode = (s: unknown): s is string => typeof s === 'string' && (IDX_CODE.test(s) || ASSET_CODE.test(s));
/** an asset's code (CLASS:CODE): an instrument of the asset door, never an IDX security */
export const isAssetCode = (s: unknown): s is string => typeof s === 'string' && ASSET_CODE.test(s);
/** what a person reads for a code where no list says the instrument's own writing: the code without its class (CRYPTO:BTC
    reads BTC; an IDX code is itself) */
export const codeText = (code: string): string => code.slice(code.indexOf(':') + 1);
