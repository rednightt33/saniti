# STOCKBIT-DAILY-SPEED: cutting the feature round's wall time (design study, 2026-12-15)

Asked by the user 2026-12-15: "Consult a stronger model untuk inspect database dan propose and come up. Gimana caranya
kita bisa cut down perhitungan fitur-fitur dan lainnya 70-90% dari waktu sekarang." and "Cut down perhitungan maksudnya
adalah cut down dari sisi waktu." A read-only study on dev through pgweb (nothing written, deployed or pushed).

- `REPORT.md`: findings, proposals in the user's format, equality tests, before/after per step at 4 and 8 vCPU.
- `f02_batch.sql`, `f06_batch.sql`: the prototype queries (same formulas, many tickers per statement, history only for
  the written rows). Prototypes, not migrations.
- `eq_*.py`, `eqidx2.py`, `tm*.py`, `h.py`, `mk06.py`: the equality and timing harnesses (read-only, `pgq`).
- `eq_*.json`, `*.out`: their outputs (per batch of tickers: rows of the current table, rows of the prototype, and the
  two EXCEPT ALL counts, both 0).

Nothing here is built. Decisions for the user are listed in `REPORT.md` and in `EXEC.md` EXEC-STOCKBIT-DAILY-SPEED.
