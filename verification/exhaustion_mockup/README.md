# The mock-up of Exhaustion (EXEC-EXHAUSTION, UD1084, 2026-12-30)

Drawn by the Terminal's own code from real rows of HYPE (1h) and BBRI (days); the pictures hold market data and stay out of Git. A mock-up's code: the build writes the formula in the Terminal's own modules.

- `proto.py`, `proto2.py`, `make.py`: the signs and the score. `data.py`: both instruments, the stock with four choices of its broker filters, written as `exh.json`. They read files of a session's scratch folder.
- `terminal.patch`, `registry_entries.json`: what the scratch copy of the Terminal had more (`exhMock.ts`, two entries). `exh_shot.mjs` in the patch takes the pictures, `sheet.mjs` puts them on three sheets.
