# Chart pattern pilot: harness (EXEC-CHART-PATTERNS F1)

Market data, replay outputs and pictures are written under `data/` and `out/`, both ignored by Git.

| step | command (repository root) | what |
|---|---|---|
| 1.1 | `python3 verification/chart_patterns/snapshot.py` | read-only price snapshot from the Railway PostgreSQL through pgweb: the 100 common stocks with the highest average traded value over the last 250 sessions, each one's whole final daily history; `data/manifest.json` holds the snapshot id and the training / final-test cut |
| 1.2, 1.4 | `node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs verification/chart_patterns/replay.ts --profile loose --probe 12` | bar-by-bar replay of the engine over the snapshot; `out/candidates-<snapshot>-<profile>.json`; `--probe N` runs the causality probe on N stocks' real bars |
| 1.5 | `render.ts` `renderSvg` | one standard picture per candidate (plain or with lines, cut at a bar) |

The final-test set (`split.test_from` in the manifest, by the bar of the breakout) is locked: it is read once, at the
end of the pilot (EXEC.md, step 1.12). Tuning reads the training set only.
