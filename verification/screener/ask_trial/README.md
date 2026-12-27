# The AI Screener's trial (EXEC-SCREENER-SIMPLE UD929)

68 questions as people type them, asked of each model and reasoning level through the service's own code (`apps/screener-table/src/chat.ts`, `model.ts`), and graded by what the answers find. The user 2026-12-27: "Mulai bangun /
Model kita mulai dari DeepSeek atau Xiaomi saja."

| File | What |
|---|---|
| `questions.mjs` | the questions, and for each every right answer: a screen, "ask" or "cannot" |
| `names.ts` | writes `names.json` (not in Git): the names of sectors, indices, groups and brokers from a table on this machine; no stock, no figure |
| `run.sh <params.json> <log>` | runs `trial.ts` on orc-test-runner; `{"runs": ["deepseek-low", "xiaomi-off", "deepseek-high", "xiaomi-on"], "ids": []}`. The key is a Railway reference to market-ai-orc's `OPENROUTER_API_KEY`, set for the run only |
| `grade.ts <folder> [log ...]` | on a table of this machine: how many are right, the seconds, the cost, and each wrong answer in full. Without a log: that every right answer can be asked |

An answer is right when it is one of the right screens or finds exactly the same stocks. Change the prompt, run it again, and write the figures here.

## Results

None yet: the project's OpenRouter key has been refused (401) since 2026-11-22 (ERRORS M545). Three runs on 2026-12-27 reached no model and cost nothing.
